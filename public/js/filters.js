import { $, NAMES, SOURCES, TYPES, DEALS, state } from "./state.js";
import { element } from "./helpers.js";

export function drawChoiceGroup(containerId,items,selected,change,counts=null){
  const container=$(containerId);
  if(!container)return;
  container.replaceChildren();
  for(const [key,label] of items){
    const button=element("button",undefined,"filter-item");
    button.type="button";
    button.setAttribute("aria-pressed",String(selected===key));
    button.appendChild(element("span",label));
    if(counts){button.appendChild(element("small",String(counts(key))));}
    button.addEventListener("click",()=>{
      container.querySelectorAll(".filter-item").forEach(item=>{
        item.setAttribute("aria-pressed",String(item===button));
      });
      change(key,button);
    });
    container.appendChild(button);
  }
}
export function drawSources(loadPage){
  const counts=state.sourceCounts || {};
  drawChoiceGroup("source-filters",SOURCES,state.source,(key,button)=>{
    state.source=key;
    loadPage(1,{trigger:button});
  },key=>counts[key]||0);
}
export function drawAuxFilters(loadPage){
  drawChoiceGroup("kind-filters",TYPES,state.productType,(key,button)=>{
    state.productType=key;
    // Demo is a distinct product type, not a discounted full game.
    // Reset an incompatible price tab so choosing Demo always shows its results.
    if(key==="DEMO")state.category="ALL";
    const url=new URL(location.href);
    if(key==="ALL")url.searchParams.delete("type");
    else url.searchParams.set("type",key);
    if(key==="DEMO")url.searchParams.delete("category");
    history.replaceState({}, "",url.pathname+url.search+url.hash);
    loadPage(1,{trigger:button});
  });
  // Offer type is selected only through the horizontal category tabs.
}
export function drawActiveChips(loadPage){
  const box=$("active-filters");if(!box)return;
  box.replaceChildren();
  const selections=[];
  if(state.source!=="ALL")selections.push(["Cửa hàng: "+(NAMES[state.source]||state.source),()=>{state.source="ALL"}]);
  if(state.productType!=="ALL")selections.push(["Loại: "+TYPES.find(x=>x[0]===state.productType)?.[1],()=>{
    state.productType="ALL";
    const url=new URL(location.href);
    url.searchParams.delete("type");
    history.replaceState({}, "",url.pathname+url.search+url.hash);
  }]);
  if(state.deal!=="ALL")selections.push(["Ưu đãi: "+DEALS.find(x=>x[0]===state.deal)?.[1],()=>{state.deal="ALL"}]);
  if(state.highOnly)selections.push(["Đã xác minh",()=>{state.highOnly=false;$("high-only").checked=false}]);
  if(state.endingOnly)selections.push(["Hết hạn 48 giờ",()=>{state.endingOnly=false;$("ending-only").checked=false}]);
  for(const [label,remove] of selections){
    const chip=element("button",undefined,"filter-chip");chip.type="button";
    chip.appendChild(element("span",label));chip.appendChild(element("b","×"));
    chip.setAttribute("aria-label","Xóa bộ lọc "+label);
    chip.addEventListener("click",()=>{remove();loadPage(1,{trigger:chip})});box.appendChild(chip);
  }
}
