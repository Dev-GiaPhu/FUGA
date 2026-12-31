import { writeFileSync } from "node:fs";
const run = Number(process.env.GITHUB_RUN_NUMBER || 1);
if (!Number.isSafeInteger(run) || run < 1) throw new Error("Invalid GitHub deploy run number");
const version = "18." + String(run).padStart(2,"0");
const accountVersion = "1.0." + String(run);
writeFileSync("src/version.js",
  '/** Generated for this Cloudflare deployment. */\nexport const APP_VERSION='+JSON.stringify(version)+';\n'
);
writeFileSync("src/platform-version.js",
  '// Version for the shared FG Accounts portal, independent from the asset website.\n' +
  '/** Generated for this Cloudflare deployment. */\nexport const PLATFORM_VERSION='+JSON.stringify(accountVersion)+';\n'
);
console.log("FG&UA version:",version);
console.log("FG Account version:",accountVersion);
