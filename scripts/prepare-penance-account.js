// Run once after the pump.fun launch: creates the penance wallet's token account for the new coin,
// paid by the faucet wallet, so the first person who confesses with coins doesn't pay that ~0.002 SOL.
//   RPC_URL=... TOKEN_MINT=... PENANCE_ADDRESS=... FAUCET_SECRET=... node scripts/prepare-penance-account.js
const { Connection, PublicKey, Keypair, Transaction, sendAndConfirmTransaction } = require('@solana/web3.js');
const { getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } = require('@solana/spl-token');
const bs58 = require('bs58');
(async () => {
  const c = new Connection(process.env.RPC_URL || 'https://api.mainnet-beta.solana.com', 'confirmed');
  const mint = new PublicKey(process.env.TOKEN_MINT);
  const owner = new PublicKey(process.env.PENANCE_ADDRESS);
  const payer = Keypair.fromSecretKey(bs58.decode(process.env.FAUCET_SECRET));
  const prog = (await c.getAccountInfo(mint)).owner.equals(TOKEN_2022_PROGRAM_ID) ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
  const ata = getAssociatedTokenAddressSync(mint, owner, true, prog);
  const tx = new Transaction().add(createAssociatedTokenAccountIdempotentInstruction(payer.publicKey, ata, owner, mint, prog));
  console.log('penance token account', ata.toBase58(), await sendAndConfirmTransaction(c, tx, [payer]));
})().catch((e) => { console.error(e); process.exit(1); });
