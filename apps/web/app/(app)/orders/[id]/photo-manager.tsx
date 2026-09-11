"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Image from "next/image";
import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ChangeEvent } from "react";
import { toast } from "sonner";
import { deletePhoto } from "../actions";

export interface PhotoValues {
  id: string;
  storageKey: string;
  caption: string | null;
}

export function PhotoManager({ orderId, photos }: { orderId: string; photos: PhotoValues[] }) {
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.set("orderId", orderId);
      form.set("file", file);
      const res = await fetch("/api/photos", { method: "POST", body: form });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        throw new Error(body.error ?? `Error ${res.status}`);
      }
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al subir la foto");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Fotos</CardTitle>
        <CardDescription>Visibles en el link público del pedido.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="photo-file">Subir foto</Label>
          <Input
            id="photo-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            disabled={uploading}
          />
        </div>
        {photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {photos.map((photo) => (
              <div key={photo.id} className="group relative">
                <Image
                  src={`/api/photos/${photo.storageKey}`}
                  alt={photo.caption ?? "Foto del pedido"}
                  width={120}
                  height={120}
                  unoptimized
                  className="aspect-square w-full rounded border object-cover"
                />
                <Button
                  variant="destructive"
                  size="icon"
                  aria-label="Eliminar foto"
                  disabled={pending}
                  className="absolute top-1 right-1 size-6 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
                  onClick={() =>
                    startTransition(async () => {
                      const result = await deletePhoto(photo.id, orderId);
                      if (!result.ok) toast.error(result.error);
                    })
                  }
                >
                  <Trash2Icon className="size-3" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
