# Client-Side Integration Examples

This directory contains ready-to-use React/TypeScript examples for integrating Inco confidential tokens into your dApp.

## Files

### `useConfidentialToken.ts`
A React hook that provides a clean API for all confidential token operations:
- Create mints and token accounts
- Transfer, mint, and burn tokens
- Decrypt balances (client-side only)
- Approve delegates
- Freeze/thaw accounts

### `ConfidentialWallet.tsx`
A complete wallet UI component demonstrating:
- Account management
- Balance decryption
- Token transfers
- Mint/burn operations
- Error handling and loading states

## Quick Start

### 1. Install Dependencies

```bash
npm install @coral-xyz/anchor @inco/solana-sdk @solana/web3.js @solana/wallet-adapter-react
```

### 2. Setup Wallet Provider

Wrap your app with Solana wallet providers:

```tsx
import { WalletAdapterNetwork } from '@solana/wallet-adapter-base';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-wallets';
import { clusterApiUrl } from '@solana/web3.js';

function App() {
  const network = WalletAdapterNetwork.Devnet;
  const endpoint = clusterApiUrl(network);
  const wallets = [new PhantomWalletAdapter()];

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          {/* Your app components */}
          <ConfidentialWallet />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
```

### 3. Use the Hook in Your Components

```tsx
import { useConfidentialToken } from './useConfidentialToken';

function MyComponent() {
  const { transfer, mint, burn, decryptBalance } = useConfidentialToken();

  const handleSend = async () => {
    const amount = BigInt(1_000_000_000); // 1 token with 9 decimals
    await transfer(fromAccount, toAccount, amount);
  };

  return <button onClick={handleSend}>Send 1 Token</button>;
}
```

## Usage Examples

### Create a Confidential Payment

```tsx
const PaymentButton = () => {
  const { transfer } = useConfidentialToken();
  const wallet = useWallet();

  const payMerchant = async () => {
    const merchantAddress = new PublicKey('MerchantPublicKey...');
    const amount = BigInt(5_000_000_000); // 5 tokens

    try {
      const signature = await transfer(
        wallet.publicKey, // from
        merchantAddress,  // to
        amount,
        'Coffee payment'  // optional memo
      );
      
      console.log('Payment successful:', signature);
    } catch (error) {
      console.error('Payment failed:', error);
    }
  };

  return <button onClick={payMerchant}>Pay 5 Tokens</button>;
};
```

### Decrypt and Display Balance

```tsx
const BalanceDisplay = ({ tokenAccount }: { tokenAccount: PublicKey }) => {
  const { decryptBalance } = useConfidentialToken();
  const [balance, setBalance] = useState<string>('');
  const [key, setKey] = useState<string>('');

  const handleDecrypt = async () => {
    try {
      const decrypted = await decryptBalance(tokenAccount, key);
      const formatted = (Number(decrypted) / 1e9).toFixed(9);
      setBalance(formatted);
    } catch (error) {
      console.error('Decryption failed:', error);
    }
  };

  return (
    <div>
      <input 
        type="password" 
        placeholder="Decryption key"
        value={key}
        onChange={(e) => setKey(e.target.value)}
      />
      <button onClick={handleDecrypt}>Decrypt Balance</button>
      {balance && <p>Balance: {balance} tokens</p>}
    </div>
  );
};
```

### Mint Rewards to Users

```tsx
const RewardSystem = () => {
  const { mint } = useConfidentialToken();
  
  const rewardUser = async (userTokenAccount: PublicKey) => {
    const rewardMint = new PublicKey('RewardMintAddress...');
    const rewardAmount = BigInt(100_000_000_000); // 100 tokens
    
    try {
      const signature = await mint(
        rewardMint,
        userTokenAccount,
        rewardAmount
      );
      
      console.log('Reward minted:', signature);
    } catch (error) {
      console.error('Minting failed:', error);
    }
  };

  return <button onClick={() => rewardUser(userAccount)}>Claim Reward</button>;
};
```

### Burn Tokens for In-Game Purchase

