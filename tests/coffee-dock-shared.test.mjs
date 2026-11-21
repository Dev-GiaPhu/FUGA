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
 assert.equal(DOCK_KEY,"fg-coffee-dock-v4");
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


test("drag anchor stays fixed when compact button is hovered and expanded",async()=>{
 const {dragPosition}=await import("../public/js/coffee-dock.js");
 // The pointer can start on the expanded label (x=750), while the compact
 // square is anchored at x=838. Movement +24px must move the square by +24,
 // not jump to the pointer or the widened button's left edge.
 const base=dragPosition(838,200,750,215,774,224,1000,650,48,14);
 assert.equal(base.x,862);
 assert.equal(base.y,209);
 const noMove=dragPosition(838,200,750,215,750,215,1000,650,48,14);
 assert.equal(noMove.x,838);
 assert.equal(noMove.y,200);
 const source=read("public/js/coffee-dock.js");
 assert.match(source,/originX:origin\.x/);
 assert.match(source,/dragPosition\(drag\.originX,drag\.originY/);
 assert.doesNotMatch(source,/button\.getBoundingClientRect\(/);
});
test("Free Games theme caption, margin and footer match ecosystem tokens",()=>{
 const template=HTML_TEMPLATE;
 const events=read("public/js/events.js");
 const tokens=read("public/css/fg-design-system.css");
 assert.match(template,/class="theme-caption">Giao diện tối/);
 assert.match(events,/caption\.textContent=chosen==="dark"\?"Giao diện tối":"Giao diện sáng"/);
 assert.match(tokens,/--fg-layout-width:1350px/);
 assert.match(tokens,/--fg-layout-gutter:36px/);
 assert.match(tokens,/--fg-footer-bg:#111115/);
 assert.match(tokens,/font-style:normal!important/);
 assert.match(tokens,/\.footer/);
});


test("shared theme cookie applies consistently across the three domain names",()=>{
 const sync=read("public/js/theme-sync.js");
 const markup=HTML_TEMPLATE;
 const events=read("public/js/events.js");
 assert.match(markup,/src="\/js\/theme-sync\.js"/);
 assert.match(sync,/fg_ecosystem_theme/);
 assert.match(sync,/Domain=fgassets\.id\.vn/);
 assert.match(sync,/SameSite=Lax/);
 assert.match(sync,/fgua-theme/);
 assert.match(sync,/fg-idea-forge-theme/);
 assert.match(sync,/fg-hub-theme/);
 assert.match(sync,/window\.FGEcosystemTheme/);
 assert.match(events,/FGEcosystemTheme\?\.save\(chosen\)/);
 assert.match(markup,/class="theme-caption">Giao diện tối/);
});


test("Free Games hero uses the exact IdeaForge display typeface",()=>{
 const css=read("public/css/fg-design-system.css");
 const html=HTML_TEMPLATE;
 assert.match(css,/--fg-hero-display-font:"Be Vietnam Pro"/);
 assert.match(css,/html\[data-site="ideaforge"\] \.hero\.hero-clean h1/);
 assert.match(css,/html\[data-site="freegames"\] \.hero \.hero-copy h1/);
 assert.match(css,/font-family:var\(--fg-hero-display-font\)!important/);
 assert.match(css,/font-weight:850/);
 assert.match(css,/font-style:italic!important/);
 assert.match(html,/Discover games\./);
 assert.match(html,/<em>Unlock deals\.<\/em>/);
 assert.doesNotMatch(html,/KHÁM PHÁ GAME\.|NHẬN ƯU ĐÃI\./);
});
