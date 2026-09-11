"use client"

import { usePathname } from "next/navigation"

import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/customers": "Clientes",
  "/items": "Items",
  "/filament": "Filamento",
  "/orders": "Pedidos",
  "/queue": "Cola",
  "/costing": "Costeo",
  "/labels": "Etiquetas",
  "/reports/accuracy": "Precisión",
}

function resolveTitle(pathname: string): string {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname]
  if (pathname.startsWith("/orders/")) return "Detalle del pedido"
  const [, segment] = pathname.split("/")
  return PAGE_TITLES[`/${segment}`] ?? "app-3d"
}

export function SiteHeader() {
  const pathname = usePathname()

  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-2 h-4 data-vertical:self-auto"
        />
        <h1 className="text-base font-medium">{resolveTitle(pathname)}</h1>
      </div>
    </header>
  )
}
