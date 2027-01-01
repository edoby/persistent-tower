import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { join, relative } from "node:path";

const dist = "dist";
const version = process.env.APP_VERSION || process.env.GITHUB_SHA?.slice(0, 12) || "0.1.0";

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else acc.push(p);
  }
  return acc;
}

const files = walk(dist)
  .map((p) => relative(dist, p).replaceAll("\\", "/"))
  .filter((f) => f !== "version.json" && f !== "web-bundle.zip");

const manifest = {
  version,
  builtAt: new Date().toISOString(),
  files: ["index.html", ...files.filter((f) => f !== "index.html")],
};

writeFileSync(join(dist, "version.json"), JSON.stringify(manifest, null, 2));

const hash = createHash("sha256");
for (const f of manifest.files) hash.update(readFileSync(join(dist, f)));
writeFileSync(join(dist, "bundle.sha256"), hash.digest("hex"));

mkdirSync("dist/daily", { recursive: true });
try {
  copyFileSync("public/daily/index.json", "dist/daily/index.json");
} catch {
  // generated later if missing
}

console.log(`Wrote version.json ${version} with ${manifest.files.length} files`);
