/** Read-only, cursor-based public Fab catalog. No login, purchase, or library calls.
 * The public search endpoint may return promoted non-matching results:
 * enforce category flags individually; never infer a sale price here.
 */
import {cleanProductTitle, imageHostAllowed} from "../utils.js";

export const FAB_PUBLIC_SEARCH_URL="https://www.fab.com/i/listings/search";
export const FAB_SEARCH_PAGE_SIZE=24;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURSOR=/^[A-Za-z0-9=_-]{2,256}$/;
const EXCLUDE_TITLE=/\b(casino|betting|gambling|poker|adult only|nsfw|porn|weapons?|guns?|rifles?|knives|knifes|pistols?)\b/i;

export function fabPublicCandidate(item,mode){
 if(!item||typeof item!=="object"||!UUID.test(String(item.uid||"")))return null;
 const title=cleanProductTitle(String(item.title||""));
 if(!title||EXCLUDE_TITLE.test(title)||item.isMature===true)return null;
 const free=mode==="FREE"&&item.isFree===true;
 const sale=mode==="SALE"&&item.isDiscounted===true&&item.isFree!==true;
 if(!free&&!sale)return null;
 const images=Array.isArray(item.thumbnails)?item.thumbnails:[];
 let image="";
 for(const thumb of images){
   const url=typeof thumb==="string"?thumb:
     (thumb?.url||thumb?.imageUrl||thumb?.image?.url||"");
   if(typeof url==="string"&&imageHostAllowed(url,"FAB")){image=url;break;}
 }
 return {
   id:String(item.uid).toLowerCase(),
   url:"https://www.fab.com/listings/"+String(item.uid).toLowerCase(),
   title,image,
   mode,listingType:String(item.listingType||"").slice(0,60),
   publishedAt:String(item.publishedAt||"")
 };
}

/** Continue where last scan stopped. Max eight requests per refresh.
 * Returned cursor must be stored by the caller in KV; it cannot be guessed.
 */
export async function scanFabPublicListings(mode,{cursor="",pages=8}={}){
 if(!["FREE","SALE"].includes(mode))throw new Error("Invalid Fab mode");
 const results=new Map();
 let next=CURSOR.test(cursor)?cursor:"";
 const cursors=new Set();
 const limit=Math.min(8,Math.max(1,Number(pages)||1));
 let exhausted=false;
 for(let index=0;index<limit;index++){
   const url=new URL(FAB_PUBLIC_SEARCH_URL);
   url.searchParams.set("currency","USD");
   url.searchParams.set("count",String(FAB_SEARCH_PAGE_SIZE));
   url.searchParams.set(mode==="FREE"?"is_free":"is_discounted","1");
   if(next)url.searchParams.set("cursor",next);
   const response=await fetch(url.href,{
     signal:AbortSignal.timeout(9500),
     headers:{Accept:"application/json"}
   });
   if(!response.ok)throw new Error("Fab public catalog HTTP "+response.status);
   const data=await response.json();
   if(!Array.isArray(data?.results))
     throw new Error("Fab public catalog missing results");
   for(const item of data.results){
     const valid=fabPublicCandidate(item,mode);
     if(valid&&!results.has(valid.id))results.set(valid.id,valid);
   }
   const upcoming=String(data?.cursors?.next||data?.next||"");
   if(!upcoming||!CURSOR.test(upcoming)||upcoming===next||
     cursors.has(upcoming)||data.results.length===0){
     next="";
     exhausted=true;
     break;
   }
   cursors.add(next);
   next=upcoming;
 }
 return {listings:[...results.values()],nextCursor:exhausted?"":next,exhausted};
}
