// After tsc emits contract/dist, copy the compiled Compact artifacts from
// contract/src/managed to contract/dist/managed so that consumers resolving
// package imports (dist/index.js → "./managed/...") find the files.
import { cpSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "../contract/src/managed");
const dst = resolve(here, "../contract/dist/managed");

if (!existsSync(src)) {
  console.error(
    `copy-managed: ${src} does not exist. Run 'npm run compile -w contract' first.`,
  );
  process.exit(1);
}

cpSync(src, dst, { recursive: true });
console.log(`copy-managed: copied ${src} -> ${dst}`);
