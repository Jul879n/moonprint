#!/usr/bin/env node
import { parseGcode } from "./parse";

const [, , filePath] = process.argv;
if (!filePath) {
  console.error("uso: gcode-inspect <archivo.gcode>");
  process.exit(1);
}

const result = await parseGcode(filePath);
console.log(
  JSON.stringify(
    {
      ...result,
      thumbnail: result.thumbnail
        ? { width: result.thumbnail.width, height: result.thumbnail.height, pngBytes: result.thumbnail.png.length }
        : null,
    },
    null,
    2,
  ),
);
