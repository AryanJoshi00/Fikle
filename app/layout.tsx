import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { TIME_ZONE_COOKIE } from "@/server/app";
import { BROWSER_COLOUR } from "@/ui/browser-colour";
import { Messages } from "@/ui/messages";
import { OfflineBar, TimeZone, WatchBack } from "@/ui/navigation";
import { Dabba } from "@/ui/parts";
import { WatchTrouble } from "@/ui/trouble";
import "./globals.css";

/** The file holds only the letters, weights (400 to 700) and widths (100 to 125%) that Fickle uses. */
const anek = localFont({ src: "./fonts/anek-latin.woff2", weight: "400 700", variable: "--font-anek", adjustFontFallback: false /* "Anek stand-in" in globals.css */, declarations: [{ prop: "font-stretch", value: "100% 125%" }] });

export const metadata: Metadata = { title: { default: "Fickle", template: "%s | Fickle" }, description: "Your personal cooking companion", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: BROWSER_COLOUR };

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={anek.variable}>
      <body>
        {/* Wide screens keep the phone layout (QLT-02). This fills the space beside it. */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 hidden overflow-hidden lg:block">
          <Dabba className="absolute top-1/2 right-[calc(50%+var(--app-width)/2+3rem)] w-(--app-width) -translate-y-1/2" />
        </div>
        <div className="relative mx-auto min-h-dvh max-w-(--app-width) bg-surface">
          <WatchBack />
          <WatchTrouble />
          <TimeZone known={(await cookies()).get(TIME_ZONE_COOKIE)?.value} />
          <Messages><OfflineBar />{children}</Messages>
        </div>
      </body>
    </html>
  );
}
