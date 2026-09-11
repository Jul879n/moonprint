import { prisma } from "@app3d/db";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Estado inicial para pintar de inmediato, antes de que llegue el primer SSE. */
export async function GET() {
  const printer = await prisma.printer.findFirst();
  if (!printer) return NextResponse.json({ printer: null });

  return NextResponse.json({
    printer: {
      id: printer.id,
      name: printer.name,
      state: printer.lastState ?? "offline",
      lastSeenAt: printer.lastSeenAt?.toISOString() ?? null,
    },
  });
}
