/** Makes every app icon size from app/icon.svg. Run again after the design: npm run icons */
import { mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";

const svg = readFileSync("app/icon.svg", "utf8"), full = svg.replace(/ rx="[^"]*"/, ""); // phones round the corners themselves
mkdirSync("public/app-icons", { recursive: true });
const png = (source: string, size: number, file: string) => sharp(Buffer.from(source), { density: 1200 }).resize(size, size).png().toFile(file);
await Promise.all([png(svg, 192, "public/app-icons/192.png"), png(svg, 512, "public/app-icons/512.png"), png(full, 512, "public/app-icons/512-full.png"), png(full, 180, "app/apple-icon.png")]);
console.log("App icons made.");
