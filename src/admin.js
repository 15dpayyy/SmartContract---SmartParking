import { loadContract } from "./contract.js";

let web3, accounts, contract;

async function ensureContractReady(address) {
  try {
    const code = await web3.eth.getCode(address);
    console.log("Admin check contract code length:", code.length, "address:", address);
    return code && code !== "0x" && code !== "0x0";
  } catch (e) {
    console.error("Error checking contract code:", e);
    return false;
  }
}

function readSlotValue(s, keyOrIndex) {
  if (!s) return undefined;
  if (s[keyOrIndex] !== undefined) return s[keyOrIndex];
  const idx = Number(keyOrIndex);
  return Number.isFinite(idx) ? s[idx] : undefined;
}

async function initAdmin() {
  if (!window.ethereum) return alert("MetaMask tidak ditemukan!");

  try {
    await ethereum.request({ method: "eth_requestAccounts" });
    web3 = new Web3(window.ethereum);
    accounts = await web3.eth.getAccounts();

    const { abi, address } = await loadContract();
    contract = new web3.eth.Contract(abi, address);
    console.log("Admin loaded ABI length:", (abi || []).length, "address:", address);

    document.getElementById("account").innerText = accounts[0] || "—";
    document.getElementById("contractAddress").innerText = address || "—";

    const ok = await ensureContractReady(address);
    if (!ok) {
      Swal.fire({
        icon: "error",
        title: "Kontrak tidak ditemukan",
        text: "Pastikan SmartParking.json terbaru hasil migrate."
      });
      return;
    }

    await loadPending();
    await loadHistory();   // ⬅️ PENTING: dipanggil setelah contract siap
    startEventListener();

  } catch (err) {
    console.error("initAdmin error:", err);
    Swal.fire({ icon: "error", text: "Gagal inisialisasi admin. Cek console." });
  }
}

window.addEventListener("load", initAdmin);

/* ====================== PENDING TABLE ====================== */
async function loadPending() {
  const tbody = document.querySelector("#pendingTable tbody");
  if (!tbody) return;

  tbody.innerHTML = "";

  let total = 3;
  try {
    total = Number(await contract.methods.totalSlots().call());
  } catch (e) {
    console.error("Cannot read totalSlots:", e);
  }

  for (let id = 1; id <= total; id++) {
    try {
      const s = await contract.methods.getSlot(id).call();
      const status = Number(readSlotValue(s, "status") ?? readSlotValue(s, 2));

      if (status === 1) {
        const user = await contract.methods.pendingUser(id).call();
        const duration = await contract.methods.pendingDuration(id).call();

        tbody.innerHTML += `
          <tr>
            <td>${id}</td>
            <td>${user}</td>
            <td>${duration} Jam</td>
            <td>
              <button class="btn small" onclick="approve(${id})">Approve</button>
              <button class="btn small outline" onclick="reject(${id})">Reject</button>
            </td>
          </tr>`;
      }
    } catch (err) {
      console.error("loadPending slot error", id, err);
      if (err.message && err.message.toLowerCase().includes("returned values aren't valid")) {
        Swal.fire({ icon: "error", text: "ABI mismatch. Pastikan SmartParking.json terbaru." });
        return;
      }
    }
  }

  if (tbody.innerHTML.trim() === "") {
    tbody.innerHTML = `<tr><td colspan="4">Tidak ada pending booking.</td></tr>`;
  }
}

/* ====================== APPROVE & REJECT ====================== */
window.approve = async function (slotId) {
  try {
    await contract.methods.acceptBooking(slotId).send({ from: accounts[0] });
    Swal.fire({ icon: "success", text: "Booking disetujui!" });
    loadPending();
    loadHistory();
  } catch (err) {
    console.error("approve error:", err);
    Swal.fire({ icon: "error", text: "Gagal approve." });
  }
};

window.reject = async function (slotId) {
  try {
    await contract.methods.rejectBooking(slotId).send({ from: accounts[0] });
    Swal.fire({ icon: "success", text: "Booking ditolak!" });
    loadPending();
    loadHistory();
  } catch (err) {
    console.error("reject error:", err);
    Swal.fire({ icon: "error", text: "Gagal reject." });
  }
};

/* ====================== EVENT LISTENER ====================== */
function startEventListener() {
  try {
    contract.events.BookingRequested().on("data", loadPending);
    contract.events.BookingAccepted().on("data", loadPending);
    contract.events.BookingRejected().on("data", loadPending);
    contract.events.ParkingHistory().on("data", loadHistory);
    contract.events.SlotReleased().on("data", () => {
      loadPending();
      loadHistory();
    });

  } catch (e) {
    console.error("startEventListener error:", e);
  }
}

/* ====================== HISTORY ====================== */
async function loadHistory() {
  const tbody = document.querySelector("#historyTable tbody");
  if (!tbody) return;
  tbody.innerHTML = "";

  try {
    const events = await contract.getPastEvents("ParkingHistory", {
      fromBlock: 0,
      toBlock: "latest",
    });

    if (events.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8">Belum ada history transaksi.</td></tr>`;
      return;
    }

    events.reverse().forEach((ev, i) => {
      const h = ev.returnValues;

      tbody.innerHTML += `
        <tr>
          <td>${i + 1}</td>
          <td>${h.slotId}</td>
          <td>${h.user}</td>
          <td>${h.plateNumber}</td>
          <td>${h.carBrand}</td>
          <td>${new Date(h.startTime * 1000).toLocaleString()}</td>
          <td>${new Date(h.endTime * 1000).toLocaleString()}</td>
          <td>${h.totalPaid / 1e18} ETH</td>
        </tr>`;
    });

  } catch (err) {
    console.error("loadHistory error:", err);
    Swal.fire({ icon: "error", text: "Gagal memuat history transaksi" });
  }
}
window.loadHistory = loadHistory;
