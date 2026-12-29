import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import NextTopLoader from "nextjs-toploader";
import { ReduxProvider } from "@/lib/redux/provider";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Design system calls for Neue Haas Grotesk, a licensed face - Inter at
// 400/550 is its own recommended open-source substitute. Loaded as a
// variable font so the 550 "interactive" weight (button labels, nav links)
// actually interpolates instead of snapping to the nearest static weight.
const interSans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

// Kept for technical/tabular contexts (SKUs, amounts) the data-table and
// till screens need - the design doc's "no mono face" rule is scoped to
// Shopify's own marketing surface, not a POS back office.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Salio — Every shilling, accounted for",
  description:
    "Salio is the point-of-sale system for Kenyan shops that tracks the whole money trail: customer credit, staff commission, and a till that balances every night.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${interSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <NextTopLoader color="var(--primary)" showSpinner={false} />
        <ReduxProvider>
          {children}
          <Toaster />
        </ReduxProvider>
      </body>
    </html>
  );
}
