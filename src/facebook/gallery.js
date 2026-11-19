/** Gallery images from the SAME official product page, never stock art. */
import {attr,httpsURL,imageHostAllowed,metaImage} from "../utils.js";

function safeImage(value,source){
 const url=httpsURL(value);
 if(!url||!imageHostAllowed(url,source))return "";
 const u=new URL(url),path=u.pathname.toLowerCase();
 if(/\.(?:svg|gif)$/.test(path))return "";
 if(/(?:^|[/_.-])(?:avatar|favicon|sprite|logo|icon|badge)(?:[/_.-]|$)/i.test(path))return "";
 const width=Number(u.searchParams.get("w")||u.searchParams.get("width")||0);
 if(width>0&&width<500)return "";
 return url;
}

/** Respect source-supplied order: original screenshots first, store cover last. */
export function officialGalleryImages(offer,{details={},max=4}={}){
 const candidates=[
  ...(Array.isArray(details.images)?details.images:[]),
  ...(Array.isArray(offer?.socialImages)?offer.socialImages:[]),
  details.image,offer?.image
 ];
 const out=[],seen=new Set();
 for(const raw of candidates){
  const image=safeImage(raw,offer?.source);
  if(!image)continue;
  const u=new URL(image),key=u.origin+u.pathname;
  if(seen.has(key))continue;
  seen.add(key);out.push(image);
  if(out.length>=Math.max(1,Math.min(4,max)))break;
 }
 return out;
}

function srcsetLargest(value){
 return String(value||"").split(",").map(part=>{
  const m=part.trim().match(/^(\S+)\s+(\d+)w$/);
  return m?{url:m[1],width:Number(m[2])}:null;
 }).filter(Boolean).sort((a,b)=>b.width-a.width).map(x=>x.url);
}

/** Only <img> explicitly associated with galleries, plus official OG/JSON-LD media. */
export function officialHTMLGallery(html,pageURL,source,{max=7}={}){
 const document=String(html||"").slice(0,600000);
 const out=[],seen=new Set();
 const add=raw=>{
  if(!raw||out.length>=max)return;
  let url;try{url=new URL(raw,pageURL).href}catch{return}
  url=safeImage(url,source);
  if(!url)return;
  const u=new URL(url),key=u.origin+u.pathname;
  if(seen.has(key))return;
  seen.add(key);out.push(url);
 };
 const gallery=/(?:screenshot|screen-shot|gallery|carousel|preview|product-media|gameplay|store-media|product-image)/i;
 for(const img of (document.match(/<img\b[^>]*>/gi)||[]).slice(0,650)){
  if(!gallery.test(img))continue;
  const options=[
   attr(img,"data-full"),attr(img,"data-original"),attr(img,"data-zoom-src"),
   ...srcsetLargest(attr(img,"srcset")||attr(img,"data-srcset")),
   attr(img,"data-src"),attr(img,"src")
  ];
  for(const url of options){
   if(!url)continue;
   const before=out.length;add(url);
   if(out.length>before)break;
  }
  if(out.length>=max-1)break;
 }
 const scripts=document.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi)||[];
 for(const script of scripts.slice(0,8)){
  try{
   const value=JSON.parse(script.replace(/^<script[^>]*>/i,"").replace(/<\/script>$/i,""));
   for(const node of Array.isArray(value)?value:[value]){
    for(const image of Array.isArray(node?.image)?node.image:[node?.image])
     add(typeof image==="string"?image:image?.url);
   }
  }catch{}
 }
 add(metaImage(document,pageURL));
 return out.slice(0,max);
}
