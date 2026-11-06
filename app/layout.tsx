import type { Metadata } from "next";
import { Frank_Ruhl_Libre, Inter, Open_Sans } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";

// Titles: Frank Ruhl Libre. Bold text: Inter. Everything else: Open Sans.
const openSans = Open_Sans({ variable: "--font-open-sans", subsets: ["latin"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const frankRuhl = Frank_Ruhl_Libre({ variable: "--font-frank-ruhl", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "AuditBridge", template: "%s · AuditBridge" },
  description: "Audit evidence from legacy books, for small-town CPA engagements.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${openSans.variable} ${inter.variable} ${frankRuhl.variable} h-full antialiased`}
    >
      <body className="bg-paper text-ink min-h-full">
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
