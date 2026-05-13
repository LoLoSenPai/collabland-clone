import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/bot/prisma";
import { buildEthereumVerificationMessage } from "@/shared/messages";
import { ethers } from "ethers";

export async function POST(req: NextRequest) {
  const { token, ethAddress, signature } = await req.json();

  if (!token || !ethAddress || !signature) {
    return NextResponse.json(
      { error: "Missing token, ethAddress or signature" },
      { status: 400 }
    );
  }

  const linkToken = await prisma.linkToken.findUnique({ where: { token } });
  if (!linkToken) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }
  if (linkToken.expiresAt < new Date()) {
    return NextResponse.json({ error: "Token expired" }, { status: 400 });
  }

  try {
    const message = buildEthereumVerificationMessage(token, ethAddress);
    const recovered = ethers.verifyMessage(message, signature);

    if (recovered.toLowerCase() !== ethAddress.toLowerCase()) {
      return NextResponse.json(
        { error: "Invalid Ethereum signature" },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Error verifying Ethereum signature" },
      { status: 400 }
    );
  }

  await prisma.user.upsert({
    where: { discordId: linkToken.discordId },
    create: { discordId: linkToken.discordId, ethAddress },
    update: { ethAddress },
  });

  return NextResponse.json({ ok: true });
}
