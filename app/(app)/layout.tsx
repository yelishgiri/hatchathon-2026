import { AppSidebar } from "@/components/app-sidebar";
import { AskBar } from "@/components/ask-bar";
import { ShortcutsSheet } from "@/components/shortcuts-sheet";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { engagement as e, fyLabel } from "@/lib/engagement";

export default function EngagementLayout({ children }: LayoutProps<"/">) {
  return (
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
  );
}
