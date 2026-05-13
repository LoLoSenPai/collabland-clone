import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/bot/prisma";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");

  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const linkToken = await prisma.linkToken.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!linkToken) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }
  if (linkToken.expiresAt < new Date()) {
    return NextResponse.json({ error: "Token expired" }, { status: 400 });
  }

  return NextResponse.json({
    solAddress: linkToken.user?.solAddress ?? null,
    ethAddress: linkToken.user?.ethAddress ?? null,
  });
}
