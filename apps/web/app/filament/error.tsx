"use client";

export default function FilamentoError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6" role="alert">
      <h1 className="text-2xl font-semibold">Filamento</h1>
      <p className="text-destructive mt-2 text-sm">
        No se pudo conectar con Spoolman: {error.message}
      </p>
      <button type="button" onClick={() => reset()} className="text-primary mt-4 text-sm underline">
        Reintentar
      </button>
    </div>
  );
}
