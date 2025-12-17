module.exports = {
  networks: {
    development: {
      host: "127.0.0.1",
      port: 7545,           // Ganache GUI port
      network_id: "1337",   // Sesuai network id Ganache (bukan "*")
    },
  },

  compilers: {
    solc: {
      version: "0.8.0",     // SmartParking.sol memakai ^0.8.0
    },
  },
};
