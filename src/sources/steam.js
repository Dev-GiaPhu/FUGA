/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { CONFIG } from "../config.js";
import { json, imageHostAllowed, hasRealPrice, validDiscountPair, isFreeText, uniqueOffers, attr, textOnly } from "../utils.js";
import { currencyPrice } from "../images.js";

export function steamClassText(html, className) {
  const expression = new RegExp(
    "<(?:span|div)\\b[^>]*class=[\"'][^\"']*" +
      className +
      "[^\"']*[\"'][^>]*>([\\s\\S]*?)<\\/(?:span|div)>",
    "i"
  );

  const match = String(html).match(expression);

  return textOnly(match?.[1] || "");
}

export function parseSteamResults(html, category) {
  const rows =
    String(html || "").match(
      /<a\b[^>]*class=["'][^"']*search_result_row[^"']*["'][\s\S]*?<\/a>/gi
    ) || [];

  const offers = [];

  for (const row of rows) {
    const anchor = (
      row.match(/<a\b[^>]*>/i) || []
    )[0] || "";

    const link = attr(anchor, "href");

    const match = link.match(
      /\/app\/(\d+)(?:\/|\?|$)/
    );

    if (!match) continue;

    const id = match[1];

    const title =
      steamClassText(row, "title");

    if (!title) continue;

    // Loại bỏ các chủ đề cá cược khỏi danh sách.
    if (
      /\b(casino|betting|poker|gambling|slot machine)\b/i.test(
        title
      )
    ) {
      continue;
    }

    const url =
      "https://store.steampowered.com/app/" +
      id +
      "/";

    const image =
      "https://shared.fastly.steamstatic.com/" +
      "store_item_assets/steam/apps/" +
      id +
      "/header.jpg";

    const original =
      steamClassText(
        row,
        "discount_original_price"
      );

    const current =
      steamClassText(
        row,
        "discount_final_price"
      ) ||
      steamClassText(
        row,
        "search_price"
      );

    const discountText =
      steamClassText(
        row,
        "discount_pct"
      );

    const discount = Number(
      (discountText.match(/\d+/) || [])[0] || 0
    );

    if (category === "SALE") {
      if (
        discount < 1 ||
        discount >= 100 ||
        !original ||
        !current ||
        /^free$/i.test(current) ||
        !validDiscountPair(current,original,discount)
      ) {
        continue;
      }
    }

    if (category === "DEMO") {
      if (
        !/\bdemo\b/i.test(title) &&
        !/\bfree\b/i.test(current)
      ) {
        continue;
      }
    }

    offers.push({
      id: "STEAM_" + category + "_" + id,
      source: "STEAM",
      category,
      kind:
        category === "DEMO"
          ? "Demo"
          : "Game Sale",
      title,
      url,
      image,
      oldPrice:
        category === "SALE"
          ? original
          : "",
      price:
        category === "SALE"
          ? current
          : "Chơi thử miễn phí",
      discount:
        category === "SALE"
          ? discount
          : 0,
      endsAt: "",
      firstSeen: "",
      checkedAt:
        new Date().toISOString(),
      verifiedAt:
        new Date().toISOString(),
      confidence: "HIGH"
    });
  }

  const unique = new Map();

  for (const offer of offers) {
    unique.set(offer.id, offer);
  }

  return [...unique.values()];
}

/** Paginate official Steam search results while keeping every offer verified
 * by the real price/discount shown in the storefront row. The finite per-scan
 * budget is deliberate: Cloudflare Worker subrequests must remain bounded. */
export const STEAM_SEARCH_PAGE_SIZE=50;
export const STEAM_SEARCH_MAX_PAGES=6;
export async function scanSteam(category) {
  const collected=[];
  const seen=new Set();
  let priorHTML="";
  for(let page=0;page<STEAM_SEARCH_MAX_PAGES;page++){
    const url=new URL("https://store.steampowered.com/search/results/");
    url.searchParams.set("start",String(page*STEAM_SEARCH_PAGE_SIZE));
    url.searchParams.set("count",String(STEAM_SEARCH_PAGE_SIZE));
    url.searchParams.set("cc","vn");
    url.searchParams.set("l","english");
    url.searchParams.set("infinite","1");
    url.searchParams.set("ignore_preferences","1");
    if(category==="SALE"){
      url.searchParams.set("specials","1");
      url.searchParams.set("category1","998");
      url.searchParams.set("sort_by","Reviews_DESC");
    }else{
      url.searchParams.set("category1","10");
      url.searchParams.set("sort_by","Released_DESC");
    }
    try{
      const response=await fetch(url.href,{
        signal:AbortSignal.timeout(8500),
        headers:{Accept:"application/json,text/html,*/*"}
      });
      if(!response.ok)throw new Error("Steam HTTP "+response.status);
      const text=await response.text();
      let html=text;
      let totalCount=Infinity;
      if(text.trim().startsWith("{")||(response.headers.get("content-type")||"").includes("json")){
        const data=JSON.parse(text);
        html=data.results_html||data.html||"";
        const count=Number(data.total_count??data.total);
        if(Number.isFinite(count)&&count>=0)totalCount=count;
      }
      if(!html && page===0)throw new Error("Steam không trả kết quả");
      if(!html||html===priorHTML)break;
      priorHTML=html;
      const parsed=parseSteamResults(html,category);
      let added=0;
      for(const offer of parsed){
        if(seen.has(offer.id))continue;
        seen.add(offer.id);
        collected.push(offer);
        added++;
      }
      // A partial page or a reached total signals the end of the listing.
      const listingRows=(html.match(/search_result_row/g)||[]).length;
      if(listingRows<STEAM_SEARCH_PAGE_SIZE || (page+1)*STEAM_SEARCH_PAGE_SIZE>=totalCount || !added)break;
    }catch(error){
      if(page===0)throw error;
      console.warn("Steam subsequent search page unavailable:",page+1,String(error.message||error).slice(0,100));
      break;
    }
  }
  return uniqueOffers(collected);
}

export async function cachedSteam(category, ctx) {
  if (
    !["SALE", "DEMO"].includes(category)
  ) {
    return [];
  }

  const key = new Request(
    CONFIG.SITE_URL +
      "api/_steam_cache?category=" +
      category
  );

  const cached = await caches.default
    .match(key)
    .catch(() => null);

  if (cached) {
    try {
      return await cached.json();
    } catch {}
  }

  const offers = await scanSteam(category);

  const response = new Response(
    JSON.stringify(offers),
    {
      headers: {
        "Content-Type":
          "application/json",
        "Cache-Control":
          "public, max-age=" +
          (
            category === "SALE"
              ? 1800
              : 3600
          )
      }
    }
  );

  if (ctx?.waitUntil) {
    ctx.waitUntil(
      caches.default.put(
        key,
        response.clone()
      ).catch(() => {})
    );
  }

  return offers;
}

export async function scanSteamFeaturedDeals(){
  const url="https://store.steampowered.com/api/featuredcategories/?cc=vn&l=english";
  const response=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(9000)});
  if(!response.ok)throw new Error("Steam Featured HTTP "+response.status);
  const body=await response.json();
  // Steam can publish live discounted games in other merchandising sections
  // when its "specials" bucket is empty. Validate the actual price pair
  // rather than assuming a product is on sale from its section name.
  const products=[body?.specials,body?.top_sellers,body?.new_releases]
    .flatMap(section=>Array.isArray(section?.items)?section.items:[]);
  if(!products.length) return []; // An empty featured bucket is not a scan failure.
  const offers=[];
  for(const item of products){
    const id=Number(item.id),old=Number(item.original_price),current=Number(item.final_price);
    const discount=Number(item.discount_percent);
    const currency=String(item.currency||"VND");
    if(!Number.isInteger(id)||id<=0||!item.name||!(old>0)||!(current>=0)||
      !(old>current)||!(discount>0&&discount<=100))continue;
    const previous=currencyPrice(old,currency,currency==="VND"?0:2);
    const now=current===0?"Miễn phí":currencyPrice(current,currency,currency==="VND"?0:2);
    if(!previous||!now||!validDiscountPair(now,previous,discount))continue;
    const image=imageHostAllowed(item.header_image,"STEAM")?item.header_image:
      "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/"+id+"/header.jpg";
    offers.push({id:"STEAM_FEATURED_"+id,source:"STEAM",category:current===0?"FREE":"SALE",
      kind:"Game",title:item.name,url:"https://store.steampowered.com/app/"+id+"/",
      image,price:now,oldPrice:previous,discount,
      freePermanent:false,checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(offers);
}

export async function scanSteamPermanentFree() {
  const items=[];
  let previousHTML="";
  for(let page=0;page<4;page++){
    const url=new URL("https://store.steampowered.com/search/results/");
    Object.entries({start:String(page*80),count:"80",cc:"vn",l:"english",infinite:"1",
      ignore_preferences:"1",maxprice:"free",category1:"998",sort_by:"Reviews_DESC"})
      .forEach(([key,value])=>url.searchParams.set(key,value));
    try{
      const response=await fetch(url.href,{
        signal:AbortSignal.timeout(9000),headers:{Accept:"application/json,text/html"}
      });
      if(!response.ok)throw new Error("Steam Free-to-Play HTTP "+response.status);
      const raw=await response.text();
      let html=raw;
      if(raw.trim().startsWith("{")){
        html=JSON.parse(raw).results_html||"";
      }
      if(!html||html===previousHTML)break;
      previousHTML=html;
      const rows=html.match(/<a\b[^>]*class=["'][^"']*search_result_row[^"']*["'][\s\S]*?<\/a>/gi)||[];
      for(const row of rows){
        const id=attr(row.match(/<a\b[^>]*>/i)?.[0]||"","href").match(/\/app\/(\d+)/)?.[1];
        const title=steamClassText(row,"title");
        const price=steamClassText(row,"discount_final_price")||steamClassText(row,"search_price");
        if(!id||!title||!isFreeText(price))continue;
        if(steamClassText(row,"discount_original_price"))continue;
        items.push({id:"STEAM_PERMANENT_FREE_"+id,source:"STEAM",category:"FREE",kind:"Game",
          title,url:"https://store.steampowered.com/app/"+id+"/",
          image:"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/"+id+"/header.jpg",
          price:"Miễn phí",discount:0,freePermanent:true,
          checkedAt:new Date().toISOString(),confidence:"HIGH"});
      }
      if(rows.length<80)break;
    }catch(error){
      if(page===0)throw error;
      console.warn("Steam free subsequent page:",String(error.message||error).slice(0,100));
      break;
    }
  }
  return uniqueOffers(items);
}

export async function scanSteamFree() {
  const url=new URL("https://store.steampowered.com/search/results/");
  for(const [key,value] of Object.entries({
    start:"0",count:"50",cc:"vn",l:"english",infinite:"1",ignore_preferences:"1",
    specials:"1",maxprice:"free",category1:"998"
  })) url.searchParams.set(key,value);
  const r=await fetch(url.href,{signal:AbortSignal.timeout(8500),headers:{Accept:"application/json,text/html"}});
  if(!r.ok) throw new Error("Steam Free HTTP "+r.status);
  const text=await r.text();let html=text;
  if(text.trim().startsWith("{")) {try{html=JSON.parse(text).results_html||""}catch{html=""}}
  const rows=html.match(/<a\b[^>]*class=["'][^"']*search_result_row[^"']*["'][\s\S]*?<\/a>/gi)||[];
  const offers=[];
  for(const row of rows) {
    const anchor=row.match(/<a\b[^>]*>/i)?.[0]||"";
    const id=attr(anchor,"href").match(/\/app\/(\d+)/)?.[1];
    const title=steamClassText(row,"title");
    const old=steamClassText(row,"discount_original_price");
    const current=steamClassText(row,"discount_final_price")||steamClassText(row,"search_price");
    const discount=Number(steamClassText(row,"discount_pct").match(/\d+/)?.[0]||0);
    if(!id||!title||discount!==100||!isFreeText(current)||!hasRealPrice(old)) continue;
    offers.push({id:"STEAM_FTK_"+id,source:"STEAM",category:"FREE",kind:"Game",
      title,url:"https://store.steampowered.com/app/"+id+"/",
      image:"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/"+id+"/header.jpg",
      oldPrice:old,price:"Miễn phí",discount:100,checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(offers);
}
