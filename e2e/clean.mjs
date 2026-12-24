import { rmSync } from "node:fs";
/** Starts every run with an empty test database. Only ever touches the ones made for these tests. */
const dir = process.env.FICKLE_DATA_DIR ?? "";
if (!/^\.data\/e2e[a-z-]*$/.test(dir)) throw new Error(`Refusing to clear ${dir || "an unnamed folder"}`);
rmSync(new URL(`../${dir}`, import.meta.url), { recursive: true, force: true });
