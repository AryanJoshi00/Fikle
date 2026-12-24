import type { MetadataRoute } from "next";
import { BROWSER_COLOUR } from "@/ui/browser-colour";

/** Lets people add Fickle to their home screen. After the design, change src/ui/browser-colour.ts and app/icon.svg, then run: npm run icons */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "Fickle", short_name: "Fickle", description: "Your personal cooking companion", start_url: "/", scope: "/", display: "standalone", background_color: BROWSER_COLOUR, theme_color: BROWSER_COLOUR,
    icons: [
      { src: "/app-icons/192.png", sizes: "192x192", type: "image/png" }, { src: "/app-icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icons/512-full.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
