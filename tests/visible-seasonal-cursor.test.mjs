import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import worker from "../src/index.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

function harness({cursorSize=48,desktop=true,highContrast=false}={}){
 const listeners={window:{},document:{}};
 const classes=new Set();
 const root={
   dataset:{season:"winter"},
   classList:{add:value=>classes.add(value),remove:value=>classes.delete(value)},
 };
 const images=[];
 const document={
   documentElement:root,hidden:false,
   body:{appendChild:node=>images.push(node)},
   addEventListener:(event,fn)=>{listeners.document[event]=fn},
   createElement:()=>({style:{},setAttribute(){},draggable:false,decoding:"",src:""}),
   elementFromPoint:()=>({nodeType:1,closest:()=>null})
 };
 const window={
   matchMedia:query=>({
     matches:query.includes("forced-colors")?highContrast:desktop,
     addEventListener(){}
   }),
   addEventListener:(event,fn)=>{listeners.window[event]=fn}
 };
 class Image {
   constructor(){this.naturalWidth=cursorSize;this.naturalHeight=cursorSize}
   set src(value){this._src=value;queueMicrotask(()=>this.onload?.())}
   get src(){return this._src}
 }
 let changed=null;
 class MutationObserver{
   constructor(fn){changed=fn}
   observe(){}
 }
 const moduleSource=read("public/js/cursor-overlay.js")
   .replaceAll("export function ","function ");
 const funcs=runInNewContext(moduleSource+"\n({cursorImagePath,startVisibleSeasonalCursor})",{
   window,document,Image,MutationObserver,Set,Promise
 });
 return {document,window,root,images,classes,listeners,funcs,seasonChanged:()=>changed?.()};
}
function mockTarget(kind){
 return {
   nodeType:1,
   closest:selector=>{
     if(selector.startsWith("textarea"))return kind==="text"?{}:null;
     if(selector.startsWith("button:disabled"))return kind==="disabled"?{}:null;
     if(selector.startsWith("[data-native-cursor]"))return null;
     return kind==="button"?{}:null;
   }
 };
}
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));

test("visible overlay follows the real mouse and swaps arrow to user's hand image",async()=>{
 const ctx=harness();
 ctx.funcs.startVisibleSeasonalCursor();
 assert.equal(ctx.images.length,1);
 await flush();
 const overlay=ctx.images[0];
 assert.equal(overlay.style.visibility,"hidden");
 assert.equal(overlay.getAttribute?.("aria-hidden"),undefined);
 ctx.listeners.window.pointermove({
   clientX:150,clientY:200,pointerType:"mouse",target:mockTarget("normal")
 });
 assert.equal(overlay.style.visibility,"visible");
 assert.equal(overlay.src,"/cursors/optimized/winter.png");
 assert.equal(overlay.style.transform,"translate3d(148px,198px,0)");
 assert.ok(ctx.classes.has("fgua-cursor-active"));
 ctx.listeners.window.pointermove({
   clientX:150,clientY:200,pointerType:"mouse",target:mockTarget("button")
 });
 assert.equal(overlay.src,"/cursors/optimized/winter-pointer.png");
 assert.equal(overlay.style.transform,"translate3d(140px,198px,0)");
 ctx.listeners.window.pointermove({
   clientX:150,clientY:200,pointerType:"mouse",target:mockTarget("text")
 });
 assert.equal(overlay.style.visibility,"hidden","Native text cursor must stay visible");
 ctx.listeners.window.blur();
 assert.ok(!ctx.classes.has("fgua-cursor-active"),
   "Native OS cursor must be restored whenever the browser loses focus");
});

test("overlay switches uploaded image when Vietnam calendar season updates",async()=>{
 const ctx=harness();
 ctx.funcs.startVisibleSeasonalCursor();
 await flush();
 ctx.listeners.window.pointermove({
   clientX:200,clientY:100,pointerType:"mouse",target:mockTarget("normal")
 });
 ctx.root.dataset.season="spring";
 ctx.seasonChanged();
 await flush();
 assert.equal(ctx.images[0].src,"/cursors/optimized/spring.png");
 assert.equal(ctx.images[0].style.visibility,"visible");
 assert.equal(ctx.funcs.cursorImagePath("summer",true),
   "/cursors/optimized/summer-pointer.png");
});

test("unsupported large or missing cursor artwork never hides the OS pointer",async()=>{
 const ctx=harness({cursorSize:1254});
 ctx.funcs.startVisibleSeasonalCursor();
 await flush();
 ctx.listeners.window.pointermove({
   clientX:100,clientY:100,pointerType:"mouse",target:mockTarget("normal")
 });
 assert.ok(!ctx.classes.has("fgua-cursor-active"));
 assert.equal(ctx.images[0].style.visibility,"hidden");
 const touch=harness({desktop:false});
 touch.funcs.startVisibleSeasonalCursor();
 assert.equal(touch.images.length,0);
 const highContrast=harness({highContrast:true});
 highContrast.funcs.startVisibleSeasonalCursor();
 assert.equal(highContrast.images.length,0);
});

test("visual cursor layer is mouse-only and cannot intercept clicks or change site colors",()=>{
 const css=read("public/css/seasons.css");
 const app=read("public/app.js");
 assert.ok(app.includes('import { startVisibleSeasonalCursor } from "./js/cursor-overlay.js";'));
 assert.ok(app.includes("startVisibleSeasonalCursor()"));
 assert.ok(css.includes("pointer-events:none!important"));
 assert.ok(css.includes("z-index:2147483647"));
 assert.ok(css.includes("html[data-season].fgua-cursor-active body *"));
 assert.ok(css.includes("cursor:none!important"));
 assert.ok(css.includes("cursor:text!important"));
 assert.ok(css.includes("@media (forced-colors:active)"));
 const tail=css.slice(css.indexOf(".fgua-visible-cursor{"));
 for(const unsafe of ["--orange:","background-color:","background:","--fg-glow:"])
   assert.ok(!tail.includes(unsafe));
});

test("browser can fetch the overlay module without requiring a private API",async()=>{
 let visited="";
 const response=await worker.fetch(
   new Request("https://freegames.fgassets.id.vn/js/cursor-overlay.js"),
   {ASSETS:{fetch:async request=>{
     visited=new URL(request.url).pathname;
     return new Response(read("public/js/cursor-overlay.js"),{
       status:200,headers:{"Content-Type":"application/javascript"}
     });
   }}},{});
 assert.equal(response.status,200);
 assert.equal(visited,"/js/cursor-overlay.js");
 assert.match(await response.text(),/startVisibleSeasonalCursor/);
});
