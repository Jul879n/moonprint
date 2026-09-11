import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagen de producción (Dockerfile.web): copia solo .next/standalone +
  // .next/static + public, sin necesitar node_modules completos en runtime.
  output: "standalone",
  // Evita que Next regenere AGENTS.md/CLAUDE.md: el proyecto ya tiene los suyos.
  agentRules: false,
  // Los paquetes del monorepo se consumen como fuente TS (workspace:*, sin build
  // propio) — Next debe compilarlos igual que su propio código, no tratarlos
  // como JS externo ya empaquetado.
  transpilePackages: ["@app3d/costing", "@app3d/db", "@app3d/gcode", "@app3d/shared", "@app3d/spoolman"],
};

export default nextConfig;
