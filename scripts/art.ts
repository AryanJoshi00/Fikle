/** Draws the picture of every dish in src/art/dishes.ts into public/dishes. Run after changing one: npm run art */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { DISHES, drawAny, drawDabba, drawDish } from "../src/art/dishes.ts";

rmSync("public/dishes", { recursive: true, force: true });
mkdirSync("public/dishes", { recursive: true });
for (const id of Object.keys(DISHES)) writeFileSync(`public/dishes/${id}.svg`, drawDish(id));
writeFileSync("public/dishes/_any.svg", drawAny());
writeFileSync("public/dishes/_dabba.svg", drawDabba());
console.log(`${Object.keys(DISHES).length} dishes drawn.`);
