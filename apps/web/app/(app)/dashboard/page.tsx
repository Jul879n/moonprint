import { prisma } from "@app3d/db";
import { OrdersByStatusChart } from "@/components/orders-by-status-chart";
import { PrinterStatusCard } from "@/components/printer-status-card";
import { RecentOrdersTable } from "@/components/recent-orders-table";
import { SectionCards } from "@/components/section-cards";
import { meanRatio, variance } from "../reports/accuracy/variance";

// Los KPIs se leen de la DB en cada request: nunca se debe congelar como
// página estática en el build (cambiarían con el tiempo).
export const dynamic = "force-dynamic";

const CLOSED_ORDER_STATUSES = ["DELIVERED", "CANCELLED"] as const;
const QUEUE_JOB_STATUSES = ["QUEUED", "PRINTING", "PAUSED"] as const;

export default async function DashboardPage() {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    openOrders,
    queuedJobs,
    // Ingresos del mes: suma de totalGrossCLP de pedidos creados desde el
    // día 1 del mes en curso (fecha de creación, no de entrega).
    monthOrders,
    jobsWithVariance,
    ordersByStatusRaw,
    recentOrders,
  ] = await Promise.all([
    prisma.order.count({ where: { status: { notIn: [...CLOSED_ORDER_STATUSES] } } }),
    prisma.printJob.count({ where: { status: { in: [...QUEUE_JOB_STATUSES] } } }),
    prisma.order.findMany({
      where: { createdAt: { gte: startOfMonth } },
      select: { totalGrossCLP: true },
    }),
    prisma.printJob.findMany({
      where: { estimateId: { not: null }, actualId: { not: null } },
      include: { estimate: true, actual: true },
    }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.order.findMany({
      include: { customer: true },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);

  const monthRevenueCLP = monthOrders.reduce((sum, o) => sum + o.totalGrossCLP, 0);

  const costVariances = jobsWithVariance.flatMap((job) => {
    if (!job.estimate || !job.actual) return [];
    return [variance(job.estimate.costTotalCLP, job.actual.costTotalCLP)];
  });

  const ordersByStatus = ordersByStatusRaw.map((row) => ({
    status: row.status,
    count: row._count._all,
  }));

  return (
    <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
      <PrinterStatusCard />
      <SectionCards
        kpis={{
          openOrders,
          queuedJobs,
          monthRevenueCLP,
          meanCostVarianceRatio: meanRatio(costVariances),
        }}
      />
      <div className="px-4 lg:px-6">
        <OrdersByStatusChart data={ordersByStatus} />
      </div>
      <RecentOrdersTable
        orders={recentOrders.map((o) => ({
          id: o.id,
          code: o.code,
          customerName: o.customer.name,
          status: o.status,
          createdAt: o.createdAt,
          totalGrossCLP: o.totalGrossCLP,
        }))}
      />
    </div>
  );
}
