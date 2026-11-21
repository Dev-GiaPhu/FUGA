import {copyFileSync,existsSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";

const vendorDir=resolve("public/vendor");
mkdirSync(vendorDir,{recursive:true});
const needed=[
 ["node_modules/html2canvas/dist/html2canvas.min.js","html2canvas.min.js"],
 ["node_modules/jspdf/dist/jspdf.umd.min.js","jspdf.umd.min.js"]
];
for(const [source,name] of needed){
 const from=resolve(source),dest=resolve(vendorDir,name);
 if(!existsSync(from))throw Error("Missing "+source+". Run npm install first.");
 copyFileSync(from,dest);
 console.log("Prepared public/vendor/"+name);
}
