/** Makes two plain pages in the review folder: recipes.html for reading, and allergen-check.html to print for the person who checks allergens. Not a design for the app. */
import { mkdirSync, writeFileSync } from "node:fs";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes, nutritionTable } from "../src/catalogue.ts";
import { estimateNutrition } from "../src/domain/nutrition.ts";
import { publishingProblems, type RecipeLine } from "../src/domain/recipe.ts";
import { ALLERGEN_LABEL, ALLERGENS, DIET_EXCLUSIONS, JAIN_SUGGESTED, TRAIT_LABEL } from "../src/domain/vocabulary.ts";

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
<p><b>${esc(r.region ? `${r.cuisine}, ${r.region}` : r.cuisine)}</b> · Serves ${r.servings}${r.yield ? ` (${esc(r.yield)})` : ""} · Prep ${mins(r.minutes.prep)} · Cook ${mins(r.minutes.cook)} · Total ${mins(r.minutes.prep + r.minutes.cook)}${r.minutes.waiting ? ` + ${mins(r.minutes.waiting)} waiting` : ""}${r.startAhead ? ` (${esc(r.startAhead)})` : ""} · ${r.difficulty} · ${r.spice} spice</p>
<p><b>Contains:</b> ${having("contains").join(", ") || "none of the 12 tracked allergens listed"}<br><b>Fits:</b> ${diets.join(", ")}<br><b>Equipment:</b> ${esc([...r.equipment.map((e) => e.needs.replace("_", " ")), ...r.utensils].join(", "))}</p>
${r.safetyNotes.map((s) => `<p class="warn"><b>Important:</b> ${esc(s)}</p>`).join("")}
<h3>Ingredients</h3><ul>${r.ingredients.map(line).join("")}</ul>
<h3>Method</h3>${list(r.method, "ol")}
<h3>Tips</h3>${list(r.tips)}<h3>Storage</h3><p>${esc(r.storage)}</p>
<h3>Variations</h3>${list(r.variations)}<h3>How to serve</h3><p>${esc(r.serveWith.join(", "))}</p>${r.goesWith.length ? `<p>Linked recipes: ${esc(r.goesWith.join(", "))}</p>` : ""}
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

// ---- For the second person (CNT-04). They compare what is recorded with real packets, then sign each recipe. ----
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const uses = new Map<string, string[]>();
for (const r of recipes) for (const id of new Set(r.ingredients.flatMap((l) => [l.ingredient, ...l.substitutes.map((s) => s.ingredient)]))) uses.set(id, [...(uses.get(id) ?? []), r.name]);
const facts = (id: string) => {
  const i = ingredients.get(id)!, with_ = (s: string) => ALLERGENS.filter((a) => i.allergens.get(a) === s).map((a) => ALLERGEN_LABEL[a]);
  return { i, contains: with_("contains"), may: with_("may_contain"), unknown: with_("unknown"), groups: [...i.allTraits].map((t) => TRAIT_LABEL[t]), often: [...i.possibleSources].filter((s) => s !== id).map(name) };
};
const cell = (xs: string[]) => (xs.length ? esc(xs.join(", ")) : "&ndash;");
/** Ready-made foods differ by brand, so these need a real packet in hand. */
const packet = [...uses.keys()].map(facts).filter((f) => f.may.length || f.unknown.length || f.often.length || f.i.allTraits.size > f.i.certainTraits.size || f.i.note).sort((a, b) => a.i.name.localeCompare(b.i.name));
const row = (f: ReturnType<typeof facts>, extra: string) => `<tr><th scope="row">${esc(f.i.name)}${f.i.note ? `<br><small>${esc(f.i.note)}</small>` : ""}</th><td>${cell(f.contains)}</td><td>${cell([...f.may, ...f.unknown.map((u) => `${u} (not known)`)])}</td><td>${cell(f.groups)}</td>${extra}</tr>`;
const HEAD = '<th>Ingredient</th><th>Contains</th><th>May contain</th><th>Food groups</th>';
const sheets = recipes.map((r) => {
  const ids = [...new Set(r.ingredients.map((l) => l.ingredient))], swaps = [...new Set(r.ingredients.flatMap((l) => l.substitutes.map((s) => s.ingredient)))].filter((id) => !ids.includes(id));
  const all = ids.map(facts), have = ALLERGENS.filter((a) => all.some((f) => f.i.allergens.get(a) !== "not_listed")).map((a) => ALLERGEN_LABEL[a]);
  const fits = (ts: readonly string[]) => !all.some((f) => [...f.i.allTraits].some((t) => ts.includes(t)));
  const diets = [...Object.entries(DIET_EXCLUSIONS).filter(([, t]) => fits(t)).map(([d]) => cap(d.replace("_", "-"))), ...(fits(JAIN_SUGGESTED) ? ["Suggested Jain list"] : [])];
  return `<section><h2>${esc(r.name)}</h2>${r.record.allergenReviewer ? `<p><b>Already checked</b> by ${esc(r.record.allergenReviewer)} on ${r.record.reviewedOn}.</p>` : ""}
<p><b>Fickle blocks this for someone allergic to:</b> ${cell(have)}<br><b>Fickle offers it to:</b> ${cell(diets)}</p>
<table><thead><tr>${HEAD}<th>Right?</th></tr></thead><tbody>${ids.map((id) => row(facts(id), '<td class="box">☐</td>')).join("")}${swaps.length ? `<tr><th colspan="5" class="sub">Substitutes offered</th></tr>${swaps.map((id) => row(facts(id), '<td class="box">☐</td>')).join("")}` : ""}</tbody></table>
<p>☐ Nothing in the steps, tips, variations or serving ideas adds a food that is not listed.<br>☐ The diets above are right.</p><p class="sign">Name ______________________ &nbsp; Date ______________</p><p><small>Then run: npm run recipe -- checked ${r.id} "Your name"</small></p></section>`;
}).join("\n");
writeFileSync("review/allergen-check.html", `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Fickle allergen check</title>
<style>body{font:15px/1.45 system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:1.5rem;color:#222;background:#fff}section{border-top:2px solid #ccc;margin-top:2rem}table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:.35rem .5rem;text-align:left;vertical-align:top}thead th,.sub{background:#eee}th[scope]{font-weight:600}.box{text-align:center;font-size:1.3em}.sign{margin-top:1.5rem}small{color:#555;font-weight:400}@media print{section{break-before:page;border:0;margin:0}body{padding:0;font-size:12px}tr{break-inside:avoid}}</style>
<h1>Allergen check</h1><p>For the second person. Someone could be hurt if a line here is wrong, so please check each one yourself and don't assume Fickle is right. Look for anything <b>missing</b> as well as anything wrong. The 12 allergens are: ${ALLERGENS.map((a) => esc(ALLERGEN_LABEL[a])).join(", ")}.</p>
<h2>1. Check these against real packets</h2><p>These differ by brand. Look at two or three packets sold near you. If any lists an allergen, onion, garlic, meat, fish, egg, milk or alcohol that is not shown here, tell the person who runs Fickle before signing any recipe that uses it.</p>
<table><thead><tr>${HEAD}<th>Often also has</th><th>Used in</th><th>Right?</th></tr></thead><tbody>${packet.map((f) => row(f, `<td>${cell(f.often)}</td><td><small>${esc(uses.get(f.i.id)!.join(", "))}</small></td><td class="box">☐</td>`)).join("")}</tbody></table>
<h2>2. Check each recipe</h2>${sheets}</html>`);
console.log(`review/recipes.html and review/allergen-check.html: ${recipes.length} recipes, ${packet.length} ready-made foods to check against packets.`);
