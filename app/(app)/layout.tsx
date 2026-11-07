import { AppSidebar } from "@/components/app-sidebar";
import { AskBar } from "@/components/ask-bar";
import { EngagementProvider } from "@/components/engagement-provider";
import { ShortcutsSheet } from "@/components/shortcuts-sheet";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getEngagement, fyLabel } from "@/lib/engagement";

export default async function EngagementLayout({ children }: LayoutProps<"/">) {
  const e = await getEngagement();
  return (
    <EngagementProvider id={e.id}>
      <SidebarProvider
        style={
          {
            "--sidebar-width": "calc(var(--spacing) * 64)",
            "--header-height": "calc(var(--spacing) * 12)",
          } as React.CSSProperties
        }
      >
        <AppSidebar
          client={e.client}
          fyYear={fyLabel(e.fy_end).year}
          refs={e.findings.map((f) => f.ref)}
        />
        <SidebarInset className="bg-paper">
          {children}
          <AskBar />
        </SidebarInset>
        <ShortcutsSheet />
      </SidebarProvider>
    </EngagementProvider>
  );
}
