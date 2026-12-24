import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:", "font-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false, experimental: { agentUpgrade: false }, // keep Next.js from adding its own notes file to this folder
  turbopack: { root: import.meta.dirname },
  outputFileTracingRoot: import.meta.dirname,
  devIndicators: false,
  // Next would otherwise print form contents, including passwords, in the terminal (ACC-03).
  logging: { serverFunctions: false },
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  // Recipes and database files are read while the app runs, so they must be shipped with it.
  outputFileTracingIncludes: { "/*": ["./data/recipes/*.yaml", "./data/nutrition/usda.json", "./db/migrations/*.sql"] },
  // The drawings change only with a new version, so phones may keep them for a day.
  headers: async () => [{ source: "/dishes/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] }, {
    source: "/(.*)",
    headers: [
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      // Every page belongs to one person, so no search engine should list it.
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ],
  }],
};
export default config;
