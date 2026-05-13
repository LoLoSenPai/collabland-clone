// src/shared/messages.ts
export function buildSolanaVerificationMessage(token: string, address: string) {
  return [
    "Discord wallet verification",
    "Chain: Solana",
    `Token: ${token}`,
    `Address: ${address}`,
  ].join("\n");
}

export function buildEthereumVerificationMessage(
  token: string,
  address: string
) {
  return [
    "Discord wallet verification",
    "Chain: Ethereum",
    `Token: ${token}`,
    `Address: ${address}`,
  ].join("\n");
}
