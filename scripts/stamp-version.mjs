import { writeFileSync } from "node:fs";
const run = Number(process.env.GITHUB_RUN_NUMBER || 1);
if (!Number.isSafeInteger(run) || run < 1) throw new Error("Invalid GitHub deploy run number");
const version = "18." + String(run).padStart(2,"0");
writeFileSync("src/version.js",
  '/** Generated for this Cloudflare deployment. */\nexport const APP_VERSION='+JSON.stringify(version)+';\n'
);
console.log("FG&UA version:",version);
