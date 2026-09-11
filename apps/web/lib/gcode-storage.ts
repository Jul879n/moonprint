import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

function storageRoot(): string {
  const dir = process.env.GCODE_STORAGE_DIR;
  if (!dir) throw new Error("GCODE_STORAGE_DIR no está definida");
  return path.resolve(dir);
}

export function thumbnailPath(sha256: string): string {
  return path.join(storageRoot(), "thumbnails", `${sha256}.png`);
}

export function gcodeAbsolutePath(storageKey: string): string {
  return path.join(storageRoot(), storageKey);
}

/**
 * Escribe el cuerpo de la petición a disco en streaming, calculando el
 * sha256 al vuelo — nunca carga el archivo completo en memoria (ver plan:
 * "Parser de G-code" y riesgo de subida de archivos grandes).
 */
export async function streamUploadToDisk(
  body: ReadableStream<Uint8Array>,
): Promise<{ storageKey: string; sha256: string; sizeBytes: number }> {
  const root = storageRoot();
  await mkdir(root, { recursive: true });

  const tmpName = `.tmp-${Date.now()}-${Math.random().toString(36).slice(2)}.gcode`;
  const tmpPath = path.join(root, tmpName);

  const hash = createHash("sha256");
  let sizeBytes = 0;
  const nodeStream = Readable.fromWeb(body as import("node:stream/web").ReadableStream<Uint8Array>);
  nodeStream.on("data", (chunk: Buffer) => {
    hash.update(chunk);
    sizeBytes += chunk.length;
  });

  const writeStream = createWriteStream(tmpPath);
  try {
    await pipeline(nodeStream, writeStream);
  } catch (err) {
    await rm(tmpPath, { force: true });
    throw err;
  }

  const sha256 = hash.digest("hex");
  const finalName = `${sha256}.gcode`;
  const finalPath = path.join(root, finalName);

  const alreadyExists = await stat(finalPath).then(
    () => true,
    () => false,
  );
  if (alreadyExists) {
    await rm(tmpPath, { force: true });
  } else {
    await rename(tmpPath, finalPath);
  }

  return { storageKey: finalName, sha256, sizeBytes };
}
