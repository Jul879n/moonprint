import { prisma } from "@app3d/db";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";

const MAX_PHOTO_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function photosRoot(): string {
  const dir = process.env.GCODE_STORAGE_DIR;
  if (!dir) throw new Error("GCODE_STORAGE_DIR no está definida");
  return path.join(path.resolve(dir), "photos");
}

/**
 * Fotos de pedidos: a diferencia del G-code (cientos de MB), son imágenes de
 * pocos MB — usar `request.formData()` aquí es una simplificación razonable,
 * no el mismo riesgo de memoria que justificó el streaming manual del G-code.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const orderId = form.get("orderId");
  const file = form.get("file");
  const caption = form.get("caption");

  if (typeof orderId !== "string" || !orderId) {
    return NextResponse.json({ error: "Falta orderId" }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Falta el archivo" }, { status: 400 });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: `Tipo no permitido: ${file.type}` }, { status: 415 });
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return NextResponse.json({ error: "La foto supera 15 MB" }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const storageKey = `${sha256}-${randomUUID().slice(0, 8)}.${ext}`;

  await mkdir(photosRoot(), { recursive: true });
  await writeFile(path.join(photosRoot(), storageKey), buffer);

  const photo = await prisma.orderPhoto.create({
    data: {
      orderId,
      storageKey,
      caption: typeof caption === "string" && caption ? caption : null,
    },
  });

  return NextResponse.json({ photo: { id: photo.id, storageKey: photo.storageKey } });
}
