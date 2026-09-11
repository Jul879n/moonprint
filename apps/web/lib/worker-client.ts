function workerUrl(): string {
  const url = process.env.WORKER_URL;
  if (!url) throw new Error("WORKER_URL no está definida");
  return url;
}

function workerToken(): string {
  const token = process.env.WORKER_TOKEN;
  if (!token) throw new Error("WORKER_TOKEN no está definida");
  return token;
}

/** Bus web→worker: HTTP con secreto compartido (ver plan). Solo server-side. */
async function command(path: string, body?: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${workerUrl()}${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${workerToken()}`,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`Worker ${path} → ${res.status}: ${await res.text()}`);
  }
}

export const workerClient = {
  start: (printJobId: string) => command("/commands/start", { printJobId }),
  pause: () => command("/commands/pause"),
  resume: () => command("/commands/resume"),
  cancel: () => command("/commands/cancel"),
  emergencyStop: () => command("/commands/emergency-stop"),
};
