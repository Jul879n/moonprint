import { prisma } from "@app3d/db";
import { CustomerDialog } from "./customer-dialog";
import { CustomerRow } from "./customer-row";

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  const customers = await prisma.customer.findMany({ orderBy: { name: "asc" } });

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Clientes</h1>
          <p className="text-muted-foreground text-sm">{customers.length} registrados</p>
        </div>
        <CustomerDialog mode="create" />
      </div>

      <div className="divide-y rounded-lg border">
        {customers.length === 0 && (
          <p className="text-muted-foreground p-6 text-sm">Aún no hay clientes.</p>
        )}
        {customers.map((customer) => (
          <CustomerRow key={customer.id} customer={customer} />
        ))}
      </div>
    </div>
  );
}
