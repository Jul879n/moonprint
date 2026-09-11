import Link from "next/link"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { StatusDot } from "@/components/ui/status-dot"
import { orderStatusTone } from "@/lib/status-tone"

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Borrador",
  QUOTED: "Cotizado",
  APPROVED: "Aprobado",
  IN_PRODUCTION: "En producción",
  READY: "Listo",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
}

const clpFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
})

const dateFormatter = new Intl.DateTimeFormat("es-CL", { dateStyle: "short" })

export interface RecentOrderRow {
  id: string
  code: string
  customerName: string
  status: string
  createdAt: Date
  totalGrossCLP: number
}

export function RecentOrdersTable({ orders }: { orders: RecentOrderRow[] }) {
  return (
    <div className="mx-4 rounded-lg border lg:mx-6">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Pedido</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-muted-foreground text-center">
                Aún no hay pedidos.
              </TableCell>
            </TableRow>
          )}
          {orders.map((order) => (
            <TableRow key={order.id} className="cursor-pointer">
              <TableCell className="font-medium">
                <Link href={`/orders/${order.id}`} className="hover:underline">
                  {order.code}
                </Link>
              </TableCell>
              <TableCell>{order.customerName}</TableCell>
              <TableCell>
                <Badge variant="secondary">
                  <StatusDot tone={orderStatusTone[order.status] ?? "neutral"} />
                  {STATUS_LABEL[order.status] ?? order.status}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {dateFormatter.format(order.createdAt)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {clpFormatter.format(order.totalGrossCLP)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
