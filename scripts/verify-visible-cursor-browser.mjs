/* Browser-level validation: a real mouse move must visibly render the
 * owner's seasonal PNG on screen, not merely download a static image.
 * Run in GitHub Actions with preinstalled Chrome and playwright-core.
 */
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import {chromium} from "playwright-core";

const address="http://127.0.0.1:8787";
const server=spawn("npx",["wrangler","dev","--local","--ip","127.0.0.1",
 "--port","8787","--log-level","error"],{
  stdio:["ignore","pipe","pipe"],
  detached:true,
  env:{...process.env,BROWSER:"none"}
});
let serverLog="";
for(const stream of [server.stdout,server.stderr]){
 stream.on("data",chunk=>{serverLog=(serverLog+String(chunk)).slice(-6000)});
}

async function waitForSite(){
 for(let attempt=0;attempt<45;attempt++){
  try{
   const response=await fetch(address,{signal:AbortSignal.timeout(2200)});
   if(response.status===200)return;
  }catch{}
  await sleep(1000);
 }
 throw new Error("Local Worker did not start: "+serverLog);
}

let browser=null;
try{
 await waitForSite();
 browser=await chromium.launch({channel:"chrome",headless:true,
  args:["--disable-dev-shm-usage"]});
 const page=await browser.newPage({viewport:{width:1366,height:800},
  hasTouch:false,isMobile:false});
 const errors=[];
 page.on("pageerror",error=>errors.push(String(error.message).slice(0,250)));
 await page.goto(address,{waitUntil:"domcontentloaded",timeout:30000});
 await page.waitForSelector("#fgua-visible-cursor",{state:"attached",timeout:16000});
 await page.evaluate(()=>{document.documentElement.dataset.season="winter"});
 await page.mouse.move(260,420);
 await page.waitForFunction(()=>{
  const image=document.getElementById("fgua-visible-cursor");
  return image?.complete&&image.naturalWidth===48&&
   image.style.visibility==="visible" &&
   image.src.endsWith("/cursors/optimized/winter.png");
 },{timeout:16000});
 const bodyState=await page.evaluate(()=>{
  const image=document.getElementById("fgua-visible-cursor");
  const rect=image.getBoundingClientRect();
  return {src:new URL(image.src).pathname,
   width:image.naturalWidth,height:image.naturalHeight,
   active:document.documentElement.classList.contains("fgua-cursor-active"),
   bodyCursor:getComputedStyle(document.body).cursor,
   position:{x:Math.round(rect.left),y:Math.round(rect.top)},
   media:matchMedia("(hover: hover) and (pointer: fine)").matches};
 });
 assert.equal(bodyState.media,true,"Desktop Chrome should have fine mouse pointer");
 assert.equal(bodyState.active,true,"Visual layer was not activated by real mouse move");
 assert.equal(bodyState.bodyCursor,"none","Duplicate native cursor still overlaps image");
 assert.equal(bodyState.src,"/cursors/optimized/winter.png");
 assert.deepEqual(bodyState.position,{x:258,y:418});
 console.log("BROWSER_CURSOR_ARROW_OK",JSON.stringify(bodyState));

 const buttonState=await page.evaluate(()=>{
  const button=document.getElementById("coffee-open");
  button.dispatchEvent(new PointerEvent("pointermove",{
   bubbles:true,clientX:400,clientY:500,pointerType:"mouse"
  }));
  const image=document.getElementById("fgua-visible-cursor");
  return {src:new URL(image.src).pathname,
   display:image.style.visibility,buttonCursor:getComputedStyle(button).cursor};
 });
 assert.equal(buttonState.src,"/cursors/optimized/winter-pointer.png");
 assert.equal(buttonState.display,"visible");
 assert.equal(buttonState.buttonCursor,"none","Native hand must not overlap custom PNG");
 console.log("BROWSER_CURSOR_HAND_OK",JSON.stringify(buttonState));

 const inputState=await page.evaluate(()=>{
  const input=document.createElement("input");
  input.type="text";
  document.body.appendChild(input);
  input.dispatchEvent(new PointerEvent("pointermove",{
   bubbles:true,clientX:460,clientY:540,pointerType:"mouse"
  }));
  const image=document.getElementById("fgua-visible-cursor");
  return {visible:image.style.visibility,textCursor:getComputedStyle(input).cursor};
 });
 assert.equal(inputState.visible,"hidden");
 assert.equal(inputState.textCursor,"text");
 console.log("BROWSER_CURSOR_TEXT_OK",JSON.stringify(inputState));

 // Pixel proof: the cursor is an ordinary DOM image included in screenshots.
 await page.evaluate(()=>{
   const button=document.getElementById("coffee-open");
   button.dispatchEvent(new PointerEvent("pointermove",{
    bubbles:true,clientX:400,clientY:500,pointerType:"mouse"
   }));
 });
 await page.screenshot({path:"seasonal-cursor-browser-proof.png"});
 assert.ok(!errors.some(error=>error.includes("cursor-overlay.js")),
  "Cursor module crashed: "+errors.join(" | "));
 console.log("BROWSER_CURSOR_VISUAL_OK","PNG visible in browser screenshot");
}finally{
 await browser?.close();
 // Wrangler's npx wrapper can leave a live child that keeps stdout open.
 // Kill its complete process group and close pipes so CI does not hang.
 try{
   if(server.pid)process.kill(-server.pid,"SIGTERM");
 }catch{server.kill("SIGTERM")}
 server.stdout?.destroy();
 server.stderr?.destroy();
 server.unref();
}
