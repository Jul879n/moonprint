import { printerEventsBus } from "@/lib/printer-events-bus";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 15_000;

/**
 * SSE de telemetría de impresora. Un solo cliente Postgres LISTEN por
 * proceso (ver printer-events-bus.ts); heartbeat cada 15s para que
 * Cloudflare no corte el stream por inactividad.
 */
export async function GET(request: NextRequest) {
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start: async (controller) => {
      const send = (payload: string) => {
        try {
          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
        } catch {
          // el controlador ya se cerró (cliente desconectado a mitad de un enqueue)
        }
      };

      unsubscribe = await printerEventsBus.subscribe(send);

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          // idem
        }
      }, HEARTBEAT_MS);
    },
    cancel: () => {
      unsubscribe?.();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  request.signal.addEventListener("abort", () => {
    unsubscribe?.();
    if (heartbeat) clearInterval(heartbeat);
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
