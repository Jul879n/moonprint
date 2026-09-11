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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteItem } from "./actions";
import { ItemDialog, type ItemValues } from "./item-dialog";

export function ItemRow({ item }: { item: ItemValues }) {
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate font-medium">{item.name}</p>
          <Badge variant="secondary">{item.sku}</Badge>
        </div>
        <p className="text-muted-foreground truncate text-sm">
          {item.description || "Sin descripción"}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <ItemDialog
          mode="edit"
          item={item}
          trigger={
            <Button variant="ghost" size="icon" aria-label={`Editar ${item.name}`}>
              <PencilIcon />
            </Button>
          }
        />
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogTrigger
            render={
              <Button variant="ghost" size="icon" aria-label={`Eliminar ${item.name}`}>
                <Trash2Icon />
              </Button>
            }
          />
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar {item.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                Esta acción no se puede deshacer. Falla si el item tiene archivos G-code o líneas de
                pedido asociadas.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={pending}
                onClick={(e) => {
                  e.preventDefault();
                  startTransition(async () => {
                    const result = await deleteItem(item.id);
                    if (!result.ok) toast.error(result.error);
                    else setConfirmOpen(false);
                  });
                }}
              >
                {pending ? "Eliminando…" : "Eliminar"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
