import { readFileSync, writeFileSync } from "node:fs";
const templateURL = new URL("./worker_v16_2_original.template.js", import.meta.url);
let source = readFileSync(templateURL, "utf8");
for (let i = 1; i <= 3; i++) {
  const asset = readFileSync(new URL("../public/banner/" + i + ".png", import.meta.url));
  const marker = '"__BANNER_' + i + '_B64__"';
  if (!source.includes(marker)) throw new Error("Missing original banner marker " + i);
  source = source.replace(marker, '"' + asset.toString("base64") + '"');
}
const outputURL = new URL("./worker_v16_2_original.js", import.meta.url);
writeFileSync(outputURL, source, "utf8");
console.log("Restored original V16.2 Worker: backup/worker_v16_2_original.js");
