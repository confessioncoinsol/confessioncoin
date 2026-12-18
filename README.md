# ConfessionCoin, on Solana

The 2014 Cryptocurrency Confessional, revived as a pump.fun token. The site is the original 2014 page and
stylesheet; the only changes are listed in `build/solana.py`.

## How it works
- **Confess**: the visitor writes a confession and presses Confess. The "Pay for your Confession!" dialog
  asks for a random 1-5 unit penance, in ConfessionCoins or SOL. The server builds one Solana transaction
  (payment to the penance wallet + the confession in a memo), the visitor's wallet (Phantom, Solflare,
  Backpack) approves it, and the confession is on chain forever.
- **Reading**: `/api/confessions` reads every memo payment to the penance wallet from the chain and numbers
  them from #168 on, after the 167 archived 2014 confessions. Anyone paying penance with a memo from any
  wallet becomes a confession too.
- **Like / me too**: counted once per visitor (stored in Redis).
- **Tip**: confessions with a Solana tip address get a tip button that sends coins or SOL from the wallet.
- **Faucet**: Faucets page gives free coins once per day per address and per IP, with a daily cap,
  only to wallets that already hold a little SOL.
- **Block explorer**: Solscan.

## Layout
- `build/build.py` builds `public/index.html` from `orig/` (2014 html), `data/` (confessions, images, css),
  `build/app.js` (page script) and `build/solana.py` (Solana/pump.fun changes). Run `npm run build:site`.
- `api/*.js` Vercel functions, all logic in `api/_lib/`.
- `server.js` local server (`node server.js`).
- `docs/LAUNCH.md` launch checklist.
- `scripts/` local test chain setup + end-to-end tests, and the one-time launch helper.
- `snapshot-2014-blank.html` the site as it was before Solana (blank starting point).

## Deploy (Vercel)
1. vercel.com > Add New Project > import this GitHub repo. Framework: Other. No build command.
2. Storage > Marketplace > Upstash Redis > connect to the project.
3. Settings > Environment Variables: see `.env.example`.
4. After the pump.fun launch: set `TOKEN_MINT`, send coins + ~0.05 SOL to the faucet wallet, run
   `scripts/prepare-penance-account.js` once, redeploy.

## Local test
```
solana-test-validator --reset &
node scripts/localnet-setup.js token2022      # writes .env.localnet
set -a; . ./.env.localnet; set +a; node server.js &
node scripts/e2e-api.js
```
