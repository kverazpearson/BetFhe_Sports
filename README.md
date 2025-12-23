# Confidential Betting on Real Events

Confidential Betting on Real Events is an innovative platform enabling users to securely place encrypted bets on real-time sports events. At the heart of this application lies **Zama's Fully Homomorphic Encryption technology**, which ensures that user transactions remain private and secure, protecting them from market manipulation by bookmakers.

## Understanding the Problem

In the world of sports betting, users often face challenges such as a lack of privacy in their betting activities and the potential for market manipulation by bookmakers who adjust odds based on large bets. This creates an environment where casual bettors are at a disadvantage, as their actions may influence market rates, ultimately leading to unfair outcomes. 

Our project addresses these concerns by providing a platform where users can confidently place bets without fear of exposing their strategies or identities.

## The FHE Solution

The solution provided by our Confidential Betting platform leverages **Fully Homomorphic Encryption (FHE)** to enable secure and private transactions. Utilizing Zama's open-source libraries, such as **Concrete** and the **zama-fhe SDK**, we can perform crucial operations on encrypted data without ever exposing it in plaintext. This revolutionary capability allows us to calculate dynamic odds and settle bets while maintaining complete confidentiality for our users. 

### Choose Privacy with Confidence
Users can place bets, and the system dynamically adjusts odds based on encrypted information, all while maintaining anonymity and security.

## Key Features

- 🔐 **Encrypted Bet Submission**: Users can submit their bets securely, ensuring privacy and preventing manipulation.
- 📈 **Dynamic Odds Calculation**: FHE allows for real-time updates on odds based on encrypted inputs without revealing sensitive details.
- 💰 **Confidential Settlement of Funds**: Transactions are settled privately, maintaining user confidentiality throughout the betting process.
- 📊 **Anonymous Win Rate Statistics**: Our system generates statistics on win rates without compromising user identities, promoting fair play.

## Technology Stack

- **Zama FHE SDK**: Core library for implementing Fully Homomorphic Encryption.
- **Node.js**: JavaScript runtime for backend services.
- **Hardhat**: Ethereum development environment for compiling and deploying smart contracts.
- **Solidity**: Programming language for writing the smart contracts.
- **Express.js**: Web server framework running on Node.js.

## Directory Structure

Here’s a snapshot of our project structure:
Confidential_Betting_on_Real_Events/
├── contracts/
│   └── BetFhe_Sports.sol
├── scripts/
│   └── deploy.js
├── test/
│   └── BetFhe_Sports.test.js
├── package.json
└── README.md

## Installation Guide

To set up the project on your local machine, please follow these steps:

1. Ensure you have **Node.js** and **npm** installed. You can download them from the official Node.js website.
2. Navigate to the project directory in your terminal.
3. Install the required dependencies:bash
   npm install

This command will fetch all necessary libraries, including Zama's FHE libraries.

**Note**: Please avoid using `git clone` or any URLs to download this project.

## Build & Run Guide

Once the installation is complete, you can build and run the project using the following commands:

1. **Compile the smart contracts**:bash
   npx hardhat compile

2. **Run tests to ensure everything works correctly**:bash
   npx hardhat test

3. **Deploy the contracts to your local network**:bash
   npx hardhat run scripts/deploy.js

### Code Example

Here’s a simplified snippet from our smart contract, demonstrating how bets are securely placed:solidity
pragma solidity ^0.8.0;

contract BetFhe_Sports {
    struct Bet {
        address bettor;
        uint256 amount;
        bytes encryptedBetData;
    }

    mapping(uint256 => Bet) public bets;

    function placeBet(uint256 betId, bytes memory encryptedData) public {
        bets[betId] = Bet(msg.sender, msg.value, encryptedData);
        // Call FHE logic for odds calculation here
    }
}

## Acknowledgements

### Powered by Zama

We extend our heartfelt gratitude to the Zama team for their pioneering work in Fully Homomorphic Encryption and open-source tools that make confidential blockchain applications like ours possible. Your contributions are invaluable in enhancing privacy in the digital age.

---

By choosing Confidential Betting on Real Events, you're not just placing bets; you're participating in a revolution in privacy and security in online gambling. Join us in reshaping the future of fair betting, where every user can play with confidence.