"""Builds data/nutrition/usda.json (values per 100 g) from USDA FoodData Central SR Legacy (public domain).

Usage: python -I scripts/build_nutrition.py <FoodData_Central_sr_legacy_food_csv_2018-04.zip>
"""
import csv, io, json, pathlib, sys, zipfile

NUTRIENTS = {"1008": "calories", "1003": "protein", "1005": "carbohydrate", "1004": "fat", "1079": "fibre"}
here = pathlib.Path(__file__).resolve().parent.parent / "data" / "nutrition"
mapping = json.loads((here / "usda-map.json").read_text("utf8"))
wanted = {str(m["fdcId"]) for m in mapping.values()}
names, values = {}, {i: {} for i in wanted}

with zipfile.ZipFile(sys.argv[1]) as z:
    def rows(end):
        name = next(n for n in z.namelist() if n.endswith("/" + end))
        return csv.DictReader(io.TextIOWrapper(z.open(name), "utf8"))
    for r in rows("food.csv"):
        if r["fdc_id"] in wanted: names[r["fdc_id"]] = r["description"]
    for r in rows("food_nutrient.csv"):
        if r["fdc_id"] in wanted and r["nutrient_id"] in NUTRIENTS:
            values[r["fdc_id"]][NUTRIENTS[r["nutrient_id"]]] = float(r["amount"])

out = {}
for ingredient, m in sorted(mapping.items()):
    fid = str(m["fdcId"])
    if fid not in names: sys.exit(f"{ingredient}: food {fid} not found")
    # A value USDA does not give stays null. It is never turned into zero.
    out[ingredient] = {**m, "usdaName": names[fid], "per100g": {n: values[fid].get(n) for n in NUTRIENTS.values()}}
(here / "usda.json").write_text(json.dumps(out, indent=2) + "\n", "utf8")
print(len(out), "ingredients;", {k: [n for n, v in o["per100g"].items() if v is None] for k, o in out.items() if None in o["per100g"].values()})
