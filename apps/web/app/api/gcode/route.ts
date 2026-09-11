import { parseGcode } from "@app3d/gcode";
import { prisma } from "@app3d/db";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { gcodeAbsolutePath, streamUploadToDisk, thumbnailPath } from "@/lib/gcode-storage";

export const runtime = "nodejs";

const MAX_UPLOAD_BYTES = 250 * 1024 * 1024; // 250 MB, ver plan (riesgo: límite de Cloudflare)

const withFilaments = { filaments: true } as const;

/**
 * Sube un G-code en streaming (nunca `request.formData()`, que cargaría el
 * archivo completo en memoria). El nombre original va en la cabecera
 * `x-filename`; el cuerpo de la petición ES el archivo.
 */
export async function POST(request: NextRequest) {
  const originalName = request.headers.get("x-filename");
  if (!originalName) {
    return NextResponse.json({ error: "Falta la cabecera x-filename" }, { status: 400 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: `El archivo supera el límite de ${MAX_UPLOAD_BYTES / 1024 / 1024} MB` },
      { status: 413 },
    );
  }

  if (!request.body) {
    return NextResponse.json({ error: "Sin cuerpo en la petición" }, { status: 400 });
  }

  let sha256: string;
  let storageKey: string;
  let sizeBytes: number;
  try {
    ({ sha256, storageKey, sizeBytes } = await streamUploadToDisk(request.body));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error al guardar el archivo" },
      { status: 500 },
    );
  }

  const existing = await prisma.gcodeFile.findUnique({
    where: { sha256 },
    include: withFilaments,
  });
  if (existing) {
    return NextResponse.json({ gcodeFile: serializeGcodeFile(existing) });
  }

  const parsed = await parseGcode(gcodeAbsolutePath(storageKey));

  let thumbnailKey: string | null = null;
  if (parsed.thumbnail) {
    const dest = thumbnailPath(sha256);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, parsed.thumbnail.png);
    thumbnailKey = path.join("thumbnails", `${sha256}.png`);
  }

  const created = await prisma.gcodeFile.create({
    data: {
      originalName,
      storageKey,
      sizeBytes: BigInt(sizeBytes),
      sha256,
      slicer: parsed.slicer,
      estimatedSeconds: parsed.estimatedSeconds,
      layerCount: parsed.layerCount,
      objectCount: parsed.objectNames.length,
      objectNames: parsed.objectNames,
      thumbnailKey,
      parseWarnings: parsed.warnings,
      filaments: {
        create: parsed.filaments.map((f) => ({
          extruderIndex: f.extruderIndex,
          grams: f.grams,
          ...(f.lengthMm !== undefined ? { lengthMm: f.lengthMm } : {}),
        })),
      },
    },
    include: withFilaments,
  });

  return NextResponse.json({ gcodeFile: serializeGcodeFile(created) });
}

function serializeGcodeFile(g: {
  id: string;
  originalName: string;
  sizeBytes: bigint;
  sha256: string;
  slicer: string | null;
  estimatedSeconds: number | null;
  layerCount: number | null;
  objectNames: string[];
  thumbnailKey: string | null;
  parseWarnings: string[];
  filaments: { extruderIndex: number; grams: unknown; lengthMm: unknown }[];
}) {
  return {
    id: g.id,
    originalName: g.originalName,
    sizeBytes: g.sizeBytes.toString(),
    sha256: g.sha256,
    slicer: g.slicer,
    estimatedSeconds: g.estimatedSeconds,
    layerCount: g.layerCount,
    objectNames: g.objectNames,
    thumbnailKey: g.thumbnailKey,
    parseWarnings: g.parseWarnings,
    filaments: g.filaments.map((f) => ({
      extruderIndex: f.extruderIndex,
      grams: Number(f.grams),
      lengthMm: f.lengthMm !== null ? Number(f.lengthMm) : null,
    })),
  };
}

export type UploadedGcodeFile = ReturnType<typeof serializeGcodeFile>;
