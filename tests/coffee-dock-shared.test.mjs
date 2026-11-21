import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HTML_TEMPLATE} from "../src/website/template.js";
import {closestEdge,dockLocation,storedDock,DOCK_KEY} from "../public/js/coffee-dock.js";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("coffee dock drags and snaps to all four viewport edges",()=>{
 assert.equal(closestEdge(15,260,900,600,48,14),"left");
 assert.equal(closestEdge(840,250,900,600,48,14),"right");
 assert.equal(closestEdge(440,17,900,600,48,14),"top");
 assert.equal(closestEdge(440,532,900,600,48,14),"bottom");
 for(const edge of ["left","right","top","bottom"]){
  const loc=dockLocation(edge,.37,900,600,48,14);
  const saved=storedDock(edge,loc.x,loc.y,900,600,48,14);
  assert.equal(saved.edge,edge);
  const restored=dockLocation(saved.edge,saved.ratio,900,600,48,14);
  assert.ok(Math.abs(restored.x-loc.x)<2);
  assert.ok(Math.abs(restored.y-loc.y)<2);
 }
 assert.equal(DOCK_KEY,"fg-coffee-dock-v3");
 const js=read("public/js/coffee-dock.js");
 assert.match(js,/pointerdown/);
 assert.match(js,/pointermove/);
 assert.match(js,/pointerup/);
 assert.match(js,/setPointerCapture/);
 assert.match(js,/stopImmediatePropagation/);
 assert.match(js,/localStorage.setItem/);
 assert.match(js,/ArrowLeft/);
});

test("Free Games uses common Vietnamese typography and square logo",()=>{
 const html=HTML_TEMPLATE;
 const css=read("public/css/fg-design-system.css");
 const entry=read("public/app.css");
 assert.match(html,/data-site="freegames"/);
 assert.match(html,/src="\/js\/coffee-dock\.js\?v=__FG_VERSION__"/);
 assert.match(entry,/@import url\("\/css\/fg-design-system\.css"\)/);
 assert.match(css,/Be\+Vietnam\+Pro/);
 assert.match(css,/--fg-radius-card:12px/);
 assert.match(css,/--fg-radius-logo:0px/);
 assert.match(css,/font-style:italic/);
 assert.match(css,/html\[data-site="freegames"\]/);
 const dockCss=read("public/css/coffee-widget.css");
 assert.match(dockCss,/--coffee-dock-left/);
 assert.match(dockCss,/data-coffee-align="right"/);
 assert.match(dockCss,/data-coffee-dragging="true"/);
});
