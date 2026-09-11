import { prisma } from "@app3d/db";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { meanRatio, variance, type Variance } from "./variance";
import { WeightAdjustDialog } from "./weight-adjust-dialog";

// Compara snapshots que cambian con cada trabajo terminado: nunca se congela
// como página estática en el build.
export const dynamic = "force-dynamic";

const clpFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const pctFormatter = new Intl.NumberFormat("es-CL", {
  style: "percent",
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

const gramsFormatter = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });

const dateFormatter = new Intl.DateTimeFormat("es-CL", {
  dateStyle: "short",
  timeStyle: "short",
});

function minutes(seconds: number): string {
  return `${Math.round(seconds / 60)} min`;
}

function Pct({ ratio }: { ratio: number | null }) {
  if (ratio === null) return <span className="text-muted-foreground">—</span>;
  const tone =
    Math.abs(ratio) < 0.05 ? "text-muted-foreground" : ratio > 0 ? "text-destructive" : "";
  return <span className={tone}>{pctFormatter.format(ratio)}</span>;
}

function SummaryCard({ title, ratio, hint }: { title: string; ratio: number | null; hint: string }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">
          {ratio === null ? "—" : pctFormatter.format(ratio)}
        </CardTitle>
        <p className="text-muted-foreground text-xs">{hint}</p>
      </CardHeader>
    </Card>
  );
}

export default async function AccuracyReportPage() {
  const jobs = await prisma.printJob.findMany({
    where: { estimateId: { not: null }, actualId: { not: null } },
    include: { estimate: true, actual: true, gcodeFile: true, printer: true },
    orderBy: { finishedAt: "desc" },
  });

  const rows = jobs.flatMap((job) => {
    // El `where` ya los excluye; el guard es solo para estrechar los tipos.
    if (!job.estimate || !job.actual) return [];
    // `actualGrams` del trabajo manda sobre el snapshot: recoge la corrección
    // por pesaje, que el snapshot histórico no refleja.
    const actualGrams = (job.actualGrams ?? job.actual.grams).toNumber();
    return [
      {
        id: job.id,
        printerName: job.printer.name,
        filename: job.gcodeFile.originalName,
        finishedAt: job.finishedAt,
        actualGrams,
        time: variance(job.estimate.seconds, job.actual.seconds),
        grams: variance(job.estimate.grams.toNumber(), actualGrams),
        cost: variance(job.estimate.costTotalCLP, job.actual.costTotalCLP),
      },
    ];
  });

  const summary: { title: string; ratio: number | null; hint: string }[] = [
    {
      title: "Varianza media de tiempo",
      ratio: meanRatio(rows.map((r) => r.time)),
      hint: "Real vs. estimado. Calibra el consumo eléctrico y el costo de máquina.",
    },
    {
      title: "Varianza media de gramos",
      ratio: meanRatio(rows.map((r) => r.grams)),
      hint: "Real vs. estimado, ya corregido por pesaje cuando existe.",
    },
    {
      title: "Varianza media de costo",
      ratio: meanRatio(rows.map((r) => r.cost)),
      hint: "Costo total real vs. cotizado. Calibra la tasa de falla.",
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold">Precisión del costeo</h1>
        <p className="text-muted-foreground text-sm">
          {rows.length === 0
            ? "Sin trabajos comparables todavía"
            : `${rows.length} trabajo(s) con estimado y real`}
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border p-6">
          <p className="font-medium">Aún no hay nada que comparar.</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Este informe necesita trabajos terminados que tengan tanto el costo estimado (congelado
            al cotizar) como el costo real (congelado al finalizar la impresión). Encola un trabajo
            desde un pedido y déjalo completarse para ver aquí su varianza.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {summary.map((card) => (
              <SummaryCard key={card.title} {...card} />
            ))}
          </div>

          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Trabajo</TableHead>
                  <TableHead>Terminado</TableHead>
                  <TableHead className="text-right">Tiempo</TableHead>
                  <TableHead className="text-right">Gramos</TableHead>
                  <TableHead className="text-right">Costo total</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <p className="font-medium">{row.filename}</p>
                      <p className="text-muted-foreground text-xs">{row.printerName}</p>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {row.finishedAt ? dateFormatter.format(row.finishedAt) : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Cell
                        estimate={minutes(row.time.estimate)}
                        actual={minutes(row.time.actual)}
                        ratio={row.time.ratio}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Cell
                        estimate={`${gramsFormatter.format(row.grams.estimate)} g`}
                        actual={`${gramsFormatter.format(row.grams.actual)} g`}
                        ratio={row.grams.ratio}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Cell
                        estimate={clpFormatter.format(row.cost.estimate)}
                        actual={clpFormatter.format(row.cost.actual)}
                        ratio={row.cost.ratio}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <WeightAdjustDialog
                        printJobId={row.id}
                        filename={row.filename}
                        currentGrams={row.actualGrams}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

function Cell({
  estimate,
  actual,
  ratio,
}: {
  estimate: string;
  actual: string;
  ratio: Variance["ratio"];
}) {
  return (
    <>
      <p className="font-medium">
        {actual} <Pct ratio={ratio} />
      </p>
      <p className="text-muted-foreground text-xs">est. {estimate}</p>
    </>
  );
}
