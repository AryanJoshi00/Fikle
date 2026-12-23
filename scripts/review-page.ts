/** Makes review/recipes.html: a plain page for reading drafts. Not a design for the app. */
import { mkdirSync, writeFileSync } from "node:fs";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes, nutritionTable } from "../src/catalogue.ts";
import { estimateNutrition } from "../src/domain/nutrition.ts";
import { publishingProblems, type RecipeLine } from "../src/domain/recipe.ts";
import { ALLERGEN_LABEL, ALLERGENS, DIET_EXCLUSIONS, JAIN_SUGGESTED } from "../src/domain/vocabulary.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const list = (xs: string[], tag = "ul") => (xs.length ? `<${tag}>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</${tag}>` : "");
const name = (id: string) => ingredients.get(id)!.name;
const FRACTION: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };
const number = (n: number) => { const w = Math.floor(n); const f = FRACTION[String(n - w)]; return f ? `${w || ""}${f}` : String(n); };
const amount = (l: { quantity: number | null; unit: string }) =>
  l.quantity === null ? "to taste" : `${number(l.quantity)}${l.unit === "piece" ? "" : ` ${l.unit}${l.quantity > 1 && ["cup", "clove", "sprig"].includes(l.unit) ? "s" : ""}`}`;
const line = (l: RecipeLine) => `<li><b>${amount(l)}</b> ${esc(name(l.ingredient))}${l.preparation ? `, ${esc(l.preparation)}` : ""}${l.role === "essential" ? "" : ` <i>(${l.role})</i>`}${
  l.substitutes.map((s) => `<br><small>Or ${amount(s)} ${esc(name(s.ingredient))}: ${esc(s.effect)}</small>`).join("")}</li>`;
const mins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);

const recipes = loadAllRecipes();
const body = recipes.map((r) => {
  const parts = r.ingredients.map((l) => ingredients.get(l.ingredient)!);
  const having = (s: string) => ALLERGENS.filter((a) => parts.some((p) => p.allergens.get(a) === s)).map((a) => ALLERGEN_LABEL[a]);
  const fits = (ts: readonly string[]) => !parts.some((p) => [...p.allTraits].some((t) => ts.includes(t)));
  const diets = [...Object.entries(DIET_EXCLUSIONS).filter(([, t]) => fits(t)).map(([d]) => d.replace("_", "-")), ...(fits(JAIN_SUGGESTED) ? ["suggested Jain list"] : [])];
  const n = estimateNutrition(r, nutritionTable());
  return `<article id="${r.id}"><h2>${esc(r.name)}</h2><p>${esc(r.description)}</p>
<p><b>${esc(r.region ? `${r.cuisine}, ${r.region}` : r.cuisine)}</b> · Serves ${r.servings}${r.yield ? ` (${esc(r.yield)})` : ""} · Prep ${mins(r.minutes.prep)} · Cook ${mins(r.minutes.cook)} · Total ${mins(r.minutes.prep + r.minutes.cook)}${r.minutes.waiting ? ` + ${mins(r.minutes.waiting)} waiting` : ""} · ${r.difficulty} · ${r.spice} spice</p>
<p><b>Contains:</b> ${having("contains").join(", ") || "none of the 12 tracked allergens listed"}<br><b>Fits:</b> ${diets.join(", ")}<br><b>Equipment:</b> ${esc([...r.equipment.map((e) => e.needs.replace("_", " ")), ...r.utensils].join(", "))}</p>
${r.safetyNotes.map((s) => `<p class="warn"><b>Important:</b> ${esc(s)}</p>`).join("")}
<h3>Ingredients</h3><ul>${r.ingredients.map(line).join("")}</ul>
<h3>Method</h3>${list(r.method, "ol")}
<h3>Tips</h3>${list(r.tips)}<h3>Storage</h3><p>${esc(r.storage)}</p>
<h3>Variations</h3>${list(r.variations)}<h3>Serve with</h3><p>${esc(r.serveWith.join(", "))}</p>
<h3>Estimated nutrition per serving</h3><p>${n.perServing.calories} kcal · protein ${n.perServing.protein} g · carbohydrate ${n.perServing.carbohydrate} g · fat ${n.perServing.fat} g · fibre ${n.perServing.fibre} g</p>
<p><small>${esc([`Counts essential ingredients only.`, ...n.approximations.map((a) => `${a}.`), n.notCounted.length ? `No data for: ${n.notCounted.map(name).join(", ")}.` : "", n.reliable ? "" : "Treat as incomplete."].filter(Boolean).join(" "))}</small></p>
<details><summary>Research and what is left to do</summary><h4>Choices made</h4>${list(r.record.decisions)}
<h4>Sources</h4><ul>${r.record.sources.map((s) => `<li><a href="${esc(s.url)}">${esc(new URL(s.url).hostname)}</a>: ${esc(s.usedFor)}</li>`).join("")}</ul>
<h4>Before testers can see it</h4>${list(publishingProblems(r, ingredients))}</details></article>`;
}).join("\n");

mkdirSync("review", { recursive: true });
writeFileSync("review/recipes.html", `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Fickle draft recipes</title>
<style>body{font:17px/1.55 system-ui,sans-serif;max-width:46rem;margin:0 auto;padding:1.5rem;color:#222;background:#fff}article{border-top:2px solid #ccc;margin-top:2.5rem;padding-top:.5rem}li{margin:.35rem 0}.warn{background:#fff3cd;padding:.75rem;border-left:4px solid #b7791f}small{color:#555}a{color:#0b57a4}</style>
<h1>Fickle draft recipes</h1><p>For checking content and writing style. This is not the app's design. No recipe here has been cooked or had its allergens checked by a second person.</p>
<nav>${recipes.map((r) => `<a href="#${r.id}">${esc(r.name)}</a>`).join(" · ")}</nav>${body}</html>`);
