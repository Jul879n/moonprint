import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { thumbnailPath } from "@/lib/gcode-storage";

export const runtime = "nodejs";

/** sha256 son 64 hex chars: rechaza cualquier otra cosa antes de tocar el filesystem. */
const SHA256_RE = /^[a-f0-9]{64}$/;

export async function GET(_request: Request, { params }: { params: Promise<{ sha: string }> }) {
  const { sha } = await params;
  if (!SHA256_RE.test(sha)) {
    return NextResponse.json({ error: "sha256 inválido" }, { status: 400 });
  }
  try {
    const png = await readFile(thumbnailPath(sha));
    return new NextResponse(new Uint8Array(png), {
      headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return NextResponse.json({ error: "Miniatura no encontrada" }, { status: 404 });
  }
}
