import { prisma } from "@app3d/db";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/ui/status-dot";
import { orderStatusTone } from "@/lib/status-tone";
import { NewOrderDialog } from "./new-order-dialog";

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

export default async function PedidosPage() {
  const [orders, customers] = await Promise.all([
    prisma.order.findMany({
      include: { customer: true, _count: { select: { lines: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customer.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Pedidos</h1>
          <p className="text-muted-foreground text-sm">{orders.length} en total</p>
        </div>
        <NewOrderDialog customers={customers} />
      </div>

      <div className="divide-y rounded-lg border">
        {orders.length === 0 && (
          <p className="text-muted-foreground p-6 text-sm">Aún no hay pedidos.</p>
        )}
        {orders.map((order) => (
          <Link
            key={order.id}
            href={`/orders/${order.id}`}
            className="hover:bg-accent flex items-center justify-between gap-4 p-4"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-medium">{order.code}</p>
                <Badge variant="secondary">
                  <StatusDot tone={orderStatusTone[order.status] ?? "neutral"} />
                  {STATUS_LABEL[order.status] ?? order.status}
                </Badge>
              </div>
              <p className="text-muted-foreground truncate text-sm">
                {order.customer.name} · {order._count.lines} línea(s)
              </p>
            </div>
            <p className="shrink-0 font-medium">{clpFormatter.format(order.totalNetCLP)}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
