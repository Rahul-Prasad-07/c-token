# Integration Architecture Overview

This document explains the architecture and data flow when integrating Inco confidential tokens into your Solana applications.

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Your dApp Frontend                       │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────┐   │
│  │   React UI   │  │ Wallet Conn  │  │  Encryption Utils  │   │
│  │  Components  │  │   Provider   │  │  (@inco/sdk)       │   │
│  └──────────────┘  └──────────────┘  └────────────────────┘   │
│         │                  │                    │                │
│         └──────────────────┴────────────────────┘                │
│                            ↓                                     │
└────────────────────────────┼─────────────────────────────────────┘
                             │
                    [Encrypt amounts]
                             │
                             ↓
┌─────────────────────────────────────────────────────────────────┐
│                      Solana Blockchain                           │
│                                                                   │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │              Your Custom Program (Optional)                │ │
│  │  ┌─────────────────────────────────────────────────────┐  │ │
│  │  │  Business Logic (e.g., Payment Processor, DEX)      │  │ │
│  │  │  - Validates operations                              │  │ │
│  │  │  - Manages state                                     │  │ │
│  │  │  - Calls Inco Token via CPI                         │  │ │
│  │  └─────────────────────────────────────────────────────┘  │ │
│  └───────────────────────────┬───────────────────────────────┘ │
│                               │ CPI                              │
│                               ↓                                  │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │              Inco Token Program                            │ │
│  │  ┌─────────────────────────────────────────────────────┐  │ │
│  │  │  Core Operations:                                    │  │ │
│  │  │  - initialize_mint()                                 │  │ │
│  │  │  - initialize_account()                              │  │ │
│  │  │  - transfer() ← Uses encrypted arithmetic           │  │ │
│  │  │  - mint_to()                                         │  │ │
│  │  │  - burn()                                            │  │ │
│  │  │  - approve()                                         │  │ │
│  │  │  - freeze_account()                                  │  │ │
│  │  └─────────────────────────────────────────────────────┘  │ │
│  └───────────────────────────┬───────────────────────────────┘ │
│                               │ CPI                              │
│                               ↓                                  │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │           Inco Lightning Infrastructure                    │ │
│  │  ┌─────────────────────────────────────────────────────┐  │ │
│  │  │  Encrypted Operations:                               │  │ │
│  │  │  - e_add(a, b)    → encrypted addition              │  │ │
│  │  │  - e_sub(a, b)    → encrypted subtraction           │  │ │
│  │  │  - e_mul(a, b)    → encrypted multiplication        │  │ │
│  │  │  - e_gte(a, b)    → encrypted comparison            │  │ │
│  │  │  - e_decrypt(val) → secure decryption (TEE)         │  │ │
│  │  └─────────────────────────────────────────────────────┘  │ │
│  └───────────────────────────────────────────────────────────┘ │
│                                                                   │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │                   On-Chain Accounts                        │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐  │ │
│  │  │    Mint     │  │   Token     │  │    Metadata     │  │ │
│  │  │  Authority  │  │  Accounts   │  │   (Optional)    │  │ │
│  │  │  Decimals   │  │  Owner      │  │   Name/Symbol   │  │ │
│  │  │  Encrypted  │  │  Encrypted  │  │   URI           │  │ │
│  │  │  Supply     │  │  Balance    │  │                 │  │ │
│  │  └─────────────┘  └─────────────┘  └─────────────────┘  │ │
│  └───────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                             │
                    [Decrypt for user]
                             │
                             ↓
┌─────────────────────────────────────────────────────────────────┐
│                    User's Secure Environment                     │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │  Client-Side Decryption (with private key)                │ │
│  │  - User sees actual balance                               │ │
│  │  - Blockchain only stores encrypted handle                │ │
│  └───────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

## Data Flow: Confidential Transfer Example

### Step-by-Step Flow

