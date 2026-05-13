import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/bot/prisma";
import { buildSolanaVerificationMessage } from "@/shared/messages";
import nacl from "tweetnacl";
import bs58 from "bs58";

export async function POST(req: NextRequest) {
  const { token, solAddress, signature } = await req.json();

  if (!token || !solAddress || !signature) {
    return NextResponse.json(
      { error: "Missing token, solAddress or signature" },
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
    const message = buildSolanaVerificationMessage(token, solAddress);
    const messageBytes = new TextEncoder().encode(message);
    const pubkeyBytes = bs58.decode(solAddress);
    const sigBytes = bs58.decode(signature);

    const ok = nacl.sign.detached.verify(messageBytes, sigBytes, pubkeyBytes);
    if (!ok) {
      return NextResponse.json(
        { error: "Invalid Solana signature" },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Error verifying Solana signature" },
      { status: 400 }
    );
  }

  await prisma.user.upsert({
    where: { discordId: linkToken.discordId },
    create: { discordId: linkToken.discordId, solAddress },
    update: { solAddress },
  });

  return NextResponse.json({ ok: true });
}
