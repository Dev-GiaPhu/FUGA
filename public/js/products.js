import { state, NAMES } from "./state.js";
import { searchKey, time, source, offerDeal } from "./helpers.js";

export function matchesTab(product){
  const offers=product.stores;
  switch(state.category){
    case "ALL":return true;
    case "FREE":return offers.some(x=>offerDeal(x)==="FREE");
    case "SALE100":return offers.some(x=>["SALE100","COUPON"].includes(offerDeal(x)));
    case "SALE":return offers.some(x=>offerDeal(x)==="SALE");
    default:return false;
  }
}
export function matchesFilters(product,{ignoreSource=false,ignoreDeal=false}={}){
  if(!matchesTab(product))return false;
  const isDemo=product.category==="DEMO"||product.stores.some(item=>offerDeal(item)==="DEMO");
  const isAsset=product.category==="ASSET"||product.asset===true;
  if(state.productType==="ASSET"&&!isAsset)return false;
  if(state.productType==="GAME"&&(isAsset||isDemo))return false;
  if(state.productType==="DEMO"&&!isDemo)return false;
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
      (item.asset===true||item.category==="ASSET"?"ASSET":"GAME") +
      "|" + (offerDeal(item)==="COUPON"?"SALE100":offerDeal(item)) +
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
  return products().filter(product=>matchesFilters(product));
}
