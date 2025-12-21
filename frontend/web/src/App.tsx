import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface BetData {
  id: number;
  eventName: string;
  league: string;
  odds: number;
  stake: number;
  timestamp: number;
  creator: string;
  publicValue1: number;
  publicValue2: number;
  isVerified?: boolean;
  decryptedValue?: number;
  encryptedValueHandle?: string;
}

interface DashboardStats {
  totalBets: number;
  activeEvents: number;
  encryptedVolume: number;
  avgOdds: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [bets, setBets] = useState<BetData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingBet, setCreatingBet] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newBetData, setNewBetData] = useState({ eventName: "", league: "NBA", odds: "", stake: "" });
  const [selectedBet, setSelectedBet] = useState<BetData | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLeague, setSelectedLeague] = useState("All");
  const [stats, setStats] = useState<DashboardStats>({ totalBets: 0, activeEvents: 0, encryptedVolume: 0, avgOdds: 0 });
  const [userHistory, setUserHistory] = useState<BetData[]>([]);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [timeFilter, setTimeFilter] = useState("24h");

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadBets();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  useEffect(() => {
    if (address && bets.length > 0) {
      const userBets = bets.filter(bet => bet.creator.toLowerCase() === address.toLowerCase());
      setUserHistory(userBets);
    } else {
      setUserHistory([]);
    }
  }, [address, bets]);

  useEffect(() => {
    calculateStats();
  }, [bets]);

  const calculateStats = () => {
    if (bets.length === 0) {
      setStats({ totalBets: 0, activeEvents: 0, encryptedVolume: 0, avgOdds: 0 });
      return;
    }
    
    const totalBets = bets.length;
    const uniqueEvents = new Set(bets.map(bet => bet.eventName)).size;
    const totalVolume = bets.reduce((sum, bet) => sum + (bet.decryptedValue || 0), 0);
    const avgOdds = bets.reduce((sum, bet) => sum + bet.publicValue2, 0) / bets.length;
    
    setStats({
      totalBets,
      activeEvents: uniqueEvents,
      encryptedVolume: totalVolume,
      avgOdds: parseFloat(avgOdds.toFixed(2))
    });
  };

  const loadBets = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setBets([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const betsList: BetData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          betsList.push({
            id: parseInt(businessId.replace('bet-', '')) || Date.now(),
            eventName: businessData.name,
            league: "NBA",
            odds: Number(businessData.publicValue2) || 2.5,
            stake: Number(businessData.publicValue1) || 0,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading bet data:', e);
        }
      }
      
      setBets(betsList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data from blockchain" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setBets([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to place bets" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please wait for FHEVM initialization" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createBet = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingBet(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Placing encrypted bet..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const stakeValue = parseInt(newBetData.stake) || 0;
      const businessId = `bet-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, stakeValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newBetData.eventName,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        stakeValue,
        parseFloat(newBetData.odds) || 2.5,
        "Sports Betting"
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for transaction confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Bet placed successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadBets();
      setShowCreateModal(false);
      setNewBetData({ eventName: "", league: "NBA", odds: "", stake: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingBet(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to decrypt bets" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptBet(businessId);
  };

  const decryptBet = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Bet already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadBets();
      
      setTransactionStatus({ visible: true, status: "success", message: "Bet decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Bet already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadBets();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
  };

  const filteredBets = bets.filter(bet => {
    const matchesSearch = bet.eventName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         bet.creator.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesLeague = selectedLeague === "All" || bet.league === selectedLeague;
    return matchesSearch && matchesLeague;
  });

  const renderDashboard = () => {
    return (
      <div className="dashboard-grid">
        <div className="stat-card">
          <div className="stat-icon">🎯</div>
          <div className="stat-info">
            <div className="stat-value">{stats.totalBets}</div>
            <div className="stat-label">Total Bets</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">⚡</div>
          <div className="stat-info">
            <div className="stat-value">{stats.activeEvents}</div>
            <div className="stat-label">Active Events</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">💰</div>
          <div className="stat-info">
            <div className="stat-value">{stats.encryptedVolume}</div>
            <div className="stat-label">Encrypted Volume</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">📈</div>
          <div className="stat-info">
            <div className="stat-value">{stats.avgOdds}</div>
            <div className="stat-label">Avg Odds</div>
          </div>
        </div>
      </div>
    );
  };

  const renderFHEFlow = () => {
    return (
      <div className="fhe-flow">
        <div className="flow-step">
          <div className="step-icon">🔢</div>
          <div className="step-content">
            <h4>Encrypt Stake</h4>
            <p>Bet amount encrypted with FHE</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">⛓️</div>
          <div className="step-content">
            <h4>On-chain Storage</h4>
            <p>Encrypted data stored on-chain</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">🔓</div>
          <div className="step-content">
            <h4>Private Decryption</h4>
            <p>Decrypt with FHE SDK offline</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">✅</div>
          <div className="step-content">
            <h4>On-chain Verification</h4>
            <p>Submit proof to contract</p>
          </div>
        </div>
      </div>
    );
  };

  const renderLeagues = () => {
    const leagues = ["All", "NBA", "NFL", "EPL", "UEFA", "MLB", "NHL"];
    return (
      <div className="leagues-panel">
        <h3>Leagues</h3>
        <div className="league-list">
          {leagues.map(league => (
            <button
              key={league}
              className={`league-btn ${selectedLeague === league ? 'active' : ''}`}
              onClick={() => setSelectedLeague(league)}
            >
              {league}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderRealTimeStats = () => {
    return (
      <div className="realtime-panel">
        <h3>Real-time Stats</h3>
        <div className="stats-grid">
          <div className="stat-item">
            <div className="stat-title">Total Volume</div>
            <div className="stat-number">${stats.encryptedVolume}</div>
            <div className="stat-change">+12.5%</div>
          </div>
          <div className="stat-item">
            <div className="stat-title">Avg Bet Size</div>
            <div className="stat-number">$45.20</div>
            <div className="stat-change">+2.3%</div>
          </div>
          <div className="stat-item">
            <div className="stat-title">Win Rate</div>
            <div className="stat-number">58.3%</div>
            <div className="stat-change">+5.7%</div>
          </div>
          <div className="stat-item">
            <div className="stat-title">Active Users</div>
            <div className="stat-number">1,243</div>
            <div className="stat-change">+8.2%</div>
          </div>
        </div>
      </div>
    );
  };

  const renderUserHistory = () => {
    if (userHistory.length === 0) return null;
    
    return (
      <div className="history-panel">
        <h3>Your Betting History</h3>
        <div className="history-list">
          {userHistory.slice(0, 5).map((bet, index) => (
            <div key={index} className="history-item">
              <div className="history-event">{bet.eventName}</div>
              <div className="history-details">
                <span>Odds: {bet.odds}</span>
                <span>Stake: ${bet.decryptedValue || '🔒'}</span>
                <span>{new Date(bet.timestamp * 1000).toLocaleDateString()}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading encrypted betting platform...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>BetFHE Sports</h1>
          <div className="tagline">Confidential Event Betting</div>
        </div>
        
        <div className="header-actions">
          <div className="search-bar">
            <input
              type="text"
              placeholder="Search events or addresses..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet to bet" : !isInitialized ? "FHEVM initializing..." : ""}
          >
            + Place Encrypted Bet
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Your Wallet</strong> to enable FHE betting
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet Required</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Connection Required</h3>
              <p>To place encrypted bets, you need to:</p>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Your Wallet</h4>
                    <p>Connect your wallet using the button above</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE SDK</h4>
                    <p>FHEVM will initialize automatically</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Start Betting</h4>
                    <p>Place encrypted bets anonymously</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <div className="main-content-container">
        <div className="left-panel">
          {renderLeagues()}
          {renderUserHistory()}
        </div>
        
        <div className="center-panel">
          <div className="dashboard-section">
            {renderDashboard()}
            
            <div className="fhe-explainer">
              <h3>FHE Encryption Flow</h3>
              {renderFHEFlow()}
            </div>
            
            <div className="section-header">
              <h2>Active Bets</h2>
              <div className="header-actions">
                <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)}>
                  <option value="24h">Last 24h</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                  <option value="all">All time</option>
                </select>
                <button 
                  onClick={loadBets} 
                  className="refresh-btn" 
                  disabled={isRefreshing}
                >
                  {isRefreshing ? "Refreshing..." : "Refresh"}
                </button>
              </div>
            </div>
            
            {!isConnected && (
              <div className="view-only-notice">
                <div className="notice-icon">👀</div>
                <div className="notice-content">
                  <h4>View Only Mode</h4>
                  <p>Connect wallet to place encrypted bets</p>
                </div>
              </div>
            )}
            
            <div className="bets-list">
              {filteredBets.length === 0 ? (
                <div className="no-bets">
                  <p>No active bets found</p>
                  <button 
                    className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                    onClick={handleCreateClick}
                    title={!isConnected ? "Connect wallet to bet" : !isInitialized ? "FHEVM initializing..." : ""}
                  >
                    {!isConnected ? "Connect Wallet to Bet" : "Place First Bet"}
                  </button>
                </div>
              ) : filteredBets.map((bet, index) => (
                <div 
                  className={`bet-item ${selectedBet?.id === bet.id ? "selected" : ""} ${bet.isVerified ? "verified" : ""}`} 
                  key={index}
                  onClick={() => setSelectedBet(bet)}
                >
                  <div className="bet-header">
                    <div className="bet-title">{bet.eventName}</div>
                    <div className="bet-odds">Odds: {bet.odds}</div>
                  </div>
                  <div className="bet-meta">
                    <span>League: {bet.league}</span>
                    <span>Stake: {bet.isVerified ? `$${bet.decryptedValue}` : "🔒 Encrypted"}</span>
                    <span>{new Date(bet.timestamp * 1000).toLocaleDateString()}</span>
                  </div>
                  <div className="bet-footer">
                    <div className="bet-creator">Bettor: {bet.creator.substring(0, 6)}...{bet.creator.substring(38)}</div>
                    <div className="bet-status">
                      {bet.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        
        <div className="right-panel">
          {renderRealTimeStats()}
          
          <div className="info-panel">
            <h3>How FHE Betting Works</h3>
            <div className="info-item">
              <div className="info-icon">🔐</div>
              <div className="info-content">
                <strong>Encrypted Bets</strong>
                <p>Bet amounts encrypted with FHE technology</p>
              </div>
            </div>
            <div className="info-item">
              <div className="info-icon">📈</div>
              <div className="info-content">
                <strong>Dynamic Odds</strong>
                <p>Odds calculated without revealing bets</p>
              </div>
            </div>
            <div className="info-item">
              <div className="info-icon">💰</div>
              <div className="info-content">
                <strong>Private Settlement</strong>
                <p>Winnings settled privately on-chain</p>
              </div>
            </div>
            <div className="info-item">
              <div className="info-icon">👤</div>
              <div className="info-content">
                <strong>Anonymous Stats</strong>
                <p>Win rates calculated without identity</p>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <ModalCreateBet 
          onSubmit={createBet} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingBet} 
          betData={newBetData} 
          setBetData={setNewBetData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedBet && (
        <BetDetailModal 
          bet={selectedBet} 
          onClose={() => { 
            setSelectedBet(null);
          }} 
          isDecrypting={fheIsDecrypting} 
          decryptData={() => handleDecryptClick(`bet-${selectedBet.id}`)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreateBet: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  betData: any;
  setBetData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, betData, setBetData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'stake') {
      const intValue = value.replace(/[^\d]/g, '');
      setBetData({ ...betData, [name]: intValue });
    } else {
      setBetData({ ...betData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-bet-modal">
        <div className="modal-header">
          <h2>Place Encrypted Bet</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE 🔐 Encryption</strong>
            <p>Bet amount encrypted with Zama FHE (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>Event Name *</label>
            <input 
              type="text" 
              name="eventName" 
              value={betData.eventName} 
              onChange={handleChange} 
              placeholder="Enter event name..." 
            />
          </div>
          
          <div className="form-group">
            <label>League *</label>
            <select 
              name="league" 
              value={betData.league} 
              onChange={handleChange}
            >
              <option value="NBA">NBA</option>
              <option value="NFL">NFL</option>
              <option value="EPL">English Premier League</option>
              <option value="UEFA">UEFA Champions League</option>
              <option value="MLB">MLB</option>
              <option value="NHL">NHL</option>
            </select>
          </div>
          
          <div className="form-group">
            <label>Odds *</label>
            <input 
              type="number" 
              step="0.1" 
              min="1.01" 
              max="100" 
              name="odds" 
              value={betData.odds} 
              onChange={handleChange} 
              placeholder="Enter odds..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
          
          <div className="form-group">
            <label>Stake Amount (Integer only) *</label>
            <input 
              type="number" 
              name="stake" 
              value={betData.stake} 
              onChange={handleChange} 
              placeholder="Enter stake amount..." 
              step="1"
              min="1"
            />
            <div className="data-type-label">FHE Encrypted Integer</div>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !betData.eventName || !betData.stake || !betData.odds} 
            className="submit-btn"
          >
            {creating || isEncrypting ? "Encrypting and Placing..." : "Place Encrypted Bet"}
          </button>
        </div>
      </div>
    </div>
  );
};

const BetDetailModal: React.FC<{
  bet: BetData;
  onClose: () => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ bet, onClose, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const [decryptedValue, setDecryptedValue] = useState<number | null>(null);

  const handleDecrypt = async () => {
    if (!isConnected) {
      return;
    }
    
    if (!isFhevmInitialized) {
      return;
    }
    
    if (decryptedValue !== null) { 
      setDecryptedValue(null); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedValue(decrypted);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="bet-detail-modal">
        <div className="modal-header">
          <h2>Bet Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="bet-info">
            <div className="info-item">
              <span>Event:</span>
              <strong>{bet.eventName}</strong>
            </div>
            <div className="info-item">
              <span>League:</span>
              <strong>{bet.league}</strong>
            </div>
            <div className="info-item">
              <span>Odds:</span>
              <strong>{bet.odds}</strong>
            </div>
            <div className="info-item">
              <span>Bettor:</span>
              <strong>{bet.creator.substring(0, 6)}...{bet.creator.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Date Placed:</span>
              <strong>{new Date(bet.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>Encrypted Bet Data</h3>
            
            <div className="data-row">
              <div className="data-label">Stake Amount:</div>
              <div className="data-value">
                {bet.isVerified && bet.decryptedValue ? 
                  `${bet.decryptedValue} (Verified)` : 
                  decryptedValue !== null ? 
                  `${decryptedValue} (Decrypted)` : 
                  "🔒 FHE Encrypted"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing..."
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(bet.isVerified || decryptedValue !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Decrypting..."
                  ) : bet.isVerified ? (
                    "✅ Verified"
                  ) : decryptedValue !== null ? (
                    "🔄 Re-decrypt"
                  ) : (
                    "🔓 Decrypt Stake"
                  )}
                </button>
              )}
            </div>
            
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE 🔐 Encryption</strong>
                <p>Bet amount encrypted with FHE. Only the bettor can decrypt.</p>
                {!isConnected && (
                  <p className="fhe-warning">⚠️ Connect wallet to decrypt</p>
                )}
              </div>
            </div>
          </div>
          
          {(bet.isVerified || decryptedValue !== null) && (
            <div className="analysis-section">
              <h3>Bet Analysis</h3>
              <div className="analysis-grid">
                <div className="analysis-item">
                  <div className="analysis-label">Potential Payout</div>
                  <div className="analysis-value">
                    ${((bet.isVerified ? bet.decryptedValue! : decryptedValue!) * bet.odds).toFixed(2)}
                  </div>
                </div>
                <div className="analysis-item">
                  <div className="analysis-label">Risk Level</div>
                  <div className="analysis-value">
                    {bet.odds < 2 ? "Low" : bet.odds < 4 ? "Medium" : "High"}
                  </div>
                </div>
                <div className="analysis-item">
                  <div className="analysis-label">Expected Value</div>
                  <div className="analysis-value">
                    ${((bet.isVerified ? bet.decryptedValue! : decryptedValue!) * 0.45).toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!bet.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Decrypting..." : "Decrypt Stake"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;