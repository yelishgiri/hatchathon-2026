"use client";

import {
  BookOpenTextIcon,
  ChevronsUpDownIcon,
  FileSpreadsheetIcon,
  FlagIcon,
  HelpCircleIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  ScaleIcon,
  SettingsIcon,
  UploadIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/components/logo";
import { useDispositions } from "@/lib/dispositions";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

type Item = { title: string; url: string; icon: React.ReactNode; badge?: number };

export function AppSidebar({
  client,
  fyYear,
  refs,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  client: string;
  fyYear: number;
  refs: string[];
}) {
  const active = usePathname();
  const { statusOf } = useDispositions();
  const openExceptions = refs.filter((r) => statusOf(r) === "Open").length;
  const work: Item[] = [
    { title: "Overview", url: "/", icon: <LayoutDashboardIcon /> },
    { title: "Exceptions", url: "/exceptions", icon: <FlagIcon />, badge: openExceptions },
    { title: "Bank Reconciliations", url: "/bank", icon: <LandmarkIcon /> },
    { title: "Budget vs. Actual", url: "/budget", icon: <ScaleIcon /> },
  ];
  const records: Item[] = [
    { title: "General Ledger", url: "/ledger", icon: <BookOpenTextIcon /> },
    { title: "Workpaper", url: "/workpaper", icon: <FileSpreadsheetIcon /> },
    { title: "New Engagement", url: "/engagement", icon: <UploadIcon /> },
  ];

  const group = (label: string, items: Item[]) => (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                tooltip={item.title}
                isActive={active === item.url}
                render={<a href={item.url} />}
              >
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
              {item.badge !== undefined && item.badge > 0 && (
                <SidebarMenuBadge className="text-risk font-semibold">
                  {item.badge}
                </SidebarMenuBadge>
              )}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="gap-2.5" render={<a href="/engagement" />}>
              <LogoMark size={32} />
              <span className="grid min-w-0 flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold">
                  {client.replace("Town of ", "")}
                </span>
                <span className="text-muted-foreground truncate text-xs">FY {fyYear} audit</span>
              </span>
              <ChevronsUpDownIcon className="text-muted-foreground ml-auto size-4" />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {group("Review", work)}
        {group("Records", records)}

        <SidebarGroup className="mt-auto">
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton render={<a href="/workpaper#settings" />}>
                  <SettingsIcon />
                  <span>Engagement Settings</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => window.dispatchEvent(new Event("auditbridge:shortcuts"))}
                >
                  <HelpCircleIcon />
                  <span>Keyboard Shortcuts</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg">
              <span className="bg-muted text-graphite grid size-8 place-items-center rounded-lg text-xs font-semibold">
                DW
              </span>
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-medium">Dana Whitfield</span>
                <span className="text-muted-foreground truncate text-xs">Preparer</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
