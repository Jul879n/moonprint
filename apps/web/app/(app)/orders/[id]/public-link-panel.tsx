"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckIcon, CopyIcon, Link2OffIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { generatePublicLink, revokePublicLink } from "../actions";

export function PublicLinkPanel({ orderId, hasLink }: { orderId: string; hasLink: boolean }) {
  const [pending, startTransition] = useTransition();
  const [newUrl, setNewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Link público</CardTitle>
        <CardDescription>Estado y fotos del pedido, sin necesidad de cuenta.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {newUrl ? (
          <div className="flex items-center gap-2">
            <code className="bg-muted flex-1 truncate rounded px-2 py-1 text-xs">{newUrl}</code>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Copiar link"
              onClick={() => {
                navigator.clipboard.writeText(newUrl);
                setCopied(true);
                toast.success("Link copiado");
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            {hasLink ? "Hay un link activo (no se puede volver a mostrar)." : "Sin link activo."}
          </p>
        )}
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await generatePublicLink(orderId);
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                setNewUrl(`${window.location.origin}/p/${result.token}`);
              })
            }
          >
            {hasLink ? "Regenerar" : "Generar"}
          </Button>
          {hasLink && (
            <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
              <AlertDialogTrigger
                render={
                  <Button type="button" variant="outline" size="sm">
                    <Link2OffIcon /> Revocar
                  </Button>
                }
              />
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Revocar el link público?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Esta acción no se puede deshacer. El link actual dejará de funcionar de
                    inmediato.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={pending}
                    onClick={(e) => {
                      e.preventDefault();
                      startTransition(async () => {
                        const result = await revokePublicLink(orderId);
                        if (!result.ok) {
                          toast.error(result.error);
                        } else {
                          setNewUrl(null);
                          setConfirmOpen(false);
                        }
                      });
                    }}
                  >
                    {pending ? "Revocando…" : "Revocar"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
