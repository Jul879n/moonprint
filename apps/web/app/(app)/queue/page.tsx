import { prisma } from "@app3d/db";
import { QueueRow } from "./queue-row";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const jobs = await prisma.printJob.findMany({
    where: { status: { in: ["QUEUED", "UPLOADING", "PRINTING", "PAUSED"] } },
    include: { gcodeFile: true, orderLine: { include: { order: true } } },
    orderBy: [{ priority: "desc" }, { queuedAt: "asc" }],
  });

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold">Cola de impresión</h1>
        <p className="text-muted-foreground text-sm">{jobs.length} en cola</p>
      </div>

      <div className="divide-y rounded-lg border">
        {jobs.length === 0 && (
          <p className="text-muted-foreground p-6 text-sm">Sin trabajos en cola.</p>
        )}
        {jobs.map((job) => (
          <QueueRow
            key={job.id}
            job={{
              id: job.id,
              status: job.status,
              priority: job.priority,
              filename: job.gcodeFile.originalName,
              orderCode: job.orderLine?.order.code ?? null,
              estimatedSeconds: job.estimatedSeconds,
            }}
          />
        ))}
      </div>
    </div>
  );
}
