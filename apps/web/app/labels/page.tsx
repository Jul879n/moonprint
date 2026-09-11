import { spoolman } from "@/lib/spoolman";
import { LabelDesigner } from "./label-designer";

export const dynamic = "force-dynamic";

export default async function EtiquetasPage() {
  const spools = await spoolman.listSpools();
  const active = spools.filter((s) => !s.archived);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-6 print:p-0">
      <div className="print:hidden">
        <h1 className="text-2xl font-semibold">Etiquetas</h1>
        <p className="text-muted-foreground text-sm">
          Diseña e imprime etiquetas de bobinas con código QR.
        </p>
      </div>

      <LabelDesigner spools={active} />
    </div>
  );
}
