import { Connection, PublicKey } from "@solana/web3.js";
import { CONFIG } from "../config";

const connection = new Connection(CONFIG.solana.rpcUrl, "confirmed");

export async function hasRequiredSolToken(owner: string): Promise<boolean> {
  const ownerPk = new PublicKey(owner);
  const mintPk = new PublicKey(CONFIG.solana.mint);

  const resp = await connection.getParsedTokenAccountsByOwner(ownerPk, {
    mint: mintPk,
  });

  let total = 0;
  for (const { account } of resp.value) {
    const info: any = account.data.parsed.info;
    const amount = Number(info.tokenAmount.amount);
    const decimals = info.tokenAmount.decimals;
    total += amount / 10 ** decimals;
  }

  return total >= CONFIG.solana.minAmount;
}
