export const CONFIG = {
  solana: {
    mint: "7vgj2vpwMbKMZF7z15V1Knaf1poDQwKc6wF53tgejups",
    minAmount: 20_000,
    rpcUrl: process.env.SOLANA_RPC_URL!,
  },
  ethereum: {
    nftContract: "0xe2a5bfbbd797689819067ed50348a0de8e1db018",
    tokenId: 1,
    rpcUrl: process.env.ETH_RPC_URL!,
  },
  roles: {
    solHolderRoleId: "1448419097812402361",
    ethNftHolderRoleId: "1448419163151269948",
  },
  verifyCooldownSeconds: 5,
  // verifyCooldownSeconds: 5 * 60,
  linkBaseUrl: "http://localhost:3000/link",
  guildId: process.env.DISCORD_GUILD_ID!,
  verificationChannelId: process.env.DISCORD_VERIFICATION_CHANNEL_ID!,
};
