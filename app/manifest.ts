import type { MetadataRoute } from "next";

/** Lets people add Fickle to their home screen. Change the colours and pictures here and in public/app-icons after the design. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "Fickle", short_name: "Fickle", description: "Your personal cooking companion", start_url: "/", scope: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
    icons: [
      { src: "/app-icons/192.png", sizes: "192x192", type: "image/png" }, { src: "/app-icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icons/512-full.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
