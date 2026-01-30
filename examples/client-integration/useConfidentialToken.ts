/**
 * Confidential Token Wallet Hook
 * 
 * React hook for managing Inco confidential tokens in a dApp.
 * Provides functions for transfers, minting, burning, and balance decryption.
 */

import { useState, useEffect, useCallback } from 'react';
import * as anchor from '@coral-xyz/anchor';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey, Keypair } from '@solana/web3.js';
import { encryptValue, decryptValue, getIncoInstance } from '@inco/solana-sdk';
import { Program, AnchorProvider } from '@coral-xyz/anchor';
import { IncoToken } from '../types/inco_token';

// Import your IDL
import idl from '../idl/inco_token.json';

const INCO_TOKEN_PROGRAM_ID = new PublicKey('9y5V6sxRGNGCEWETbfuZFjpZPFn7CRCSrcn5rgZbCvSn');

interface TokenAccount {
  address: PublicKey;
  mint: PublicKey;
  owner: PublicKey;
  encryptedBalance: string; // Euint128 handle
  decryptedBalance?: bigint; // Only available if decrypted
}

export function useConfidentialToken(mintAddress?: string) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [program, setProgram] = useState<Program<IncoToken> | null>(null);
  const [tokenAccounts, setTokenAccounts] = useState<TokenAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize program
  useEffect(() => {
    if (!wallet.publicKey) return;

    const provider = new AnchorProvider(
      connection,
      wallet as any,
      AnchorProvider.defaultOptions()
    );

    const program = new Program(idl as IncoToken, INCO_TOKEN_PROGRAM_ID, provider);
    setProgram(program);
  }, [connection, wallet]);

  /**
   * Create a new confidential token mint
   */
  const createMint = useCallback(async (
    decimals: number = 9,
    initialSupply: bigint = 0n
  ): Promise<PublicKey> => {
    if (!program || !wallet.publicKey) throw new Error('Wallet not connected');

    setLoading(true);
    setError(null);

    try {
      const mintKeypair = Keypair.generate();
      const encryptedSupply = await encryptValue(initialSupply);

      await program.methods
        .initializeMint(decimals, encryptedSupply)
        .accounts({
          mint: mintKeypair.publicKey,
          mintAuthority: wallet.publicKey,
          freezeAuthority: wallet.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
          rent: anchor.web3.SYSVAR_RENT_PUBKEY,
        })
        .signers([mintKeypair])
        .rpc();

      return mintKeypair.publicKey;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [program, wallet]);

  /**
   * Create a token account for a user
   */
  const createTokenAccount = useCallback(async (
    mint: PublicKey,
    owner?: PublicKey
  ): Promise<PublicKey> => {
    if (!program || !wallet.publicKey) throw new Error('Wallet not connected');

    setLoading(true);
    setError(null);

    try {
      const accountKeypair = Keypair.generate();
      const accountOwner = owner || wallet.publicKey;

      await program.methods
        .initializeAccount()
        .accounts({
          account: accountKeypair.publicKey,
          mint: mint,
          owner: accountOwner,
          rent: anchor.web3.SYSVAR_RENT_PUBKEY,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([accountKeypair])
        .rpc();

      return accountKeypair.publicKey;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [program, wallet]);

  /**
   * Transfer confidential tokens
   */
  const transfer = useCallback(async (
    from: PublicKey,
    to: PublicKey,
    amount: bigint,
    memo?: string
  ): Promise<string> => {
    if (!program || !wallet.publicKey) throw new Error('Wallet not connected');

    setLoading(true);
    setError(null);

    try {
      const encryptedAmount = await encryptValue(amount);

      const signature = await program.methods
        .transfer(encryptedAmount)
        .accounts({
          from: from,
          to: to,
          authority: wallet.publicKey,
        })
        .rpc();

      // Optionally add memo
      if (memo) {
        const encryptedMemo = await encryptValue(BigInt(memo.charCodeAt(0))); // Simplified
        await program.methods
          .addMemo(encryptedMemo)
          .accounts({
            transaction: new PublicKey(signature), // Simplified
            authority: wallet.publicKey,
          })
          .rpc();
      }

      return signature;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [program, wallet]);

  /**
   * Mint tokens to an account
   */
  const mint = useCallback(async (
    mintAddress: PublicKey,
    destination: PublicKey,
    amount: bigint
  ): Promise<string> => {
    if (!program || !wallet.publicKey) throw new Error('Wallet not connected');

    setLoading(true);
    setError(null);

    try {
      const encryptedAmount = await encryptValue(amount);

      const signature = await program.methods
        .mintTo(encryptedAmount)
        .accounts({
          mint: mintAddress,
          account: destination,
          authority: wallet.publicKey,
        })
        .rpc();

      return signature;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [program, wallet]);

  /**
   * Burn tokens from an account
   */
  const burn = useCallback(async (
    tokenAccount: PublicKey,
    mintAddress: PublicKey,
    amount: bigint
  ): Promise<string> => {
    if (!program || !wallet.publicKey) throw new Error('Wallet not connected');

    setLoading(true);
    setError(null);

    try {
      const encryptedAmount = await encryptValue(amount);

      const signature = await program.methods
        .burn(encryptedAmount)
        .accounts({
          account: tokenAccount,
          mint: mintAddress,
          authority: wallet.publicKey,
        })
        .rpc();

      return signature;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [program, wallet]);

  /**
   * Decrypt balance (requires user's decryption key)
   */
  const decryptBalance = useCallback(async (
    tokenAccount: PublicKey,
    decryptionKey: string
  ): Promise<bigint> => {
    if (!program) throw new Error('Program not initialized');

    try {
      const accountInfo = await program.account.tokenAccount.fetch(tokenAccount);
      const decrypted = await decryptValue(accountInfo.balance, decryptionKey);
      return decrypted;
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  }, [program]);

  /**
   * Fetch all token accounts for connected wallet
   */
  const fetchTokenAccounts = useCallback(async (
    mint?: PublicKey
  ): Promise<TokenAccount[]> => {
    if (!program || !wallet.publicKey) return [];

    setLoading(true);
    try {
      const accounts = await program.account.tokenAccount.all([
        {
          memcmp: {
            offset: 8 + 32, // Skip discriminator + mint
            bytes: wallet.publicKey.toBase58(),
          },
        },
      ]);

      const tokenAccounts = accounts.map((acc) => ({
        address: acc.publicKey,
        mint: acc.account.mint,
        owner: acc.account.owner,
        encryptedBalance: acc.account.balance.toString(),
      }));

      setTokenAccounts(tokenAccounts);
      return tokenAccounts;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [program, wallet]);

  /**
   * Approve delegate for token transfers
   */
  const approve = useCallback(async (
    tokenAccount: PublicKey,
    delegate: PublicKey,
    amount: bigint
  ): Promise<string> => {
    if (!program || !wallet.publicKey) throw new Error('Wallet not connected');

    setLoading(true);
    setError(null);

    try {
      const encryptedAmount = await encryptValue(amount);

      const signature = await program.methods
        .approve(encryptedAmount)
        .accounts({
          account: tokenAccount,
          delegate: delegate,
          owner: wallet.publicKey,
        })
        .rpc();

      return signature;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [program, wallet]);

  /**
   * Freeze token account
   */
  const freezeAccount = useCallback(async (
    tokenAccount: PublicKey,
    mintAddress: PublicKey
  ): Promise<string> => {
    if (!program || !wallet.publicKey) throw new Error('Wallet not connected');

    setLoading(true);
    setError(null);

    try {
      const signature = await program.methods
        .freezeAccount()
        .accounts({
          account: tokenAccount,
          mint: mintAddress,
          freezeAuthority: wallet.publicKey,
        })
        .rpc();

      return signature;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [program, wallet]);

  return {
    program,
    tokenAccounts,
    loading,
    error,
    // Functions
    createMint,
    createTokenAccount,
    transfer,
    mint,
    burn,
    decryptBalance,
    fetchTokenAccounts,
    approve,
    freezeAccount,
  };
}
