import { loadContract } from "./contract.js";
let membership = [];

async function loadMembership() {
  try {
    const res = await fetch("http://localhost:3000/members");
    membership = await res.json();
    console.log("Membership loaded:", membership);
  } catch (err) {
    console.error("Gagal load membership API", err);
  }
}

let web3, accounts, contract;

const STATUS_MAP = {
  0: "Available",
  1: "Pending",
  2: "Booked"
};
function getMember(plate, brand) {
    return membership.find(m => {

        if (!m.plat || !m.merk_mobil) return false;  // data tidak lengkap

        return (
            m.plat.toString().toLowerCase() === plate.toLowerCase() &&
            m.merk_mobil.toString().toLowerCase() === brand.toLowerCase()
        );
    });
}
async function ensureContractReady(address) {
  try {
    const code = await web3.eth.getCode(address);
    console.log("Contract code length:", code.length, "address:", address);
    return code && code !== "0x" && code !== "0x0";
  } catch (e) {
    console.error("Error checking contract code:", e);
    return false;
  }
}

function readSlotValue(s, keyOrIndex) {
  // safe read: try named property, fallback to numeric index, fallback undefined
  if (!s) return undefined;
  if (s[keyOrIndex] !== undefined) return s[keyOrIndex];
  const idx = Number(keyOrIndex);
  return Number.isFinite(idx) ? s[idx] : undefined;
}

async function initApp() {
  if (!window.ethereum) {
    alert("MetaMask tidak ditemukan!");
    return;
  }

  try {
    await ethereum.request({ method: "eth_requestAccounts" });
    web3 = new Web3(window.ethereum);
    accounts = await web3.eth.getAccounts();
    await loadMembership();

    const { abi, address } = await loadContract();
    contract = new web3.eth.Contract(abi, address);
    console.log("Loaded ABI length:", (abi || []).length, "address:", address);

    contract = new web3.eth.Contract(abi, address);

    document.getElementById("account").innerText = accounts[0] || "—";
    document.getElementById("contractAddress").innerText = address || "—";

    const ok = await ensureContractReady(address);
    if (!ok) {
      Swal.fire({
        icon: "error",
        title: "Kontrak tidak ditemukan",
        text:
          "Tidak ada bytecode di address kontrak. Pastikan kamu sudah deploy kontrak ke Ganache dan SmartParking.json yang dipakai adalah yang terbaru."
      });
      return;
    }

    await loadAllSlots();
    await refreshHistory();
  } catch (err) {
    console.error("initApp error:", err);
    Swal.fire({ icon: "error", text: "Gagal inisialisasi dApp. Cek console." });
  }
}

window.addEventListener("load", initApp);

/* ========== slots ========== */
async function loadAllSlots() {
  try {
    const total = await contract.methods.totalSlots().call();
    for (let i = 1; i <= Number(total); i++) await updateSlot(i);
  } catch (err) {
    console.error("loadAllSlots error:", err);
    Swal.fire({ icon: "error", text: "Gagal load slot. Cek console." });
  }
}

async function updateSlot(id) {
  try {
    const s = await contract.methods.getSlot(id).call();

    // support both named return and array return
    const statusVal = readSlotValue(s, "status") ?? readSlotValue(s, 2);
    const priceVal = readSlotValue(s, "pricePerHour") ?? readSlotValue(s, 3);

    const el = document.getElementById(`slot${id}`);
    if (!el) return;

    el.querySelector(".status").innerText = STATUS_MAP[Number(statusVal)] || "Unknown";
    // price may be string or BN-like; convert safely
    const priceStr = (priceVal === undefined) ? "0" : priceVal.toString();
    el.querySelector(".price").innerText = web3.utils.fromWei(priceStr, "ether");
  } catch (err) {
    console.error("updateSlot error id", id, err);
    // if decoding error -> show diagnostic
    if (err.message && err.message.toLowerCase().includes("returned values aren't valid")) {
      Swal.fire({
        icon: "error",
        title: "Parameter decoding error",
        text:
          "ABI / contract mismatch. Pastikan SmartParking.json yang dipakai di /src adalah hasil compile & migrate terbaru (network 1337)."
      });
    }
  }
}

/* ========== booking ========== */
window.requestBooking = async function(slotId) {
    try {
        // Ambil inputan user
        const plate = document.getElementById(`plate_${slotId}`).value.trim();
        const brand = document.getElementById(`brand_${slotId}`).value.trim();
        const duration = parseInt(document.getElementById(`duration_${slotId}`).value);

        // Validasi input
        if (!plate || !brand || !duration || duration <= 0) {
            Swal.fire({ icon: "error", text: "Semua form harus diisi dengan benar!" });
            return;
        }

        // === VALIDASI PLAT & MERK ===
        // === VALIDASI PLAT & MERK SECARA AMAN ===
const member = membership.find(m => {
    if (!m || !m.plat || !m.merk_mobil) return false;
    return (
        m.plat.toLowerCase() === plate.toLowerCase() &&
        m.merk_mobil.toLowerCase() === brand.toLowerCase()
    );
});

        if (!member) {
            Swal.fire({
                icon: "error",
                title: "Tidak Terdaftar",
                text: "Plat nomor atau merk mobil tidak sesuai data membership."
            });
            return;
        }

        const s = await contract.methods.getSlot(slotId).call();
        const pricePerHour = BigInt(s.pricePerHour);
        const cost = pricePerHour * BigInt(duration);

        await contract.methods.requestBooking(
            slotId,
            duration,
            brand,
            plate
        ).send({
            from: accounts[0],
            value: cost.toString()
        });

        Swal.fire({ icon: "success", text: "Booking berhasil!" });
        loadAllSlots();
    }
    catch(err) {
        console.error("requestBooking error:", err);
        Swal.fire({ icon: "error", text: "Gagal request booking: " + err.message });
    }
}

/* ========== release ========== */
window.releaseParkingSlot = async function (slotId) {
  try {
    await contract.methods.releaseSlot(slotId).send({ from: accounts[0] });
    Swal.fire({ icon: "success", text: "Slot dilepas" });
    await loadAllSlots();
    await refreshHistory();
  } catch (err) {
    console.error("releaseParkingSlot error:", err);
    Swal.fire({ icon: "error", text: "Gagal release slot" });
  }
};

/* ========== history ========== */
async function refreshHistory() {
  const tbody = document.querySelector("#historyTable tbody");
  if (!tbody) return;

  tbody.innerHTML = "";
  try {
    const events = await contract.getPastEvents("allEvents", { fromBlock: 0, toBlock: "latest" });
    events.reverse().forEach((ev, i) => {
      const v = ev.returnValues || {};
      tbody.innerHTML += `
        <tr>
          <td>${i + 1}</td>
          <td>${ev.event}</td>
          <td>${v.slotId || "-"}</td>
          <td>${v.user || "-"}</td>
          <td>${v.duration || "-"}</td>
          <td>${v.paidValue || v.refund || "-"}</td>
          <td>${new Date().toLocaleString()}</td>
        </tr>`;
    });
  } catch (err) {
    console.error("refreshHistory error:", err);
  }
}

window.refreshHistory = refreshHistory;
