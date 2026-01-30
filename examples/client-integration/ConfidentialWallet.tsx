/**
 * Confidential Token Wallet Component
 * 
 * Example React component showing how to use the useConfidentialToken hook
 * in a real dApp interface.
 */

import React, { useState, useEffect } from 'react';
import { useConfidentialToken } from './useConfidentialToken';
import { PublicKey } from '@solana/web3.js';
import { useWallet } from '@solana/wallet-adapter-react';

export function ConfidentialWallet() {
  const wallet = useWallet();
  const {
    tokenAccounts,
    loading,
    error,
    createMint,
    createTokenAccount,
    transfer,
    mint,
    burn,
    decryptBalance,
    fetchTokenAccounts,
  } = useConfidentialToken();

  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [decryptedBalance, setDecryptedBalance] = useState<string>('');
  const [transferTo, setTransferTo] = useState<string>('');
  const [transferAmount, setTransferAmount] = useState<string>('');
  const [decryptionKey, setDecryptionKey] = useState<string>('');

  // Fetch token accounts on mount
  useEffect(() => {
    if (wallet.connected) {
      fetchTokenAccounts();
    }
  }, [wallet.connected, fetchTokenAccounts]);

  const handleCreateMint = async () => {
    try {
      const mintPubkey = await createMint(9, 1_000_000_000_000_000n); // 1M tokens
      alert(`Mint created: ${mintPubkey.toBase58()}`);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleCreateAccount = async (mintAddress: string) => {
    try {
      const mint = new PublicKey(mintAddress);
      const account = await createTokenAccount(mint);
      alert(`Token account created: ${account.toBase58()}`);
      fetchTokenAccounts(); // Refresh list
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleTransfer = async () => {
    if (!selectedAccount || !transferTo || !transferAmount) {
      alert('Please fill all fields');
      return;
    }

    try {
      const from = new PublicKey(selectedAccount);
      const to = new PublicKey(transferTo);
      const amount = BigInt(parseFloat(transferAmount) * 1e9); // Convert to lamports

      const signature = await transfer(from, to, amount);
      alert(`Transfer successful: ${signature}`);
      
      // Clear form
      setTransferTo('');
      setTransferAmount('');
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleDecryptBalance = async () => {
    if (!selectedAccount || !decryptionKey) {
      alert('Please select account and provide decryption key');
      return;
    }

    try {
      const account = new PublicKey(selectedAccount);
      const balance = await decryptBalance(account, decryptionKey);
      const formattedBalance = (Number(balance) / 1e9).toFixed(9); // Convert from lamports
      setDecryptedBalance(formattedBalance);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleMintTokens = async (mintAddress: string, amount: string) => {
    if (!selectedAccount || !amount) {
      alert('Please select account and amount');
      return;
    }

    try {
      const mintPubkey = new PublicKey(mintAddress);
      const destination = new PublicKey(selectedAccount);
      const amountBigInt = BigInt(parseFloat(amount) * 1e9);

      const signature = await mint(mintPubkey, destination, amountBigInt);
      alert(`Minted tokens: ${signature}`);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleBurnTokens = async (mintAddress: string, amount: string) => {
    if (!selectedAccount || !amount) {
      alert('Please select account and amount');
      return;
    }

    try {
      const account = new PublicKey(selectedAccount);
      const mintPubkey = new PublicKey(mintAddress);
      const amountBigInt = BigInt(parseFloat(amount) * 1e9);

      const signature = await burn(account, mintPubkey, amountBigInt);
      alert(`Burned tokens: ${signature}`);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  if (!wallet.connected) {
    return (
      <div className="wallet-container">
        <h2>Confidential Token Wallet</h2>
        <p>Please connect your wallet to continue</p>
      </div>
    );
  }

  return (
    <div className="wallet-container">
      <h2>Confidential Token Wallet</h2>
      
      {error && (
        <div className="error-banner">
          Error: {error}
        </div>
      )}

      {/* Create New Mint */}
      <section className="section">
        <h3>Create New Confidential Mint</h3>
        <button onClick={handleCreateMint} disabled={loading}>
          {loading ? 'Creating...' : 'Create Mint'}
        </button>
      </section>

      {/* Token Accounts */}
      <section className="section">
        <h3>Your Token Accounts</h3>
        {tokenAccounts.length === 0 ? (
          <p>No token accounts found</p>
        ) : (
          <ul className="account-list">
            {tokenAccounts.map((acc) => (
              <li key={acc.address.toBase58()}>
                <div>
                  <strong>Account:</strong> {acc.address.toBase58()}
                </div>
                <div>
                  <strong>Mint:</strong> {acc.mint.toBase58()}
                </div>
                <div>
                  <strong>Encrypted Balance:</strong> {acc.encryptedBalance}
                </div>
                <button onClick={() => setSelectedAccount(acc.address.toBase58())}>
                  Select
                </button>
              </li>
            ))}
          </ul>
        )}
        <button onClick={() => fetchTokenAccounts()} disabled={loading}>
          Refresh Accounts
        </button>
      </section>

      {/* Decrypt Balance */}
      {selectedAccount && (
        <section className="section">
          <h3>Decrypt Balance</h3>
          <input
            type="password"
            placeholder="Your decryption key"
            value={decryptionKey}
            onChange={(e) => setDecryptionKey(e.target.value)}
          />
          <button onClick={handleDecryptBalance} disabled={loading}>
            Decrypt
          </button>
          {decryptedBalance && (
            <div className="balance-display">
              <strong>Decrypted Balance:</strong> {decryptedBalance} tokens
            </div>
          )}
        </section>
      )}

      {/* Transfer */}
      {selectedAccount && (
        <section className="section">
          <h3>Transfer Tokens</h3>
          <input
            type="text"
            placeholder="Recipient address"
            value={transferTo}
            onChange={(e) => setTransferTo(e.target.value)}
          />
          <input
            type="number"
            placeholder="Amount"
            value={transferAmount}
            onChange={(e) => setTransferAmount(e.target.value)}
            step="0.000000001"
          />
          <button onClick={handleTransfer} disabled={loading}>
            {loading ? 'Transferring...' : 'Send'}
          </button>
        </section>
      )}

      {/* Quick Actions */}
      {selectedAccount && (
        <section className="section">
          <h3>Quick Actions</h3>
          <div className="action-buttons">
            <button onClick={() => {
              const mint = prompt('Enter mint address:');
              const amount = prompt('Enter amount to mint:');
              if (mint && amount) handleMintTokens(mint, amount);
            }}>
              Mint Tokens
            </button>
            <button onClick={() => {
              const mint = prompt('Enter mint address:');
              const amount = prompt('Enter amount to burn:');
              if (mint && amount) handleBurnTokens(mint, amount);
            }}>
              Burn Tokens
            </button>
          </div>
        </section>
      )}

      <style jsx>{`
        .wallet-container {
          max-width: 800px;
          margin: 0 auto;
          padding: 20px;
          font-family: sans-serif;
        }
        
        .section {
          margin: 30px 0;
          padding: 20px;
          border: 1px solid #ddd;
          border-radius: 8px;
        }
        
        .error-banner {
          background: #fee;
          color: #c00;
          padding: 10px;
          border-radius: 4px;
          margin-bottom: 20px;
        }
        
        .account-list {
          list-style: none;
          padding: 0;
        }
        
        .account-list li {
          padding: 15px;
          margin: 10px 0;
          background: #f9f9f9;
          border-radius: 4px;
        }
        
        button {
          background: #0070f3;
          color: white;
          border: none;
          padding: 10px 20px;
          border-radius: 4px;
          cursor: pointer;
          margin: 5px;
        }
        
        button:disabled {
          background: #ccc;
          cursor: not-allowed;
        }
        
        button:hover:not(:disabled) {
          background: #0051cc;
        }
        
        input {
          display: block;
          width: 100%;
          padding: 10px;
          margin: 10px 0;
          border: 1px solid #ddd;
          border-radius: 4px;
          box-sizing: border-box;
        }
        
        .balance-display {
          margin-top: 15px;
          padding: 10px;
          background: #e7f5ff;
          border-radius: 4px;
        }
        
        .action-buttons {
          display: flex;
          gap: 10px;
        }
      `}</style>
    </div>
  );
}
