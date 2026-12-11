// Compiles apps/api/src and the shared package to CommonJS in dist/ with SWC, keeping the legacy
// decorators and decorator metadata NestJS needs. Type checking is separate: `npm run typecheck`.
import { transformFile } from "@swc/core";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const shared = resolve(root, process.env.ACHARYA_SHARED_DIR ?? "../../src/shared");
const out = join(root, "dist");

const options = {
  jsc: {
    parser: { syntax: "typescript", decorators: true },
    transform: { legacyDecorator: true, decoratorMetadata: true, useDefineForClassFields: false },
    target: "es2023",
    keepClassNames: true,
  },
  module: { type: "commonjs", strictMode: true },
  sourceMaps: true,
};

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".ts") && !e.name.endsWith(".test.ts") && !e.name.endsWith(".d.ts") ? [join(dir, e.name)] : []));

rmSync(out, { recursive: true, force: true });
let count = 0;
for (const [srcDir, outDir] of [[join(root, "src"), join(out, "src")], [shared, join(out, "shared")]]) {
  for (const file of walk(srcDir)) {
    const target = join(outDir, relative(srcDir, file)).replace(/\.ts$/, ".js");
    const { code, map } = await transformFile(file, { ...options, filename: file, sourceFileName: relative(dirname(target), file) });
    // The workspace alias becomes a relative require into dist/shared.
    let rel = relative(dirname(target), join(out, "shared", "index.js")).replace(/\\/g, "/");
    if (!rel.startsWith(".")) rel = `./${rel}`;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, code.replace(/require\("@acharya\/shared"\)/g, `require("${rel}")`) + `\n//# sourceMappingURL=${target.split(/[\\/]/).pop()}.map\n`);
    if (map) writeFileSync(`${target}.map`, map);
    count += 1;
  }
}
writeFileSync(join(out, "package.json"), JSON.stringify({ type: "commonjs" }) + "\n");
console.log(`built ${count} files into ${relative(process.cwd(), out) || "dist"}`);
