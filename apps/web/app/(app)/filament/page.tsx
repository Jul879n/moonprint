import { spoolman } from "@/lib/spoolman";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VendorSection } from "./vendor-section";
import { FilamentSection } from "./filament-section";
import { SpoolSection } from "./spool-section";

export const dynamic = "force-dynamic";

export default async function FilamentoPage() {
  const [vendors, filaments, spools] = await Promise.all([
    spoolman.listVendors(),
    spoolman.listFilaments(),
    spoolman.listSpools(),
  ]);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold">Filamento</h1>
        <p className="text-muted-foreground text-sm">
          Gestionado desde aquí; almacenado en Spoolman.
        </p>
      </div>

      <Tabs defaultValue="bobinas">
        <TabsList>
          <TabsTrigger value="bobinas">Bobinas ({spools.length})</TabsTrigger>
          <TabsTrigger value="filamentos">Filamentos ({filaments.length})</TabsTrigger>
          <TabsTrigger value="proveedores">Proveedores ({vendors.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="bobinas">
          <SpoolSection spools={spools} filaments={filaments} />
        </TabsContent>
        <TabsContent value="filamentos">
          <FilamentSection filaments={filaments} vendors={vendors} />
        </TabsContent>
        <TabsContent value="proveedores">
          <VendorSection vendors={vendors} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
