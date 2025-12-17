// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract SmartParking {

    enum Status { Available, Pending, Booked }

    struct Slot {
        uint256 id;
        address user;
        Status status;
        uint256 pricePerHour;
        uint256 duration;
        uint256 startTime;
        uint256 endTime;           // ➕ TAMBAHAN
        string carBrand;           // ➕ TAMBAHAN
        string plateNumber;        // ➕ TAMBAHAN
    }

    address public owner;
    uint256 public totalSlots;
    uint256 public totalRevenue;

    mapping(uint256 => Slot) public slots;

    // Pending data sebelum admin approve
    mapping(uint256 => address) public pendingUser;
    mapping(uint256 => uint256) public pendingDuration;
    mapping(uint256 => string) public pendingBrand;   // ➕ TAMBAHAN
    mapping(uint256 => string) public pendingPlate;   // ➕ TAMBAHAN

    // ================= EVENTS =================
    event BookingRequested(
        uint256 slotId,
        address indexed user,
        uint256 duration,
        uint256 paidValue,
        string brand,
        string plate
    );

    event BookingAccepted(uint256 slotId, address indexed user);

    event BookingRejected(uint256 slotId, address indexed user, uint256 refund);

    event SlotReleased(
        uint256 slotId,
        address indexed user,
        uint256 endTime,
        uint256 refund
    );

    // ➕ EVENT HISTORY TAMBAHAN
    event ParkingHistory(
        uint256 slotId,
        address user,
        string carBrand,
        string plateNumber,
        uint256 startTime,
        uint256 endTime,
        uint256 totalPaid
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    constructor(uint256 _totalSlots) {
        owner = msg.sender;
        totalSlots = _totalSlots;

        for (uint256 i = 1; i <= totalSlots; i++) {
            slots[i] = Slot({
                id: i,
                user: address(0),
                status: Status.Available,
                pricePerHour: 0.002 ether,
                duration: 0,
                startTime: 0,
                endTime: 0,
                carBrand: "",
                plateNumber: ""
            });
        }
    }

    // ================= USER REQUEST =================

    // ➕ TAMBAHAN brand & plate
    function requestBooking(
        uint256 slotId,
        uint256 duration,
        string calldata brand,
        string calldata plate
    ) external payable {
        require(slotId > 0 && slotId <= totalSlots, "Invalid slot");

        Slot storage s = slots[slotId];
        require(s.status == Status.Available, "Slot not available");
        require(duration > 0, "Duration > 0");

        uint256 cost = s.pricePerHour * duration;
        require(msg.value >= cost, "Insufficient payment");

        pendingUser[slotId] = msg.sender;
        pendingDuration[slotId] = duration;
        pendingBrand[slotId] = brand;
        pendingPlate[slotId] = plate;

        s.status = Status.Pending;

        emit BookingRequested(slotId, msg.sender, duration, cost, brand, plate);
    }

    // ================= ADMIN APPROVE =================

    function acceptBooking(uint256 slotId) external onlyOwner {
        Slot storage s = slots[slotId];
        require(s.status == Status.Pending, "No pending request");

        address user = pendingUser[slotId];
        uint256 duration = pendingDuration[slotId];

        s.user = user;
        s.duration = duration;
        s.startTime = block.timestamp;
        s.status = Status.Booked;

        // SIMPAN DATA MOBIL
        s.carBrand = pendingBrand[slotId];
        s.plateNumber = pendingPlate[slotId];

        uint256 cost = s.pricePerHour * duration;
        totalRevenue += cost;

        delete pendingUser[slotId];
        delete pendingDuration[slotId];
        delete pendingBrand[slotId];
        delete pendingPlate[slotId];

        emit BookingAccepted(slotId, user);
    }

    // ================= ADMIN REJECT =================

    function rejectBooking(uint256 slotId) external onlyOwner {
        Slot storage s = slots[slotId];
        require(s.status == Status.Pending, "No pending request");

        address user = pendingUser[slotId];
        uint256 duration = pendingDuration[slotId];

        uint256 refund = s.pricePerHour * duration;
        payable(user).transfer(refund);

        s.status = Status.Available;

        delete pendingUser[slotId];
        delete pendingDuration[slotId];
        delete pendingBrand[slotId];
        delete pendingPlate[slotId];

        emit BookingRejected(slotId, user, refund);
    }

    // ================= USER RELEASE =================

    function releaseSlot(uint256 slotId) external {
        Slot storage s = slots[slotId];
        require(s.status == Status.Booked, "Not booked");
        require(s.user == msg.sender, "Not your slot");

        uint256 end = block.timestamp;
        s.endTime = end; // ➕ SIMPAN END TIME

        uint256 used = (end - s.startTime) / 3600;

        // ⬇️ TAMBAHAN INI (WAJIB)
        if (used == 0) {
        used = 1;
        }

        if (used > s.duration) {
         used = s.duration;
        }
        
        uint256 refund = 0;

        if (used < s.duration) {
            uint256 unused = s.duration - used;
            refund = unused * s.pricePerHour;
            payable(msg.sender).transfer(refund);
        }

        // Emit history event
        emit ParkingHistory(
            slotId,
            s.user,
            s.carBrand,
            s.plateNumber,
            s.startTime,
            s.endTime,
            s.pricePerHour * s.duration
        );

        // RESET slot
        s.user = address(0);
        s.status = Status.Available;
        s.duration = 0;
        s.startTime = 0;
        s.endTime = 0;
        s.carBrand = "";
        s.plateNumber = "";

        emit SlotReleased(slotId, msg.sender, end, refund);
    }

    // ================= VIEW FUNCTION =================

    function getSlot(uint256 slotId)
        external
        view
        returns (
            uint256 id,
            address user,
            uint8 status,
            uint256 pricePerHour,
            uint256 duration,
            uint256 startTime,
            uint256 endTime,
            string memory carBrand,
            string memory plateNumber
        )
    {
        Slot memory s = slots[slotId];
        return (
            s.id,
            s.user,
            uint8(s.status),
            s.pricePerHour,
            s.duration,
            s.startTime,
            s.endTime,
            s.carBrand,
            s.plateNumber
        );
    }

    // ================= ADMIN =================

    function withdraw() external onlyOwner {
        payable(owner).transfer(address(this).balance);
    }

    function setPrice(uint256 slotId, uint256 newPrice) external onlyOwner {
        slots[slotId].pricePerHour = newPrice;
    }

    function getContractBalance() external view returns (uint256) {
        return address(this).balance;
    }
}
