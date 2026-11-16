import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const roots = ["src", "public", "tests"];
const files = [];
function collect(path) {
  for (const entry of readdirSync(path)) {
    const full = join(path, entry);
    if (statSync(full).isDirectory()) collect(full);
    else if (/\.(?:m?js)$/.test(full)) files.push(full);
  }
}
for (const root of roots) collect(root);
files.push("scripts/check-syntax.mjs");
let failed = false;
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (result.status !== 0) failed = true;
}
if (failed) process.exitCode = 1;
else console.log(`Syntax OK: ${files.length} JavaScript files checked.`);
