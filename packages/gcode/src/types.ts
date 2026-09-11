/** Contrato del parser. Ver plan: "Parser de G-code". */

export interface GcodeFilamentUsage {
  extruderIndex: number;
  grams: number;
  lengthMm?: number;
}

export interface GcodeThumbnail {
  width: number;
  height: number;
  png: Buffer;
}

export interface ParsedGcode {
  slicer?: string;
  estimatedSeconds?: number;
  layerCount?: number;
  filaments: GcodeFilamentUsage[];
  objectNames: string[];
  thumbnail: GcodeThumbnail | null;
  /** Campos que no se pudieron determinar; nunca se inventan valores. */
  warnings: string[];
}
