pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract BetFhe_Sports is ZamaEthereumConfig {
    
    struct BetData {
        string eventId;                 
        euint32 encryptedBetAmount;     
        uint256 publicOdds;             
        uint256 publicPayout;           
        string sportType;               
        address bettor;                 
        uint256 betTime;                
        uint32 decryptedBetAmount; 
        bool isSettled; 
    }
    

    mapping(string => BetData) public betData;
    
    string[] public betIds;
    
    event BetPlaced(string indexed betId, address indexed bettor);
    event BetSettled(string indexed betId, uint32 decryptedBetAmount);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function placeBet(
        string calldata betId,
        string calldata eventId,
        externalEuint32 encryptedBetAmount,
        bytes calldata inputProof,
        uint256 publicOdds,
        uint256 publicPayout,
        string calldata sportType
    ) external {
        require(bytes(betData[betId].eventId).length == 0, "Bet already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedBetAmount, inputProof)), "Invalid encrypted bet");
        
        betData[betId] = BetData({
            eventId: eventId,
            encryptedBetAmount: FHE.fromExternal(encryptedBetAmount, inputProof),
            publicOdds: publicOdds,
            publicPayout: publicPayout,
            sportType: sportType,
            bettor: msg.sender,
            betTime: block.timestamp,
            decryptedBetAmount: 0,
            isSettled: false
        });
        
        FHE.allowThis(betData[betId].encryptedBetAmount);
        
        FHE.makePubliclyDecryptable(betData[betId].encryptedBetAmount);
        
        betIds.push(betId);
        
        emit BetPlaced(betId, msg.sender);
    }
    
    function settleBet(
        string calldata betId, 
        bytes memory abiEncodedClearBetAmount,
        bytes memory decryptionProof
    ) external {
        require(bytes(betData[betId].eventId).length > 0, "Bet does not exist");
        require(!betData[betId].isSettled, "Bet already settled");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(betData[betId].encryptedBetAmount);
        
        FHE.checkSignatures(cts, abiEncodedClearBetAmount, decryptionProof);
        
        uint32 decodedBetAmount = abi.decode(abiEncodedClearBetAmount, (uint32));
        
        betData[betId].decryptedBetAmount = decodedBetAmount;
        betData[betId].isSettled = true;
        
        emit BetSettled(betId, decodedBetAmount);
    }
    
    function getEncryptedBetAmount(string calldata betId) external view returns (euint32) {
        require(bytes(betData[betId].eventId).length > 0, "Bet does not exist");
        return betData[betId].encryptedBetAmount;
    }
    
    function getBetData(string calldata betId) external view returns (
        string memory eventId,
        uint256 publicOdds,
        uint256 publicPayout,
        string memory sportType,
        address bettor,
        uint256 betTime,
        bool isSettled,
        uint32 decryptedBetAmount
    ) {
        require(bytes(betData[betId].eventId).length > 0, "Bet does not exist");
        BetData storage data = betData[betId];
        
        return (
            data.eventId,
            data.publicOdds,
            data.publicPayout,
            data.sportType,
            data.bettor,
            data.betTime,
            data.isSettled,
            data.decryptedBetAmount
        );
    }
    
    function getAllBetIds() external view returns (string[] memory) {
        return betIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}