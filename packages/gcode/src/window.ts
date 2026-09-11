import { createReadStream } from "node:fs";

/**
 * Lee una ventana acotada [start, end) de un archivo, nunca el archivo completo.
 * El tamaño de la ventana está fijo por los llamadores (unas pocas MB como
 * máximo), así que el consumo de memoria no depende del tamaño del archivo.
 */
export async function readWindow(filePath: string, start: number, end: number): Promise<string> {
  if (end <= start) return "";
  const chunks: Buffer[] = [];
  const stream = createReadStream(filePath, { start, end: end - 1 });
  for await (const chunk of stream) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}