```tsx
const GameStore = () => {
  const { burn } = useConfidentialToken();
  const wallet = useWallet();
  
  const purchaseItem = async (price: bigint) => {
    const gameMint = new PublicKey('GameTokenMint...');
    const userAccount = new PublicKey('UserTokenAccount...');
    
    try {
      // Burn tokens as payment
      await burn(userAccount, gameMint, price);
      
      // Grant item to user
      console.log('Item purchased successfully');
    } catch (error) {
      console.error('Purchase failed:', error);
    }
  };

  return (
    <button onClick={() => purchaseItem(BigInt(50_000_000_000))}>
      Buy Item (50 tokens)
    </button>
  );
};
```

## Next.js Integration

For Next.js apps, ensure wallet adapters are client-side only:

```tsx
// components/WalletProvider.tsx
'use client';

import dynamic from 'next/dynamic';

const WalletProviderDynamic = dynamic(
  () => import('./WalletProviderImpl'),
  { ssr: false }
);

export default WalletProviderDynamic;
```

## TypeScript Types

Add the IDL types to your project:

```bash
# Generate types from IDL
anchor idl parse -f target/idl/inco_token.json > types/inco_token.ts
```

## Security Best Practices

1. **Never expose decryption keys**: Store in secure client-side storage (e.g., encrypted localStorage)
2. **Validate addresses**: Always verify token account ownership before operations
3. **Handle errors gracefully**: Show user-friendly messages for failed transactions
4. **Rate limiting**: Prevent spam by limiting transaction frequency
5. **Confirm before large transfers**: Ask for user confirmation on significant amounts

## Common Patterns

### Subscription Payment System

```tsx
const Subscription = () => {
  const { transfer } = useConfidentialToken();
  
  const payMonthly = async () => {
    const subscriptionFee = BigInt(10_000_000_000); // 10 tokens/month
    await transfer(userAccount, serviceAccount, subscriptionFee, 'Monthly subscription');
  };
  
  useEffect(() => {
    const interval = setInterval(payMonthly, 30 * 24 * 60 * 60 * 1000); // 30 days
    return () => clearInterval(interval);
  }, []);
};
```

### Privacy-Preserving Tip Jar

```tsx
const TipJar = ({ creatorAccount }: { creatorAccount: PublicKey }) => {
  const { transfer } = useConfidentialToken();
  const [amount, setAmount] = useState('');
  
  const sendTip = async () => {
    const tipAmount = BigInt(parseFloat(amount) * 1e9);
    await transfer(userAccount, creatorAccount, tipAmount, 'Anonymous tip');
    setAmount('');
  };
  
  return (
    <div>
      <input 
        type="number" 
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        placeholder="Tip amount"
      />
      <button onClick={sendTip}>Send Anonymous Tip</button>
    </div>
  );
};
```

## Testing

Test your integration with Devnet:

```tsx
// tests/token.test.ts
import { useConfidentialToken } from '../useConfidentialToken';
import { renderHook, act } from '@testing-library/react-hooks';

describe('Confidential Token Hook', () => {
  it('should create a mint', async () => {
    const { result } = renderHook(() => useConfidentialToken());
    
    await act(async () => {
      const mint = await result.current.createMint(9, 1000n);
      expect(mint).toBeDefined();
    });
  });
});
```

## Troubleshooting

**Issue**: `Transaction simulation failed`
- Check that all accounts exist and have correct owners
- Verify you have enough SOL for transaction fees
- Ensure encrypted amounts are properly formatted

**Issue**: `Decryption returns undefined`
- Verify you're using the correct decryption key for that account
- Check that Inco services are available on your network

**Issue**: `Wallet not connected`
- Ensure wallet adapter is properly configured
- Check that user has approved the connection

## Resources

- [Main Integration Guide](../../docs/INTEGRATION_GUIDE.md)
- [Solana Wallet Adapter](https://github.com/solana-labs/wallet-adapter)
- [React Hooks Guide](https://react.dev/reference/react)
- [Inco SDK Docs](https://docs.inco.org)

## License

MIT
