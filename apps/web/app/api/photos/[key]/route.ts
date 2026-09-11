import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Nombre de archivo generado por nosotros: sha256-hex8.ext, nada más. */
const SAFE_KEY_RE = /^[a-f0-9]{64}-[a-f0-9]{8}\.(jpg|png|webp)$/;

const CONTENT_TYPE: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!SAFE_KEY_RE.test(key)) {
    return NextResponse.json({ error: "Clave inválida" }, { status: 400 });
  }
  const dir = process.env.GCODE_STORAGE_DIR;
  if (!dir) return NextResponse.json({ error: "No configurado" }, { status: 500 });

  try {
    const data = await readFile(path.join(path.resolve(dir), "photos", key));
    const ext = key.split(".").pop()!;
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "content-type": CONTENT_TYPE[ext] ?? "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  }
}
