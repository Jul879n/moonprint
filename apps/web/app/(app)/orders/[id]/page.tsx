import { prisma } from "@app3d/db";
import { spoolman } from "@/lib/spoolman";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/ui/status-dot";
import { orderStatusTone } from "@/lib/status-tone";
import { GcodeUploadForm } from "./gcode-upload-form";
import { ManualLineForm } from "./manual-line-form";
import { OrderLineRow } from "./order-line-row";
import { PhotoManager } from "./photo-manager";
import { PublicLinkPanel } from "./public-link-panel";

export const dynamic = "force-dynamic";

const clpFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Borrador",
  QUOTED: "Cotizado",
  APPROVED: "Aprobado",
  IN_PRODUCTION: "En producción",
  READY: "Listo",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [order, spools] = await Promise.all([
    prisma.order.findUnique({
      where: { id },
      include: {
        customer: true,
        lines: { include: { quote: true, gcodeFile: true, jobs: true } },
        photos: true,
      },
    }),
    spoolman.listSpools(),
  ]);
  if (!order) notFound();

  const activeSpools = spools.filter((s) => !s.archived);

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">{order.code}</h1>
          <Badge variant="secondary">
            <StatusDot tone={orderStatusTone[order.status] ?? "neutral"} />
            {STATUS_LABEL[order.status] ?? order.status}
          </Badge>
        </div>
        <p className="text-muted-foreground text-sm">{order.customer.name}</p>
      </div>

      <div className="divide-y rounded-lg border">
        {order.lines.length === 0 && (
          <p className="text-muted-foreground p-6 text-sm">Sin líneas todavía.</p>
        )}
        {order.lines.map((line) => (
          <OrderLineRow
            key={line.id}
            orderId={order.id}
            spools={activeSpools}
            line={{
              id: line.id,
              description: line.description,
              quantity: line.quantity,
              unitPriceCLP: line.unitPriceCLP,
              gcodeFileId: line.gcodeFileId,
              queued: line.jobs.some(
                (job) => job.status !== "COMPLETED" && job.status !== "CANCELLED" && job.status !== "FAILED",
              ),
              quote: line.quote
                ? { seconds: line.quote.seconds, grams: line.quote.grams.toNumber() }
                : null,
            }}
          />
        ))}
        <div className="flex items-center justify-between p-4 font-medium">
          <span>Total neto</span>
          <span>{clpFormatter.format(order.totalNetCLP)}</span>
        </div>
        <div className="text-muted-foreground flex items-center justify-between p-4 text-sm">
          <span>Total con IVA</span>
          <span>{clpFormatter.format(order.totalGrossCLP)}</span>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <GcodeUploadForm orderId={order.id} spools={activeSpools} />
        <ManualLineForm orderId={order.id} />
        <PublicLinkPanel orderId={order.id} hasLink={order.publicTokenHash !== null} />
        <PhotoManager orderId={order.id} photos={order.photos} />
      </div>
    </div>
  );
}