```
1. USER INITIATES TRANSFER
   ┌─────────────┐
   │   Frontend  │ User clicks "Send 100 tokens"
   │   (React)   │
   └──────┬──────┘
          │
          ↓
   [Call useConfidentialToken.transfer()]
          │
          ↓
   ┌─────────────┐
   │   Encrypt   │ encryptValue(100_000_000_000n)
   │   Amount    │ → Returns Euint128 handle
   └──────┬──────┘
          │
          ↓

2. TRANSACTION SUBMITTED TO BLOCKCHAIN
   ┌─────────────────────┐
   │  Solana Transaction │
   │  ┌───────────────┐  │
   │  │ Instruction:  │  │
   │  │  transfer()   │  │
   │  │  - from: A    │  │
   │  │  - to: B      │  │
   │  │  - amount:    │  │
   │  │    [encrypted]│  │
   │  └───────────────┘  │
   └──────────┬──────────┘
              │
              ↓

3. PROGRAM EXECUTION (On-Chain)
   ┌─────────────────────────────────────────┐
   │  Inco Token Program                     │
   │  pub fn transfer(                       │
   │    ctx: Context<Transfer>,              │
   │    encrypted_amount: Euint128           │
   │  ) -> Result<()> {                      │
   │                                         │
   │    // 1. Load accounts                 │
   │    let from = &mut ctx.accounts.from;  │
   │    let to = &mut ctx.accounts.to;      │
   │                                         │
   │    // 2. Check sufficient balance      │
   │    //    (via encrypted comparison)    │
   │    let sufficient = inco_lightning      │
   │      ::e_gte(                           │
   │        from.balance,                   │
   │        encrypted_amount                │
   │      )?;                                │
   │    require!(sufficient, Error::...);   │
   │                                         │
   │    // 3. Update balances (encrypted)   │
   │    from.balance = inco_lightning        │
   │      ::e_sub(                           │
   │        from.balance,                   │
   │        encrypted_amount                │
   │      )?;                                │
   │                                         │
   │    to.balance = inco_lightning          │
   │      ::e_add(                           │
   │        to.balance,                      │
   │        encrypted_amount                │
   │      )?;                                │
   │                                         │
   │    Ok(())                               │
   │  }                                      │
   └─────────────────────────────────────────┘
              │
              ↓

4. ENCRYPTED ARITHMETIC (Inco Lightning)
   ┌──────────────────────────────────────┐
   │  Homomorphic Operations              │
   │  - No decryption needed!             │
   │  - Operates directly on ciphertext   │
   │  - Result is still encrypted         │
   │                                      │
   │  Example:                            │
   │  e_sub(balance: 500, amount: 100)   │
   │  → Returns encrypted(400)            │
   └──────────────────────────────────────┘
              │
              ↓

5. STATE UPDATED (Still Encrypted)
   ┌──────────────────────────────────────┐
   │  Token Account A                     │
   │  balance: [encrypted handle]         │
   │  (actual value: 400, hidden)         │
   └──────────────────────────────────────┘
   
   ┌──────────────────────────────────────┐
   │  Token Account B                     │
   │  balance: [encrypted handle]         │
   │  (actual value: 100, hidden)         │
   └──────────────────────────────────────┘
              │
              ↓

6. CLIENT-SIDE DECRYPTION (Optional)
   ┌─────────────────────────────────────┐
   │  User requests balance              │
   │  decryptBalance(account, key)       │
   │    ↓                                │
   │  Inco TEE decrypts securely         │
   │    ↓                                │
   │  Returns plaintext: 400 tokens      │
   └─────────────────────────────────────┘
```

## Integration Patterns

### Pattern 1: Direct Client Integration (Simple dApps)

```
┌──────────┐
│  Client  │ ──[RPC]──> Inco Token Program ──[CPI]──> Inco Lightning
│  (React) │
└──────────┘
```

**Use Case**: Simple wallets, basic transfers
**Complexity**: Low
**Example**: [examples/client-integration](../examples/client-integration/)

---

### Pattern 2: With Custom Program (Complex Logic)

```
┌──────────┐                    ┌─────────────┐
│  Client  │ ──[RPC]──> Your    │ Inco Token  │ ──[CPI]──> Inco Lightning
│  (React) │            Program │   Program   │
└──────────┘              │     └─────────────┘
                          │
                     [Validates,
                      manages state]
```

**Use Case**: Payment processors, DEXs, lending protocols
**Complexity**: Medium
**Example**: [examples/payment-processor](../examples/payment-processor/)

---

### Pattern 3: Multi-Program Composition

```
┌──────────┐
│  Client  │
└────┬─────┘
     │
     ├──[RPC]──> Program A (e.g., DEX) ──┐
     │                                    │
     ├──[RPC]──> Program B (e.g., Vault)─┤
     │                                    │
     └──[RPC]──> Program C (e.g., Gov) ──┤
                                          ↓
                                    ┌─────────────┐
                                    │ Inco Token  │ ──[CPI]──> Inco Lightning
                                    │   Program   │
                                    └─────────────┘
```

