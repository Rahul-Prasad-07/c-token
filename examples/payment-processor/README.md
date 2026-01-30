# Payment Processor Example

This example demonstrates how to build a Solana program that integrates with the Inco confidential token program via Cross-Program Invocation (CPI).

## Overview

The Payment Processor is a simple merchant payment system where:
- Merchants register and receive confidential payments
- Customer payment amounts are encrypted (using Inco's `Euint128`)
- Transfers happen via CPI to the inco-token program
- Merchants can process refunds
- All amounts remain confidential on-chain

## Features

- **Initialize Merchant**: Create merchant accounts with configurable fees
- **Process Payment**: Accept confidential payments from customers via CPI
- **Process Refund**: Return funds to customers (merchant-initiated)
- **Toggle Status**: Enable/disable merchant payment acceptance
- **Event Logging**: Track payments and refunds with encrypted amounts

## Architecture

```
Customer Wallet
    ↓ (calls)
Payment Processor Program
    ↓ (CPI)
Inco Token Program
    ↓ (transfers encrypted tokens)
Merchant Token Account
```

## Building

```bash
# From the example directory
anchor build

# Or from the root of lightning-rod-solana
cd examples/payment-processor
anchor build
```

## Testing

1. Start a local validator or connect to devnet:
```bash
solana-test-validator
# OR
solana config set --url devnet
```

2. Deploy both programs:
```bash
# Deploy inco-token first (from root)
cd ../../
anchor deploy

# Deploy payment-processor
cd examples/payment-processor
anchor deploy
```

3. Run the test suite:
```bash
anchor test
```

## Usage Example

### TypeScript Client

```typescript
import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PaymentProcessor } from "../target/types/payment_processor";
import { encryptValue } from "@inco/solana-sdk";

// Setup
const program = anchor.workspace.PaymentProcessor as Program<PaymentProcessor>;
const provider = anchor.AnchorProvider.env();

// 1. Initialize a merchant
const merchantKeypair = anchor.web3.Keypair.generate();
const [merchantPDA] = anchor.web3.PublicKey.findProgramAddressSync(
  [Buffer.from("merchant"), merchantKeypair.publicKey.toBuffer()],
  program.programId
);

await program.methods
  .initializeMerchant("Coffee Shop", 250) // 2.5% fee
  .accounts({
    merchant: merchantPDA,
    authority: merchantKeypair.publicKey,
    paymentTokenAccount: merchantTokenAccount, // Pre-created confidential token account
    systemProgram: anchor.web3.SystemProgram.programId,
  })
  .signers([merchantKeypair])
  .rpc();

// 2. Customer makes a payment
const paymentAmount = 5_000_000_000n; // 5 tokens (9 decimals)
const encryptedAmount = await encryptValue(paymentAmount);

await program.methods
  .processPayment(encryptedAmount, "Coffee purchase")
  .accounts({
    merchant: merchantPDA,
    customer: customerKeypair.publicKey,
    customerTokenAccount: customerTokenAccount,
    merchantTokenAccount: merchantTokenAccount,
    incoTokenProgram: INCO_TOKEN_PROGRAM_ID,
  })
  .signers([customerKeypair])
  .rpc();

// 3. Merchant processes a refund
const refundAmount = 1_000_000_000n; // 1 token
const encryptedRefund = await encryptValue(refundAmount);

await program.methods
  .processRefund(encryptedRefund)
  .accounts({
    merchant: merchantPDA,
    authority: merchantKeypair.publicKey,
    customer: customerKeypair.publicKey,
    customerTokenAccount: customerTokenAccount,
    merchantTokenAccount: merchantTokenAccount,
    incoTokenProgram: INCO_TOKEN_PROGRAM_ID,
  })
  .signers([merchantKeypair])
  .rpc();
```

## Key Integration Points

### 1. Cargo Dependency

Add inco-token as a dependency with CPI feature:

```toml
[dependencies.inco-token]
path = "../../../programs/inco-token"
features = ["cpi"]
```

### 2. CPI Transfer Call

```rust
use inco_token::cpi::accounts::Transfer;

let cpi_accounts = Transfer {
    from: ctx.accounts.customer_token_account.to_account_info(),
    to: ctx.accounts.merchant_token_account.to_account_info(),
    authority: ctx.accounts.customer.to_account_info(),
};

let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
inco_token::cpi::transfer(cpi_ctx, encrypted_amount)?;
```

### 3. PDA Signing (for Refunds)

```rust
let seeds = &[
    b"merchant",
    merchant.authority.as_ref(),
    &[merchant.bump],
];
let signer_seeds = &[&seeds[..]];

let cpi_ctx = CpiContext::new_with_signer(
    cpi_program,
    cpi_accounts,
    signer_seeds
);
```

## Real-World Applications

This pattern can be adapted for:

1. **E-commerce platforms** - Hide customer purchase amounts
2. **Subscription services** - Confidential recurring payments
3. **Tip/donation systems** - Anonymous contributions
4. **B2B invoicing** - Private business transactions
5. **Gaming economies** - Hidden player balances
6. **DeFi protocols** - Confidential yield farming, lending

## Security Considerations

- Always validate token accounts match expected mints
- Use PDA authorities for program-controlled transfers
- Implement rate limiting for high-value operations
- Validate encrypted amounts before processing (use Inco's comparison ops)
- Emit events for audit trails (amounts remain encrypted)

## Extending This Example

Ideas to expand functionality:

- **Multi-merchant escrow**: Hold payments until delivery confirmation
- **Subscription manager**: Automated recurring confidential payments
- **Fee splitting**: Use Inco's encrypted arithmetic to split payments
- **Loyalty rewards**: Issue encrypted reward points
- **Invoice system**: Link payments to off-chain invoices

## Resources

- [Main Integration Guide](../../docs/INTEGRATION_GUIDE.md)
- [Inco Lightning Documentation](https://docs.inco.org)
- [Anchor CPI Guide](https://www.anchor-lang.com/docs/cross-program-invocations)

## License

MIT
