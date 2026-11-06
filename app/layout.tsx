import type { Metadata } from "next";
import { Inter, Merriweather, Open_Sans } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";

// Titles: Merriweather. Bold text: Inter. Everything else: Open Sans.
const openSans = Open_Sans({ variable: "--font-open-sans", subsets: ["latin"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const merriweather = Merriweather({
  variable: "--font-merriweather",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: { default: "AuditBridge", template: "%s · AuditBridge" },
  description: "Audit evidence from legacy books, for small-town CPA engagements.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${openSans.variable} ${inter.variable} ${merriweather.variable} h-full antialiased`}
    >
      <body className="bg-paper text-ink min-h-full">
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