**Use Case**: Complex DeFi ecosystems
**Complexity**: High
**Example**: See [Integration Guide - DeFi Section](INTEGRATION_GUIDE.md#defi)

## Key Concepts

### Encryption Happens Client-Side
```typescript
// Client encrypts before sending
const amount = 1_000_000_000n;
const encrypted = await encryptValue(amount); // ← Client-side
await program.methods.transfer(encrypted).rpc();
```

### On-Chain Operations Are Encrypted
```rust
// Program never sees plaintext
pub fn transfer(
    ctx: Context<Transfer>,
    encrypted_amount: Euint128  // ← Still encrypted!
) -> Result<()> {
    // All arithmetic on encrypted data
    ctx.accounts.from.balance = e_sub(
        ctx.accounts.from.balance,
        encrypted_amount
    )?;
    Ok(())
}
```

### Decryption Is Secure & Controlled
```typescript
// Only user with key can decrypt
const balance = await decryptBalance(account, userPrivateKey);
// Blockchain never stores plaintext
```

## Security Model

```
┌────────────────────────────────────────────────────────┐
│                    TRUST BOUNDARIES                     │
├────────────────────────────────────────────────────────┤
│                                                         │
│  Client Environment (Untrusted)                        │
│  ┌──────────────────────────────────────────────────┐ │
│  │  • User sees plaintext after decryption          │ │
│  │  • Must protect private keys                     │ │
│  │  • Vulnerable to client-side attacks             │ │
│  └──────────────────────────────────────────────────┘ │
│                         │                              │
│                    [Encrypted]                         │
│                         ↓                              │
│  Solana Blockchain (Public)                            │
│  ┌──────────────────────────────────────────────────┐ │
│  │  • Only stores encrypted handles                 │ │
│  │  • Balances are Euint128 (ciphertext)            │ │
│  │  • Cannot derive plaintext from on-chain data    │ │
│  └──────────────────────────────────────────────────┘ │
│                         │                              │
│                       [CPI]                            │
│                         ↓                              │
│  Inco Lightning (Trusted Execution Environment)        │
│  ┌──────────────────────────────────────────────────┐ │
│  │  • Performs encrypted operations                 │ │
│  │  • Decryption only in secure TEE                 │ │
│  │  • Keys never leave secure enclave              │ │
│  └──────────────────────────────────────────────────┘ │
│                                                         │
└────────────────────────────────────────────────────────┘
```

## Performance Considerations

| Operation | Gas Cost | Notes |
|-----------|----------|-------|
| Standard Transfer | ~5,000 compute units | Normal SPL token |
| Confidential Transfer | ~15,000 compute units | Includes encryption overhead |
| Encrypted Comparison | ~8,000 compute units | For balance checks |
| Mint/Burn | ~10,000 compute units | Similar to standard |

**Optimization Tips:**
- Batch operations when possible
- Use memo field sparingly (adds overhead)
- Minimize encrypted comparisons in hot paths
- Cache account data client-side

## Network Requirements

### Devnet (Recommended)
- Inco Lightning infrastructure deployed
- Full feature support
- Free test SOL available

### Localnet
- Requires Inco Lightning mock/simulator
- Limited to testing program logic
- Encrypted operations may fail without Inco services

### Mainnet
- Coming soon (check Inco roadmap)
- Production-ready security audit required
- Real economic value at stake

## Comparison with Alternatives

| Feature | Inco Confidential Tokens | Standard SPL Token | Token-2022 Confidential |
|---------|-------------------------|-------------------|------------------------|
| Balance Privacy | ✅ Always encrypted | ❌ Public | ⚠️ Optional extension |
| Transfer Privacy | ✅ Hidden amounts | ❌ Public | ⚠️ With ZK proofs |
| Computation Type | FHE (homomorphic) | Plaintext | ZK proofs |
| Gas Cost | Higher (~3x) | Baseline | Very high (~10x) |
| Decryption | Client-side w/ key | N/A | Range proofs |
| Use Case | Privacy-first apps | General purpose | Privacy-optional |

## Resources

- **Full Integration Guide**: [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md)
- **Quick Reference**: [QUICK_REFERENCE.md](QUICK_REFERENCE.md)
- **Payment Example**: [examples/payment-processor/](../examples/payment-processor/)
- **React Examples**: [examples/client-integration/](../examples/client-integration/)
- **Inco Lightning Docs**: https://docs.inco.org
- **Anchor Framework**: https://www.anchor-lang.com/

## Questions?

- Open an issue in this repository
- Join the Inco Discord community
- Read the full [Integration Guide](INTEGRATION_GUIDE.md)

---

*Last updated: January 2026*
