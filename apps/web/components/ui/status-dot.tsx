import { cn } from "cn";
import type { StatusTone } from "@/lib/status-tone";

const TONE_CLASS: Record<StatusTone, string> = {
  success: "bg-green-500 dark:bg-green-400",
  warning: "bg-amber-500 dark:bg-amber-400",
  danger: "bg-red-500 dark:bg-red-400",
  neutral: "bg-muted-foreground/50",
};

/**
 * Punto de color tipo "semáforo". Siempre decorativo (aria-hidden): el
 * significado real lo lleva el texto/ícono que lo acompaña (badge, label),
 * nunca el color por sí solo (WCAG 1.4.1).
 */
export function StatusDot({ tone, className }: { tone: StatusTone; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20", TONE_CLASS[tone], className)}
    />
  );
}
