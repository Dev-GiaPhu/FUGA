import test from "node:test";
import assert from "node:assert/strict";
import {scanEpicSales} from "../src/sources/epic.js";
import {scanItchCatalog,scanItchAssets} from "../src/sources/itch.js";
import {scanUnitySales} from "../src/sources/unity.js";
import {scanFabAssets} from "../src/sources/fab.js";

function html(body) {
  return new Response(`<html><body>${body}</body></html>`,
    {status:200,headers:{"Content-Type":"text/html"}});
}
function itchCard(slug) {
  return `<div class="game_cell"><a href="https://studio.itch.io/${slug}">Buy</a>
    <div class="game_title">${slug}</div><span class="sale_tag">-50%</span>
    <span class="price">$5.00</span><span class="original">$10.00</span></div>`;
}
function unityCard(id) {
  return '<div data-test="product-card"><a href="/packages/package/'+id+
    '" data-test="product-card-name"><span>Test Pack '+id+
    '</span></a><div data-test="search-results-price">'+
    '<span data-test="product-card-current-price">$5.00</span>'+
    '<span data-test="product-card-original-price">$10.00</span>'+
    '<span data-test="product-card-discount">-<!-- -->50<!-- -->%</span></div></div>';
}
function fabCard(id) {
  return `<a href="/listings/${id}">Asset ${id}</a><div>-50% $5.00 $10.00</div>`;
}

test("Epic paid Sale uses one public publisher feed and verified price pairs",async()=>{
  const original=globalThis.fetch;
  const requested=[];
  globalThis.fetch=async input=>{
    const u=new URL(input);
    requested.push(u.href);
    return new Response(JSON.stringify({data:{Catalog:{searchStore:{elements:[
      {id:"1",title:"Puzzle Journey",offerType:"BASE_GAME",
        productSlug:"puzzle-journey",
        price:{totalPrice:{originalPrice:2000,discountPrice:1000,
          currencyCode:"USD",currencyInfo:{decimals:2},
          fmtPrice:{originalPrice:"$20.00",discountPrice:"$10.00"}}}},
      {id:"2",title:"Always Free",offerType:"BASE_GAME",productSlug:"always-free",
        price:{totalPrice:{originalPrice:0,discountPrice:0,currencyCode:"USD"}}},
      {id:"3",title:"Unverified Price",offerType:"BASE_GAME",
        productSlug:"unverified",price:{totalPrice:{originalPrice:0,discountPrice:1000}}}
    ]}}}}),{headers:{"Content-Type":"application/json"}});
  };
  try {
    const offers=await scanEpicSales();
    assert.equal(offers.length,1);
    assert.equal(requested.length,1);
    assert.ok(requested[0].includes("freeGamesPromotions"));
    assert.equal(offers[0].title,"Puzzle Journey");
    assert.equal(offers[0].dealType,"SALE");
    assert.equal(offers[0].oldPrice,"$20.00");
    assert.equal(offers[0].price,"$10.00");
    assert.equal(offers[0].discount,50);
  }finally{globalThis.fetch=original}
});

test("itch.io Game and Asset Sale use subsequent listing pages",async()=>{
  const original=globalThis.fetch;
  const requested=[];
  globalThis.fetch=async input=>{
    const u=new URL(input);
    requested.push(u.pathname+u.search);
    const n=Number(u.searchParams.get("page")||1);
    return html(itchCard("sample-"+n));
  };
  try{
    const games=await scanItchCatalog("SALE");
    const assets=await scanItchAssets("SALE");
    assert.equal(games.length,3);
    assert.equal(assets.length,3);
    assert.ok(games.every(x=>x.dealType==="SALE"&&!x.asset));
    assert.ok(assets.every(x=>x.dealType==="SALE"&&x.asset));
    assert.ok(requested.some(x=>x.includes("page=2")));
  }finally{globalThis.fetch=original}
});

test("Unity listing Sale scans three pages and includes valid discounted Assets",async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async input=>{
    const u=new URL(input);
    return html(unityCard(Number(u.searchParams.get("page")||1)+50000));
  };
  try{
    const offers=await scanUnitySales();
    assert.equal(offers.length,3);
    assert.ok(offers.every(x=>x.source==="UNITY"&&x.dealType==="SALE"));
  }finally{globalThis.fetch=original}
});

test("Fab Sale searches multiple pages and verifies matched item prices",async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async input=>{
    const u=new URL(input);
    if(u.pathname.startsWith("/listings/")){
      return html(`<h1>Verified Asset ${u.pathname.split("/").pop()}</h1>`);
    }
    const n=Number(u.searchParams.get("page")||1);
    const id=`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
    return html(fabCard(id));
  };
  try{
    const offers=await scanFabAssets("SALE");
    assert.equal(offers.length,3);
    assert.ok(offers.every(x=>x.source==="FAB"&&x.dealType==="SALE"));
  }finally{globalThis.fetch=original}
});

test("itch.io single-price card is accepted only after official product page confirms both prices",async()=>{
  const original=globalThis.fetch;
  let productPages=0;
  globalThis.fetch=async input=>{
    const u=new URL(input);
    if(u.hostname==="studio.itch.io") {
      productPages++;
      return html('<h1>Characters</h1><div>On Sale! 33% Off 10.00€ 6.70€ EUR or more</div>');
    }
    const page=Number(u.searchParams.get("page")||1);
    return html(`<div class="game_cell"><a href="https://studio.itch.io/item-${page}">Item</a>
      <div class="game_title">Item ${page}</div><span>6.70€-33%</span></div>`);
  };
  try{
    const games=await scanItchCatalog("SALE");
    const assets=await scanItchAssets("SALE");
    assert.equal(games.length,3);
    assert.equal(assets.length,3);
    assert.ok(games.every(item=>item.oldPrice==="10.00€"&&item.price==="6.70€"&&item.discount===33));
    assert.ok(assets.every(item=>item.oldPrice==="10.00€"&&item.price==="6.70€"&&item.discount===33));
    assert.ok(productPages>=3);
  }finally{globalThis.fetch=original}
});
