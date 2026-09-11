"use client"

import { Bar, BarChart, CartesianGrid, XAxis } from "recharts"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Borrador",
  QUOTED: "Cotizado",
  APPROVED: "Aprobado",
  IN_PRODUCTION: "En producción",
  READY: "Listo",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
}

const chartConfig = {
  count: {
    label: "Pedidos",
    color: "var(--primary)",
  },
} satisfies ChartConfig

export interface OrdersByStatusDatum {
  status: string
  count: number
}

export function OrdersByStatusChart({ data }: { data: OrdersByStatusDatum[] }) {
  const chartData = data.map((d) => ({ ...d, label: STATUS_LABEL[d.status] ?? d.status }))

  return (
    <Card className="@container/card">
      <CardHeader>
        <CardTitle>Pedidos por estado</CardTitle>
        <CardDescription>Cantidad de pedidos actualmente en cada estado</CardDescription>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        <ChartContainer config={chartConfig} className="aspect-auto h-[250px] w-full">
          <BarChart data={chartData}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
            <Bar dataKey="count" fill="var(--color-count)" radius={4} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
