import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/bot/prisma";

export async function POST(req: NextRequest) {
  const { token } = await req.json();

  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const linkToken = await prisma.linkToken.findUnique({ where: { token } });
  if (!linkToken) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }
  if (linkToken.expiresAt < new Date()) {
    return NextResponse.json({ error: "Token expired" }, { status: 400 });
  }

  await prisma.user.update({
    where: { discordId: linkToken.discordId },
    data: { solAddress: null },
  });

  return NextResponse.json({ ok: true });
}
