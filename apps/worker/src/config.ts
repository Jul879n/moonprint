function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} no está definida`);
  return value;
}

export const config = {
  databaseUrl: required("DATABASE_URL"),
  moonrakerUrl: process.env.MOONRAKER_URL ?? "http://localhost:7801",
  moonrakerApiKey: process.env.MOONRAKER_API_KEY || undefined,
  cfAccessClientId: process.env.CF_ACCESS_CLIENT_ID || undefined,
  cfAccessClientSecret: process.env.CF_ACCESS_CLIENT_SECRET || undefined,
  workerToken: required("WORKER_TOKEN"),
  port: Number(process.env.WORKER_PORT ?? 8080),
  spoolmanUrl: required("SPOOLMAN_URL"),
};
