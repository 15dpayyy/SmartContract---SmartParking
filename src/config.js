// ============================
// AUTO LOAD CONTRACT CONFIG
// ============================
export async function loadContract() {
    // Ambil ABI + Address dari build Truffle
    const res = await fetch("./SmartParking.json");
    const data = await res.json();

    const abi = data.abi;

    // Cari contract address sesuai network (GANACHE 1337)
    const networkId = Object.keys(data.networks)[0];
    const contractAddress = data.networks[networkId].address;

    return { abi, contractAddress };
}
