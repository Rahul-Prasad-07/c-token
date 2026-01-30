# Integration Guide: Using Inco Confidential Tokens in Your Solana Projects

This guide explains how to integrate the deployed Inco Token program into your Solana/Anchor projects to build privacy-preserving applications.

## Table of Contents
1. [Overview](#overview)
2. [Client-Side Integration (TypeScript/JavaScript)](#client-side-integration)
3. [Program-to-Program Integration (CPI)](#program-to-program-integration)
4. [Common Use Cases](#common-use-cases)
5. [Security Best Practices](#security-best-practices)

---

## Overview

The Inco Token program provides confidential token functionality where balances and amounts are encrypted using Inco Lightning's homomorphic encryption (`Euint128`). Unlike standard SPL tokens, transactions hide amounts while remaining verifiable on-chain.

**Key Features:**
- Encrypted balances (only decryptable by authorized parties)
- Confidential transfers, minting, burning
- Compatible with SPL Token interfaces
- Token-2022 extensions support
- Metadata for NFTs
- Encrypted memos

**Deployed Program ID (Devnet):**
```
9y5V6sxRGNGCEWETbfuZFjpZPFn7CRCSrcn5rgZbCvSn
```

---

## Client-Side Integration

### 1. Setup Dependencies

Add to your project's `package.json`:

```json
{
  "dependencies": {
    "@coral-xyz/anchor": "^0.31.0",
    "@inco/solana-sdk": "^0.0.2",
    "@solana/web3.js": "^1.98.0",
    "@noble/ed25519": "^2.3.0",
    "axios": "^1.8.4"
  }
}
```

Install:
```bash
yarn add @coral-xyz/anchor @inco/solana-sdk @solana/web3.js
```

### 2. Initialize Provider and Program

```typescript
import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { IncoToken } from "../target/types/inco_token"; // Your IDL
import { encryptValue, decryptValue } from "@inco/solana-sdk";

// Setup provider
const provider = anchor.AnchorProvider.env();
anchor.setProvider(provider);

// Load program
const programId = new anchor.web3.PublicKey("9y5V6sxRGNGCEWETbfuZFjpZPFn7CRCSrcn5rgZbCvSn");
const program = anchor.workspace.IncoToken as Program<IncoToken>;
```

### 3. Create a Confidential Mint

```typescript
import { Keypair } from "@solana/web3.js";

async function createConfidentialMint(
  authority: Keypair,
  decimals: number = 9
): Promise<string> {
  const mintKeypair = Keypair.generate();
  
  // Encrypt initial supply (e.g., 1,000,000 tokens)
  const initialSupply = 1_000_000_000_000_000n; // 1M with 9 decimals
  const encryptedSupply = await encryptValue(initialSupply);
  
  const tx = await program.methods
    .initializeMint(decimals, encryptedSupply)
    .accounts({
      mint: mintKeypair.publicKey,
      mintAuthority: authority.publicKey,
      freezeAuthority: authority.publicKey,
      systemProgram: anchor.web3.SystemProgram.programId,
      rent: anchor.web3.SYSVAR_RENT_PUBKEY,
    })
    .signers([mintKeypair, authority])
    .rpc();
  
  console.log("Mint created:", mintKeypair.publicKey.toBase58());
  return tx;
}
```

### 4. Create Token Account

```typescript
async function createTokenAccount(
  mint: anchor.web3.PublicKey,
  owner: anchor.web3.PublicKey,
  payer: Keypair
): Promise<anchor.web3.PublicKey> {
  const tokenAccountKeypair = Keypair.generate();
  
  const tx = await program.methods
    .initializeAccount()
    .accounts({
      account: tokenAccountKeypair.publicKey,
      mint: mint,
      owner: owner,
      rent: anchor.web3.SYSVAR_RENT_PUBKEY,
      systemProgram: anchor.web3.SystemProgram.programId,
    })
    .signers([tokenAccountKeypair, payer])
    .rpc();
  
  return tokenAccountKeypair.publicKey;
}
```

### 5. Confidential Transfer

```typescript
async function confidentialTransfer(
  from: anchor.web3.PublicKey,
  to: anchor.web3.PublicKey,
  owner: Keypair,
  amount: bigint // Amount in smallest units (e.g., lamports)
): Promise<string> {
  // Encrypt the transfer amount
  const encryptedAmount = await encryptValue(amount);
  
  const tx = await program.methods
    .transfer(encryptedAmount)
    .accounts({
      from: from,
      to: to,
      owner: owner.publicKey,
    })
    .signers([owner])
    .rpc();
  
  console.log("Transfer signature:", tx);
  return tx;
}

// Example usage
const signature = await confidentialTransfer(
  ownerTokenAccount,
  recipientTokenAccount,
  ownerKeypair,
  250_000_000n // 0.25 tokens with 9 decimals
);
```

### 6. Decrypt Balance (Client-Side Only)

```typescript
async function getDecryptedBalance(
  tokenAccount: anchor.web3.PublicKey,
  decryptionKey: string // Your private decryption key
): Promise<bigint> {
  // Fetch account data
  const accountInfo = await program.account.tokenAccount.fetch(tokenAccount);
  
  // Decrypt the encrypted balance handle
  const decryptedBalance = await decryptValue(
    accountInfo.balance, // This is the Euint128 handle
    decryptionKey
  );
  
  return decryptedBalance;
}
```

### 7. Mint Tokens

```typescript
async function mintTokens(
  mint: anchor.web3.PublicKey,
  destination: anchor.web3.PublicKey,
  authority: Keypair,
  amount: bigint
): Promise<string> {
  const encryptedAmount = await encryptValue(amount);
  
  const tx = await program.methods
    .mintTo(encryptedAmount)
    .accounts({
      mint: mint,
      account: destination,
      owner: authority.publicKey,
    })
    .signers([authority])
    .rpc();
  
  return tx;
}
```

### 8. Burn Tokens

```typescript
async function burnTokens(
  tokenAccount: anchor.web3.PublicKey,
  mint: anchor.web3.PublicKey,
  owner: Keypair,
  amount: bigint
): Promise<string> {
  const encryptedAmount = await encryptValue(amount);
  
  const tx = await program.methods
    .burn(encryptedAmount)
    .accounts({
      account: tokenAccount,
      mint: mint,
      owner: owner.publicKey,
    })
    .signers([owner])
    .rpc();
  
  return tx;
}
```

---

## Program-to-Program Integration (CPI)

### 1. Add Dependency to Your Program

In your program's `Cargo.toml`:

```toml
[dependencies]
anchor-lang = "0.31.1"
anchor-spl = "0.31.1"
inco-lightning = "0.1.4"

[dependencies.inco-token]
path = "../path/to/inco-token" # Or use git dependency
features = ["cpi"]
```

### 2. Import Types

```rust
use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token};
use inco_lightning::Euint128;
use inco_token::{
    cpi::accounts::Transfer,
    program::IncoToken,
};
```

### 3. Example: Payment Processor with Confidential Transfers

```rust
use anchor_lang::prelude::*;
use inco_token::{self, cpi::accounts::Transfer, program::IncoToken};
use inco_lightning::Euint128;

declare_id!("YourProgramID");

#[program]
pub mod payment_processor {
    use super::*;

    /// Process a confidential payment
    pub fn process_payment(
        ctx: Context<ProcessPayment>,
        encrypted_amount: Euint128,
    ) -> Result<()> {
        // Your business logic here
        msg!("Processing confidential payment");
        
        // Perform confidential transfer via CPI
        let cpi_accounts = Transfer {
            from: ctx.accounts.payer_token_account.to_account_info(),
            to: ctx.accounts.merchant_token_account.to_account_info(),
            owner: ctx.accounts.payer.to_account_info(),
        };
        
        let cpi_program = ctx.accounts.inco_token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        
        inco_token::cpi::transfer(cpi_ctx, encrypted_amount)?;
        
        msg!("Payment processed successfully");
        Ok(())
    }
}

#[derive(Accounts)]
pub struct ProcessPayment<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    
    /// Payer's confidential token account
    #[account(mut)]
    pub payer_token_account: AccountInfo<'info>,
    
    /// Merchant's confidential token account
    #[account(mut)]
    pub merchant_token_account: AccountInfo<'info>,
    
    /// Inco Token Program
    pub inco_token_program: Program<'info, IncoToken>,
}
```

### 4. Example: Escrow with Confidential Amounts

```rust
#[program]
pub mod confidential_escrow {
    use super::*;

    pub fn create_escrow(
        ctx: Context<CreateEscrow>,
        encrypted_amount: Euint128,
    ) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;
        escrow.depositor = ctx.accounts.depositor.key();
        escrow.beneficiary = ctx.accounts.beneficiary.key();
        escrow.encrypted_amount = encrypted_amount;
        escrow.is_released = false;
        
        // Transfer tokens to escrow account via CPI
        let cpi_accounts = Transfer {
            from: ctx.accounts.depositor_token_account.to_account_info(),
            to: ctx.accounts.escrow_token_account.to_account_info(),
            owner: ctx.accounts.depositor.to_account_info(),
        };
        
        let cpi_ctx = CpiContext::new(
            ctx.accounts.inco_token_program.to_account_info(),
            cpi_accounts,
        );
        
        inco_token::cpi::transfer(cpi_ctx, encrypted_amount)?;
        
        Ok(())
    }
    
    pub fn release_escrow(ctx: Context<ReleaseEscrow>) -> Result<()> {
        let escrow = &ctx.accounts.escrow;
        require!(!escrow.is_released, ErrorCode::AlreadyReleased);
        
        // Transfer from escrow to beneficiary
        let seeds = &[
            b"escrow".as_ref(),
            escrow.depositor.as_ref(),
            &[ctx.bumps.escrow],
        ];
        let signer_seeds = &[&seeds[..]];
        
        let cpi_accounts = Transfer {
            from: ctx.accounts.escrow_token_account.to_account_info(),
            to: ctx.accounts.beneficiary_token_account.to_account_info(),
            owner: ctx.accounts.escrow.to_account_info(),
        };
        
        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.inco_token_program.to_account_info(),
            cpi_accounts,
            signer_seeds,
        );
        
        inco_token::cpi::transfer(cpi_ctx, escrow.encrypted_amount)?;
        
        ctx.accounts.escrow.is_released = true;
        Ok(())
    }
}

#[account]
pub struct Escrow {
    pub depositor: Pubkey,
    pub beneficiary: Pubkey,
    pub encrypted_amount: Euint128,
    pub is_released: bool,
}

#[derive(Accounts)]
pub struct CreateEscrow<'info> {
    #[account(
        init,
        payer = depositor,
        space = 8 + 32 + 32 + 16 + 1,
        seeds = [b"escrow", depositor.key().as_ref()],
        bump
    )]
    pub escrow: Account<'info, Escrow>,
    
    #[account(mut)]
    pub depositor: Signer<'info>,
    
    /// CHECK: Beneficiary address
    pub beneficiary: AccountInfo<'info>,
    
    #[account(mut)]
    pub depositor_token_account: AccountInfo<'info>,
    
    #[account(mut)]
    pub escrow_token_account: AccountInfo<'info>,
    
    pub inco_token_program: Program<'info, IncoToken>,
    pub system_program: Program<'info, System>,
}
```

### 5. Example: Confidential NFT Marketplace

```rust
#[program]
pub mod nft_marketplace {
    use super::*;

    pub fn list_nft(
        ctx: Context<ListNFT>,
        encrypted_price: Euint128,
    ) -> Result<()> {
        let listing = &mut ctx.accounts.listing;
        listing.seller = ctx.accounts.seller.key();
        listing.nft_mint = ctx.accounts.nft_mint.key();
        listing.encrypted_price = encrypted_price;
        listing.is_sold = false;
        
        Ok(())
    }
    
    pub fn buy_nft(ctx: Context<BuyNFT>) -> Result<()> {
        let listing = &ctx.accounts.listing;
        require!(!listing.is_sold, ErrorCode::AlreadySold);
        
        // Transfer payment from buyer to seller
        let cpi_accounts = Transfer {
            from: ctx.accounts.buyer_payment_account.to_account_info(),
            to: ctx.accounts.seller_payment_account.to_account_info(),
            owner: ctx.accounts.buyer.to_account_info(),
        };
        
        let cpi_ctx = CpiContext::new(
            ctx.accounts.inco_token_program.to_account_info(),
            cpi_accounts,
        );
        
        // Transfer the encrypted price amount
        inco_token::cpi::transfer(cpi_ctx, listing.encrypted_price)?;
        
        // Transfer NFT to buyer (standard SPL token transfer for the NFT itself)
        // ... NFT transfer logic ...
        
        ctx.accounts.listing.is_sold = true;
        Ok(())
    }
}

#[account]
pub struct Listing {
    pub seller: Pubkey,
    pub nft_mint: Pubkey,
    pub encrypted_price: Euint128,
    pub is_sold: bool,
}
```

---

## Common Use Cases

### 1. Privacy Coin / Anonymous Payments

Build a privacy-focused payment system where transaction amounts are hidden:

```typescript
// Client creates wallet with confidential balance
const wallet = await createTokenAccount(privacyCoinMint, user.publicKey, user);

// User sends payment without revealing amount
await confidentialTransfer(
  userWallet,
  merchantWallet,
  user,
  encryptedPaymentAmount
);

// Only user and merchant can decrypt their balances
const balance = await getDecryptedBalance(userWallet, userPrivateKey);
```

### 2. Confidential DeFi (Lending/Borrowing)

```rust
// Lending protocol with hidden collateral amounts
pub fn deposit_collateral(
    ctx: Context<DepositCollateral>,
    encrypted_amount: Euint128,
) -> Result<()> {
    // Transfer confidential tokens to lending pool
    inco_token::cpi::transfer(
        ctx.accounts.transfer_ctx(),
        encrypted_amount,
    )?;
    
    // Store encrypted collateral in user account
    ctx.accounts.user_position.encrypted_collateral = encrypted_amount;
    Ok(())
}
```

### 3. Salary Payments (Private Payroll)

```typescript
// Company pays employees without revealing individual salaries
async function payEmployees(employees: EmployeePayment[]) {
  for (const emp of employees) {
    const encryptedSalary = await encryptValue(emp.salaryAmount);
    await confidentialTransfer(
      companyTreasury,
      emp.walletAddress,
      companyAuthority,
      encryptedSalary
    );
  }
}
```

### 4. Confidential Token Swaps (DEX Integration)

```rust
// Swap protocol where trade amounts are encrypted
pub fn swap_tokens(
    ctx: Context<SwapTokens>,
    encrypted_amount_in: Euint128,
    encrypted_amount_out: Euint128,
) -> Result<()> {
    // Transfer token A (confidential)
    inco_token::cpi::transfer(
        ctx.accounts.transfer_a_ctx(),
        encrypted_amount_in,
    )?;
    
    // Transfer token B (confidential)
    inco_token::cpi::transfer(
        ctx.accounts.transfer_b_ctx(),
        encrypted_amount_out,
    )?;
    
    Ok(())
}
```

### 5. Gaming with Hidden In-Game Currency

```typescript
// Players can't see each other's token balances
async function rewardPlayer(
  player: PublicKey,
  gameTokenAccount: PublicKey,
  rewardAmount: bigint
) {
  const encrypted = await encryptValue(rewardAmount);
  await mintTokens(gameTokenMint, gameTokenAccount, gameAuthority, encrypted);
}
```

### 6. Confidential Governance Tokens

```rust
// DAO voting with hidden token weights
pub fn cast_vote(
    ctx: Context<CastVote>,
    proposal_id: u64,
    encrypted_voting_power: Euint128,
) -> Result<()> {
    // Verify user has enough encrypted tokens
    // Vote weight is hidden but verifiable
    let vote = &mut ctx.accounts.vote;
    vote.encrypted_weight = encrypted_voting_power;
    vote.proposal = proposal_id;
    
    Ok(())
}
```

---

## Security Best Practices

### 1. Key Management

- **Never expose decryption keys** on-chain or in public repositories
- Store user decryption keys securely (hardware wallets, encrypted storage)
- Use Inco's key derivation for deterministic encryption

```typescript
// Good: Store keys in secure env
const decryptionKey = process.env.USER_DECRYPTION_KEY;

// Bad: Hardcoded keys
const decryptionKey = "my-secret-key-123"; // ❌ Never do this
```

### 2. Validate Encrypted Operations

Always verify encrypted amounts before operations:

```rust
pub fn validate_transfer(
    ctx: Context<ValidateTransfer>,
    encrypted_amount: Euint128,
) -> Result<()> {
    // Use Inco's encrypted comparison
    let has_sufficient_balance = inco_lightning::e_gte(
        ctx.accounts.token_account.balance,
        encrypted_amount,
    )?;
    
    require!(has_sufficient_balance, ErrorCode::InsufficientFunds);
    Ok(())
}
```

### 3. Audit Trail with Encrypted Memos

```typescript
// Add encrypted memos for compliance
await program.methods
  .addMemo(encryptedMemoText)
  .accounts({
    transaction: txAccount,
    authority: user.publicKey,
  })
  .signers([user])
  .rpc();
```

### 4. Rate Limiting and Access Control

```rust
#[account]
pub struct UserAccount {
    pub owner: Pubkey,
    pub last_transfer: i64,
    pub daily_limit: Euint128, // Encrypted daily limit
}

pub fn transfer_with_limit(
    ctx: Context<TransferWithLimit>,
    encrypted_amount: Euint128,
) -> Result<()> {
    let clock = Clock::get()?;
    let user = &ctx.accounts.user_account;
    
    // Check rate limit
    require!(
        clock.unix_timestamp - user.last_transfer > 60, // 1 min cooldown
        ErrorCode::RateLimited
    );
    
    // Verify against daily limit (encrypted comparison)
    let within_limit = inco_lightning::e_lte(
        encrypted_amount,
        user.daily_limit,
    )?;
    require!(within_limit, ErrorCode::ExceedsDailyLimit);
    
    // Proceed with transfer
    inco_token::cpi::transfer(ctx.accounts.transfer_ctx(), encrypted_amount)?;
    Ok(())
}
```

### 5. Testing with Decryption

Always test encrypted operations by decrypting in tests:

```typescript
it("Should transfer correct encrypted amount", async () => {
  const amount = 1_000_000n;
  const encrypted = await encryptValue(amount);
  
  await confidentialTransfer(from, to, owner, encrypted);
  
  // Decrypt and verify
  const balance = await getDecryptedBalance(to, decryptionKey);
  assert.equal(balance, amount);
});
```

---

## Example Project Structure

```
my-confidential-dapp/
├── programs/
│   └── my-program/
│       ├── Cargo.toml          # Add inco-token dependency
│       └── src/
│           └── lib.rs          # CPI to inco-token
├── app/
│   ├── src/
│   │   ├── utils/
│   │   │   └── encryption.ts   # Encryption helpers
│   │   └── hooks/
│   │       └── useIncoToken.ts # React hooks for token ops
│   └── package.json            # Add @inco/solana-sdk
├── tests/
│   └── integration.ts          # Test with both programs
└── Anchor.toml                 # Reference inco-token program
```

---

## Resources

- [Inco Lightning Docs](https://docs.inco.org)
- [Anchor Framework](https://www.anchor-lang.com/)
- [Solana Cookbook](https://solanacookbook.com/)
- [This Repository](../) - Full source code and tests

---

## Troubleshooting

**Issue:** `Error: Encrypted operation failed`
- **Solution:** Ensure Inco Lightning services are available on your network (Devnet for production, localnet may need mocks)

**Issue:** `Account not found`
- **Solution:** Verify the program ID matches your deployment and accounts are initialized

**Issue:** `Decryption returns incorrect values`
- **Solution:** Check that you're using the correct decryption key associated with the account owner

---

## Next Steps

1. **Fork this repository** and customize the token logic
2. **Deploy to Devnet** for testing with real Inco infrastructure
3. **Build your dApp** using the client-side examples
4. **Integrate via CPI** if building complex protocols
5. **Audit your implementation** before mainnet deployment

For questions or support, open an issue in this repository or consult the Inco Discord community.
