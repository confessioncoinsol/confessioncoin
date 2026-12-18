// All settings come from environment variables (set them in Vercel > Settings > Environment Variables).
const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const num = (k, d) => { const v = parseFloat(env(k, '')); return isFinite(v) ? v : d; };

const CLUSTER = env('CLUSTER', 'mainnet-beta'); // mainnet-beta | devnet | localnet
const DEFAULT_RPC = {
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
  devnet: 'https://api.devnet.solana.com',
  localnet: 'http://127.0.0.1:8899',
};

module.exports = {
  CLUSTER,
  RPC_URL: env('RPC_URL', DEFAULT_RPC[CLUSTER] || DEFAULT_RPC['mainnet-beta']),
  // public address that receives penance (confessions are read from its history)
  PENANCE_ADDRESS: env('PENANCE_ADDRESS', '8rg8uTTPWDiErB7VrKJWZwoyQj2QLeozozc3spemP4V5'),
  // pump.fun token mint (contract address). Empty until launch: then only SOL penance works.
  TOKEN_MINT: env('TOKEN_MINT', ''),
  TOKEN_SYMBOL: env('TOKEN_SYMBOL', 'CFN'),
  // penance is a random 1-5 units, as in 2014
  PENANCE_SOL_UNIT: num('PENANCE_SOL_UNIT', 0.0001),
  PENANCE_TOKEN_UNIT: num('PENANCE_TOKEN_UNIT', 1000),
  // faucet
  FAUCET_SECRET: env('FAUCET_SECRET', ''), // base58 secret key of the faucet wallet
  FAUCET_AMOUNT: num('FAUCET_AMOUNT', 10000), // tokens per drip
  FAUCET_MIN_SOL: num('FAUCET_MIN_SOL', 0.001), // receiver must already hold this much SOL (stops empty bot wallets)
  FAUCET_DAILY_CAP: num('FAUCET_DAILY_CAP', 300), // drips per day across everyone
  FAUCET_COOLDOWN_HOURS: num('FAUCET_COOLDOWN_HOURS', 24),
  // optional storage for likes, ids, faucet limits (Upstash Redis / Vercel KV REST)
  REDIS_URL: env('UPSTASH_REDIS_REST_URL', env('KV_REST_API_URL', '')),
  REDIS_TOKEN: env('UPSTASH_REDIS_REST_TOKEN', env('KV_REST_API_TOKEN', '')),
  ADMIN_TOKEN: env('ADMIN_TOKEN', ''), // for hiding spam confessions
  SALT: env('SALT', 'confessioncoin'),
  // largest confession accepted, same as 2014
  MAX_CONFESSION_SIZE: 500,
  MAX_MEMO_BYTES: 560,
  LAST_ARCHIVED: 167,
};
