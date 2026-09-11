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
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteCustomer } from "./actions";
import { CustomerDialog, type CustomerValues } from "./customer-dialog";

export function CustomerRow({ customer }: { customer: CustomerValues }) {
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <p className="truncate font-medium">{customer.name}</p>
        <p className="text-muted-foreground truncate text-sm">
          {[customer.email, customer.phone, customer.rut].filter(Boolean).join(" · ") || "Sin datos de contacto"}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <CustomerDialog
          mode="edit"
          customer={customer}
          trigger={
            <Button variant="ghost" size="icon" aria-label={`Editar a ${customer.name}`}>
              <PencilIcon />
            </Button>
          }
        />
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogTrigger
            render={
              <Button variant="ghost" size="icon" aria-label={`Eliminar a ${customer.name}`}>
                <Trash2Icon />
              </Button>
            }
          />
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar a {customer.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                Esta acción no se puede deshacer. Falla si el cliente tiene pedidos asociados.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={pending}
                onClick={(e) => {
                  e.preventDefault();
                  startTransition(async () => {
                    const result = await deleteCustomer(customer.id);
                    if (!result.ok) {
                      toast.error(result.error);
                    } else {
                      setConfirmOpen(false);
                    }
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
