/**
 * Avisos de fin de trabajo. Discord y Telegram no necesitan credenciales
 * propias del usuario más allá de una URL/bot (a diferencia de Web Push,
 * que exige claves VAPID y un service worker, o correo, que exige SMTP) —
 * quedan pendientes hasta que existan esas credenciales (ver ROADMAP.md).
 * Cualquiera de las dos, ambas o ninguna pueden estar configuradas; cada
 * envío es best-effort y nunca revienta el flujo de `finalize-job`.
 */
export interface JobOutcome {
  printerName: string;
  filename: string;
  status: "COMPLETED" | "CANCELLED" | "FAILED";
  orderCode: string | null;
}

const STATUS_TEXT: Record<JobOutcome["status"], string> = {
  COMPLETED: "✅ terminó",
  CANCELLED: "⏹️ se canceló",
  FAILED: "❌ falló",
};

function formatMessage(job: JobOutcome): string {
  const order = job.orderCode ? ` (pedido ${job.orderCode})` : "";
  return `${job.printerName}: "${job.filename}"${order} ${STATUS_TEXT[job.status]}.`;
}

async function notifyDiscord(webhookUrl: string, text: string): Promise<void> {
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content: text }),
  });
  if (!res.ok) throw new Error(`Discord ${res.status}: ${await res.text()}`);
}

async function notifyTelegram(botToken: string, chatId: string, text: string): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}: ${await res.text()}`);
}

export async function sendJobOutcomeNotifications(job: JobOutcome): Promise<void> {
  const text = formatMessage(job);
  const tasks: Promise<void>[] = [];

  const discordUrl = process.env.DISCORD_WEBHOOK_URL;
  if (discordUrl) tasks.push(notifyDiscord(discordUrl, text));

  const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
  const telegramChatId = process.env.TELEGRAM_CHAT_ID;
  if (telegramToken && telegramChatId) tasks.push(notifyTelegram(telegramToken, telegramChatId, text));

  const results = await Promise.allSettled(tasks);
  for (const result of results) {
    if (result.status === "rejected") {
      // eslint-disable-next-line no-console
      console.error("[notifications]", result.reason);
    }
  }
}
