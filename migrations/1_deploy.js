const SmartParking = artifacts.require("SmartParking");
module.exports = function (deployer) {
  deployer.deploy(SmartParking, 3);  // <-- 3 slot
};
