# Quick Integration Reference

This is a quick reference for integrating Inco confidential tokens into your Solana projects. For detailed explanations, see the [full Integration Guide](INTEGRATION_GUIDE.md).

## Setup Checklist

- [ ] Install dependencies: `@coral-xyz/anchor`, `@inco/solana-sdk`, `@solana/web3.js`
- [ ] Add Inco Token program ID: `9y5V6sxRGNGCEWETbfuZFjpZPFn7CRCSrcn5rgZbCvSn`
- [ ] Connect to Devnet (Inco Lightning is deployed there)
- [ ] Configure wallet provider in your dApp

## Client-Side (TypeScript)

### Basic Setup
```typescript
import * as anchor from "@coral-xyz/anchor";
import { encryptValue, decryptValue } from "@inco/solana-sdk";

const programId = new anchor.web3.PublicKey("9y5V6sxRGNGCEWETbfuZFjpZPFn7CRCSrcn5rgZbCvSn");
const program = anchor.workspace.IncoToken as Program<IncoToken>;
```

### Common Operations

#### Transfer
```typescript
const amount = 1_000_000_000n; // 1 token (9 decimals)
const encryptedAmount = await encryptValue(amount);

await program.methods
  .transfer(encryptedAmount)
  .accounts({ from, to, authority })
  .rpc();
```

#### Mint
```typescript
const encryptedAmount = await encryptValue(1000n);
await program.methods
  .mintTo(encryptedAmount)
  .accounts({ mint, account, authority })
  .rpc();
```

#### Burn
```typescript
const encryptedAmount = await encryptValue(500n);
await program.methods
  .burn(encryptedAmount)
  .accounts({ account, mint, authority })
  .rpc();
```

#### Decrypt Balance
```typescript
const accountInfo = await program.account.tokenAccount.fetch(tokenAccount);
const balance = await decryptValue(accountInfo.balance, userDecryptionKey);
```

---

## Program-to-Program (Rust CPI)

### Cargo.toml
```toml
[dependencies]
anchor-lang = "0.31.1"
inco-lightning = "0.1.4"

[dependencies.inco-token]
path = "../path/to/inco-token"
features = ["cpi"]
```

### Transfer via CPI
```rust
use inco_token::cpi::accounts::Transfer;
use inco_lightning::Euint128;

let cpi_accounts = Transfer {
    from: ctx.accounts.from.to_account_info(),
    to: ctx.accounts.to.to_account_info(),
    authority: ctx.accounts.authority.to_account_info(),
};

let cpi_ctx = CpiContext::new(
    ctx.accounts.inco_token_program.to_account_info(),
    cpi_accounts
);

inco_token::cpi::transfer(cpi_ctx, encrypted_amount)?;
```

### With PDA Signing
```rust
let seeds = &[b"authority", &[bump]];
let signer_seeds = &[&seeds[..]];

let cpi_ctx = CpiContext::new_with_signer(
    cpi_program,
    cpi_accounts,
    signer_seeds
);

inco_token::cpi::transfer(cpi_ctx, encrypted_amount)?;
```

---

## React Hook (Copy-Paste Ready)

```typescript
// useConfidentialToken.ts
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import * as anchor from '@coral-xyz/anchor';
import { encryptValue, decryptValue } from '@inco/solana-sdk';

export function useConfidentialToken() {
  const { connection } = useConnection();
  const wallet = useWallet();
  
  const transfer = async (from, to, amount) => {
    const provider = new anchor.AnchorProvider(connection, wallet, {});
    const program = new anchor.Program(idl, programId, provider);
    
    const encrypted = await encryptValue(amount);
    return await program.methods
      .transfer(encrypted)
      .accounts({ from, to, authority: wallet.publicKey })
      .rpc();
  };
  
  return { transfer, /* other functions */ };
}
```

---

## Use Cases Quick Links

| Use Case | Example Location | Key Feature |
|----------|------------------|-------------|
| Payment Processor | [examples/payment-processor](../examples/payment-processor/) | CPI transfers with merchant accounts |
| React dApp | [examples/client-integration](../examples/client-integration/) | Wallet UI with encryption |
| Privacy Coin | [docs/INTEGRATION_GUIDE.md#privacy-coin](INTEGRATION_GUIDE.md#privacy-coin) | Hidden balances |
| DeFi Lending | [docs/INTEGRATION_GUIDE.md#defi](INTEGRATION_GUIDE.md#defi) | Confidential collateral |
| NFT Marketplace | [docs/INTEGRATION_GUIDE.md#nft](INTEGRATION_GUIDE.md#nft) | Hidden listing prices |
| Gaming Economy | [docs/INTEGRATION_GUIDE.md#gaming](INTEGRATION_GUIDE.md#gaming) | Private in-game currency |

---

## Network Configuration

### Devnet (Recommended for Testing)
```bash
solana config set --url devnet
solana airdrop 2
```

Environment:
```bash
export ANCHOR_PROVIDER_URL=https://api.devnet.solana.com
export ANCHOR_WALLET=~/.config/solana/id.json
```

### Localnet
```bash
solana-test-validator
```

Environment:
```bash
export ANCHOR_PROVIDER_URL=http://127.0.0.1:8899
export ANCHOR_WALLET=~/.config/solana/id.json
```

---

## Common Errors & Solutions

| Error | Solution |
|-------|----------|
| `ANCHOR_PROVIDER_URL not defined` | Set env var or use network-specific test scripts |
| `Transaction simulation failed` | Check account ownership and SOL balance |
| `Decryption returns undefined` | Verify correct decryption key for account |
| `Account not found` | Ensure accounts are initialized before use |

---

## Testing Commands

```bash
# Run all tests
anchor test

# Test on localnet
yarn test:token:localnet

# Test on devnet
yarn test:token:devnet
```

---

## Security Checklist

- [ ] Never commit decryption keys to git
- [ ] Validate all account owners before CPI
- [ ] Use encrypted comparisons (not decryption) in programs
- [ ] Implement rate limiting for sensitive operations
- [ ] Test with small amounts first
- [ ] Audit contract before mainnet deployment

---

## Resources

- **Full Guide**: [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md)
- **Payment Example**: [examples/payment-processor/](../examples/payment-processor/)
- **React Components**: [examples/client-integration/](../examples/client-integration/)
- **Main Repo**: [../README.md](../README.md)
- **Inco Docs**: https://docs.inco.org
- **Anchor Docs**: https://www.anchor-lang.com/

---

## Next Steps

1. Clone this repository
2. Run `anchor build && anchor test`
3. Explore the examples in `examples/`
4. Read the full [Integration Guide](INTEGRATION_GUIDE.md)
5. Start building your confidential dApp!

For questions, open an issue or check the Inco Discord.
