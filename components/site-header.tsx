import Link from "next/link";
import { FileSpreadsheetIcon, SearchIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

export function SiteHeader({ title }: { title: string }) {
  return (
    <header className="bg-paper flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-2 h-4 data-vertical:self-auto" />
        <h1 className="text-base font-medium">{title}</h1>
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="bg-card text-muted-foreground hidden w-56 justify-start md:flex"
            data-ask-trigger
          >
            <SearchIcon data-icon="inline-start" />
            Ask the ledger
            <Kbd className="ml-auto">/</Kbd>
          </Button>
          <Link
            href="/workpaper"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "bg-card")}
          >
            <FileSpreadsheetIcon data-icon="inline-start" />
            Workpaper
          </Link>
        </div>
      </div>
    </header>
  );
}
