// Dev only: sets up a local test chain (solana-test-validator) with a fake pump.fun-style token,
// a penance wallet, a faucet wallet and a visitor wallet. Writes .env.localnet. Never used on mainnet.
//   solana-test-validator --reset &   then   node scripts/localnet-setup.js [token2022]
const fs = require('fs');
const { Connection, Keypair, LAMPORTS_PER_SOL } = require('@solana/web3.js');
const { createMint, getOrCreateAssociatedTokenAccount, mintTo, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } = require('@solana/spl-token');
const bs58 = require('bs58');

(async () => {
  const c = new Connection('http://127.0.0.1:8899', 'confirmed');
  const prog = process.argv[2] === 'token2022' ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
  const [mintAuth, penance, faucet, visitor, poor] = [0, 0, 0, 0, 0].map(() => Keypair.generate());
  for (const k of [mintAuth, penance, faucet, visitor]) {
    const s = await c.requestAirdrop(k.publicKey, 5 * LAMPORTS_PER_SOL);
    await c.confirmTransaction(s, 'confirmed');
  }
  const mint = await createMint(c, mintAuth, mintAuth.publicKey, null, 6, undefined, undefined, prog);
  for (const [k, n] of [[faucet, 1e9], [visitor, 1e6]]) {
    const a = await getOrCreateAssociatedTokenAccount(c, mintAuth, mint, k.publicKey, false, 'confirmed', undefined, prog);
    await mintTo(c, mintAuth, mint, a.address, mintAuth, BigInt(n) * 10n ** 6n, [], undefined, prog);
  }
  const env = {
    CLUSTER: 'localnet', PENANCE_ADDRESS: penance.publicKey.toBase58(), TOKEN_MINT: mint.toBase58(),
    FAUCET_SECRET: bs58.encode(faucet.secretKey), VISITOR_SECRET: bs58.encode(visitor.secretKey), POOR_SECRET: bs58.encode(poor.secretKey),
    ADMIN_TOKEN: 'local-admin', PRIORITY_MICROLAMPORTS: '1000',
  };
  fs.writeFileSync('.env.localnet', Object.entries(env).map(([k, v]) => k + '=' + v).join('\n') + '\n');
  console.log('token program', prog.toBase58(), '\n' + fs.readFileSync('.env.localnet', 'utf8'));
})().catch((e) => { console.error(e); process.exit(1); });
