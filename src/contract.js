// contract.js
export async function loadContract() {
  try {
    const res = await fetch("./SmartParking.json");

    if (!res.ok) {
      throw new Error("SmartParking.json tidak ditemukan di folder src/");
    }

    const json = await res.json();

    const abi = json.abi;
    const networks = json.networks;

    const networkIds = Object.keys(networks);
    if (networkIds.length === 0) {
      throw new Error("Tidak ada networks di SmartParking.json. Deployment belum dilakukan.");
    }

    const network = networkIds[0];
    const address = networks[network].address;

    return { abi, address };

  } catch (err) {
    console.error("Gagal load contract:", err);
    throw err;
  }
}
