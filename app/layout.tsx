import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { TIME_ZONE_COOKIE } from "@/server/app";
import { BROWSER_COLOUR } from "@/ui/browser-colour";
import { Messages } from "@/ui/messages";
import { OfflineBar, TimeZone } from "@/ui/navigation";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Fickle", template: "%s | Fickle" }, description: "Your personal cooking companion", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: BROWSER_COLOUR };

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="relative mx-auto min-h-dvh max-w-(--app-width) bg-surface">
          <TimeZone known={(await cookies()).get(TIME_ZONE_COOKIE)?.value} />
          <Messages><OfflineBar />{children}</Messages>
        </div>
      </body>
    </html>
  );
}
