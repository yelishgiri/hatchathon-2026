import Link from "next/link";
import { UploadIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Shown when an uploaded engagement didn't include the files a page needs.
export function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-4 lg:px-6">
      <div className="bg-card flex flex-col items-start gap-3 rounded-[10px] border border-dashed p-8">
        <h3 className="font-title text-navy text-lg">{title}</h3>
        <p className="text-muted-foreground max-w-prose text-sm leading-relaxed">{children}</p>
        <Link
          href="/engagement"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "bg-card")}
        >
          <UploadIcon data-icon="inline-start" />
          New engagement
        </Link>
      </div>
    </div>
  );
}
