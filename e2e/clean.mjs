import { rmSync } from "node:fs";
/** Starts every run with an empty test database. Only ever touches the one made for these tests. */
rmSync(new URL("../.data/e2e", import.meta.url), { recursive: true, force: true });
