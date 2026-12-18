# Launch checklist

## Before launch (once)
1. **Open the penance wallet**: send 0.002 SOL to `8rg8uTTPWDiErB7VrKJWZwoyQj2QLeozozc3spemP4V5`.
   A Solana wallet with 0 SOL can't receive tiny payments, so SOL confessions fail until this is done.
2. Import both wallets into Phantom as a backup (secrets are in the private project file, never in git).

## pump.fun form
- Name: `ConfessionCoin`
- Ticker: to be decided (`CFN` is already used on Solana by a small unrelated token)
- Description: `Are your secrets eating away at you? Clear your conscience by confessing your darkest secrets. Pay a small penance and your confession is stored anonymously in the blockchain, immortalized forever. The Cryptocurrency Confessional, since 2014.`
- Image: `token-image.png` from the launch kit
- Website: https://confessioncoin.vercel.app
- X / Telegram: leave empty unless accounts exist

## Right after launch
1. Vercel > Settings > Environment Variables, add:
   - `TOKEN_MINT` = the contract address from pump.fun
   - `TOKEN_SYMBOL` = the ticker
   - `FAUCET_SECRET` = faucet `secret_base58` from the private wallets file
   - `RPC_URL` = a free Helius mainnet URL (recommended; the public Solana RPC is rate-limited)
   Then Deployments > ⋯ > Redeploy.
2. Fund the faucet `7Mi4oB3CrNXsj3Hz9Zfw5TM2GquYBNDy9AaU9hCkQswt`: coins (10,000 per visitor per day) + 0.05 SOL for fees.
3. Create the penance wallet's coin account (Claude can run `scripts/prepare-penance-account.js`).
4. Check: https://confessioncoin.vercel.app/api/faucet shows `"ready":true`.

## Hiding spam
POST `/api/admin` with `{"token": ADMIN_TOKEN, "id": 123}` hides confession #123 (`"hide": false` brings it back).
