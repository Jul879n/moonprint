import { prisma } from "@app3d/db";
import { hashToken } from "@/lib/public-token";
import { isRateLimited } from "@/lib/rate-limit";
import type { Metadata } from "next";
import Image from "next/image";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { StatusDot } from "@/components/ui/status-dot";
import { orderStatusTone } from "@/lib/status-tone";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Estado del pedido",
  robots: { index: false, follow: false },
};

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Recibido",
  QUOTED: "Cotizado",
  APPROVED: "Aprobado",
  IN_PRODUCTION: "En producción",
  READY: "Listo para retiro",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};

export default async function PublicOrderPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  // Un token inválido y uno expirado se ven igual (404 genérico): nunca se
  // confirma si un link "existió alguna vez".
  if (isRateLimited(`public-order:${ip}`, 30, 60_000)) notFound();

  const order = await prisma.order.findUnique({
    where: { publicTokenHash: hashToken(token) },
    include: {
      customer: true,
      lines: true,
      photos: { where: { publicVisible: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) notFound();
  if (order.publicTokenExpiresAt && order.publicTokenExpiresAt < new Date()) notFound();

  return (
    <main className="mx-auto flex min-h-svh max-w-2xl flex-col gap-6 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-semibold">Pedido {order.code}</h1>
        <p className="text-muted-foreground text-sm">{order.customer.name}</p>
      </div>

      <div className="rounded-lg border p-4">
        <p className="flex items-center gap-2 text-lg font-medium">
          <StatusDot tone={orderStatusTone[order.status] ?? "neutral"} />
          {STATUS_LABEL[order.status] ?? order.status}
        </p>
        {order.dueAt && (
          <p className="text-muted-foreground text-sm">
            Fecha comprometida: {order.dueAt.toLocaleDateString("es-CL")}
          </p>
        )}
      </div>

      {order.lines.length > 0 && (
        <div className="divide-y rounded-lg border">
          {order.lines.map((line) => (
            <div key={line.id} className="p-4">
              <p className="font-medium">{line.description}</p>
              <p className="text-muted-foreground text-sm">Cantidad: {line.quantity}</p>
            </div>
          ))}
        </div>
      )}

      {order.photos.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {order.photos.map((photo) => (
            <Image
              key={photo.id}
              src={`/api/photos/${photo.storageKey}`}
              alt={photo.caption ?? "Foto del pedido"}
              width={200}
              height={200}
              unoptimized
              className="aspect-square w-full rounded border object-cover"
            />
          ))}
        </div>
      )}
    </main>
  );
}
