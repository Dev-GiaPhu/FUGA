import { state, NAMES } from "./state.js";
import { searchKey, time, source, offerDeal } from "./helpers.js";

export function matchesTab(product){
  const offers=product.stores;
  switch(state.category){
    case "ALL":return true;
    case "FREE":return offers.some(x=>offerDeal(x)==="FREE");
    case "SALE100":return offers.some(x=>offerDeal(x)==="SALE100");
    case "SALE":return offers.some(x=>offerDeal(x)==="SALE");
    case "COUPON":return offers.some(x=>offerDeal(x)==="COUPON");
    case "DEMO":return offers.some(x=>offerDeal(x)==="DEMO");
    case "ASSET":return product.category==="ASSET";
    default:return false;
  }
}
export function matchesFilters(product,{ignoreSource=false,ignoreDeal=false}={}){
  if(!matchesTab(product))return false;
  if(state.productType==="ASSET" && product.category!=="ASSET")return false;
  if(state.productType==="GAME" && product.category==="ASSET")return false;
  const offers=product.stores.filter(item=>ignoreSource||state.source==="ALL"||source(item.source)===state.source);
  if(!offers.length)return false;
  if(!ignoreDeal && state.deal!=="ALL" && !offers.some(item=>offerDeal(item)===state.deal))return false;
  if(state.highOnly && !offers.some(item=>item.confidence==="HIGH"))return false;
  if(state.endingOnly && !offers.some(item=>{const end=time(item.endsAt);
     return Number.isFinite(end)&&end>Date.now()&&end-Date.now()<48*3600000;
  }))return false;
  if(state.query){const searchable=searchKey(product.title+" "+offers.map(x=>(NAMES[x.source]||x.source)).join(" "));
    if(!searchable.includes(state.query))return false;
  }
  return true;
}

/* GROUP PRODUCTS */

export function products() {
  const map = new Map();

  for (const item of state.items) {
    const key =
      item.category +
      "|" + offerDeal(item) +
      "|" +
      searchKey(item.title);

    if (!map.has(key)) {
      map.set(key, {
        ...item,
        stores: [item]
      });

      continue;
    }

    const group = map.get(key);

    if (
      !group.stores.some(
        offer =>
          source(offer.source) ===
          source(item.source)
      )
    ) {
      group.stores.push(item);
    }

    if (!group.image && item.image) {
      group.image = item.image;
    }
    if (!group.dealType && item.dealType) {
      group.dealType = item.dealType;
    }
  }

  return [...map.values()];
}

export function visibleOffers(product) {
  return product.stores.filter(
    item =>
      state.source === "ALL" ||
      source(item.source) === state.source
  );
}

export function filteredProducts() {
  const result=products().filter(product=>matchesFilters(product));
  const discount=product=>Math.max(0,...visibleOffers(product).map(offer=>Number(offer.discount)||0));
  const earliest=product=>Math.min(...visibleOffers(product).map(offer=>time(offer.endsAt)||Infinity));
  if(state.sort==="discount") result.sort((a,b)=>discount(b)-discount(a));
  else if(state.sort==="ending") result.sort((a,b)=>earliest(a)-earliest(b));
  else if(state.sort==="name") result.sort((a,b)=>a.title.localeCompare(b.title,"vi"));
  else result.sort((a,b)=>(time(b.firstSeen)||0)-(time(a.firstSeen)||0));
  return result;
}
