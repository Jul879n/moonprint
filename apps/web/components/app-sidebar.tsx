"use client"

import * as React from "react"

import { NavMain } from "@/components/nav-main"
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import {
  LayoutDashboardIcon,
  UsersIcon,
  PackageIcon,
  SpoolIcon,
  ClipboardListIcon,
  ListOrderedIcon,
  CalculatorIcon,
  TagIcon,
  TargetIcon,
  PrinterIcon,
} from "lucide-react"

const data = {
  navMain: [
    {
      title: "Dashboard",
      url: "/dashboard",
      icon: <LayoutDashboardIcon />,
    },
    {
      title: "Clientes",
      url: "/customers",
      icon: <UsersIcon />,
    },
    {
      title: "Items",
      url: "/items",
      icon: <PackageIcon />,
    },
    {
      title: "Filamento",
      url: "/filament",
      icon: <SpoolIcon />,
    },
    {
      title: "Pedidos",
      url: "/orders",
      icon: <ClipboardListIcon />,
    },
    {
      title: "Cola",
      url: "/queue",
      icon: <ListOrderedIcon />,
    },
    {
      title: "Costeo",
      url: "/costing",
      icon: <CalculatorIcon />,
    },
    {
      title: "Etiquetas",
      url: "/labels",
      icon: <TagIcon />,
    },
    {
      title: "Precisión",
      url: "/reports/accuracy",
      icon: <TargetIcon />,
    },
  ],
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem className="flex items-center gap-2 px-2 py-1.5">
            <PrinterIcon className="size-5" aria-hidden />
            <span className="text-base font-semibold">app-3d</span>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={data.navMain} />
      </SidebarContent>
    </Sidebar>
  )
}
