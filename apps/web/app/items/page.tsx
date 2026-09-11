import { prisma } from "@app3d/db";
import { ItemDialog } from "./item-dialog";
import { ItemRow } from "./item-row";

export const dynamic = "force-dynamic";

export default async function ItemsPage() {
  const items = await prisma.item.findMany({ orderBy: { name: "asc" } });

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Items</h1>
          <p className="text-muted-foreground text-sm">{items.length} en el catálogo</p>
        </div>
        <ItemDialog mode="create" />
      </div>

      <div className="divide-y rounded-lg border">
        {items.length === 0 && <p className="text-muted-foreground p-6 text-sm">Aún no hay items.</p>}
        {items.map((item) => (
          <ItemRow key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}
