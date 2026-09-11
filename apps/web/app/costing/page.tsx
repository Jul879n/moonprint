import { getOrCreateDefaultProfile } from "@app3d/db";
import { CostingForm, type ProfileFormValues } from "./costing-form";

// El perfil de costeo se lee de la DB en cada request: nunca se debe
// congelar como página estática en el build (cambiaría con el tiempo).
export const dynamic = "force-dynamic";

export default async function CosteoPage() {
  const profile = await getOrCreateDefaultProfile();

  // Los campos Decimal de Prisma no cruzan el borde servidor→cliente tal cual:
  // se convierten a number explícitamente antes de pasarlos como props.
  const values: ProfileFormValues = {
    id: profile.id,
    electricityCLPkWh: profile.electricityCLPkWh,
    machineCostCLP: profile.machineCostCLP,
    machineLifetimeHours: profile.machineLifetimeHours,
    maintenanceCLPYear: profile.maintenanceCLPYear,
    annualUseHours: profile.annualUseHours,
    failureRatePct: profile.failureRatePct.toNumber(),
    laborCLPHour: profile.laborCLPHour,
    setupMinutes: profile.setupMinutes,
    consumablesCLPJob: profile.consumablesCLPJob,
    overheadPct: profile.overheadPct.toNumber(),
    marginPct: profile.marginPct.toNumber(),
    vatPct: profile.vatPct.toNumber(),
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold">Costeo</h1>
        <p className="text-muted-foreground text-sm">
          Parámetros del perfil y calculadora de precio sugerido en CLP.
        </p>
      </div>
      <CostingForm profile={values} />
    </div>
  );
}
