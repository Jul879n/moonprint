/** Almacena los G-code subidos en un tmpdir propio y expone sus metadatos reales. */
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseGcode } from "@app3d/gcode";
import type { HistoryJobMetadata, UploadedFile } from "./types";

const files = new Map<string, UploadedFile>();
let uploadDir: string | null = null;

async function getUploadDir(): Promise<string> {
  uploadDir ??= await mkdtemp(path.join(tmpdir(), "moonraker-sim-"));
  return uploadDir;
}

export async function storeUpload(filename: string, data: Buffer): Promise<UploadedFile> {
  const dir = await getUploadDir();
  const filePath = path.join(dir, filename);
  await writeFile(filePath, data);

  const parsed = await parseGcode(filePath);
  const metadata: HistoryJobMetadata = {
    ...(parsed.estimatedSeconds !== undefined ? { estimated_time: parsed.estimatedSeconds } : {}),
    filament_weight_total: parsed.filaments.reduce((sum, f) => sum + f.grams, 0),
    ...(parsed.layerCount !== undefined ? { layer_count: parsed.layerCount } : {}),
    thumbnails: [],
  };

  if (parsed.thumbnail) {
    const thumbDir = path.join(dir, ".thumbnails");
    await mkdir(thumbDir, { recursive: true });
    const relativePath = path.join(".thumbnails", `${filename}.png`);
    await writeFile(path.join(dir, relativePath), parsed.thumbnail.png);
    metadata.thumbnails.push({
      width: parsed.thumbnail.width,
      height: parsed.thumbnail.height,
      relative_path: relativePath,
    });
  }

  const uploaded: UploadedFile = { filename, path: filePath, parsed, metadata };
  files.set(filename, uploaded);
  return uploaded;
}

export function getUpload(filename: string): UploadedFile | undefined {
  return files.get(filename);
}
