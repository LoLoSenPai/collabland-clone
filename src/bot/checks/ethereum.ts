import { ethers } from "ethers";
import { CONFIG } from "../config";

const provider = new ethers.JsonRpcProvider(CONFIG.ethereum.rpcUrl);

const erc1155Abi = [
  "function balanceOf(address account, uint256 id) view returns (uint256)",
];

export async function hasRequiredEthNft(owner: string): Promise<boolean> {
  const contract = new ethers.Contract(
    CONFIG.ethereum.nftContract,
    erc1155Abi,
    provider
  );

  const tokenId = BigInt(CONFIG.ethereum.tokenId);
  const balance = (await contract.balanceOf(owner, tokenId)) as bigint;

  const zero = BigInt(0);

  console.log("[ETH CHECK]", {
    owner,
    tokenId: CONFIG.ethereum.tokenId,
    balance: balance.toString(),
  });

  return balance > zero;
}
