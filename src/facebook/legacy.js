/** Conservative repair of existing posts on our own FreeGames Facebook Page.
 * No new posts, no deletions, no edits to other Pages or Messenger history.
 * A photo post that Meta refuses to edit is logged for manual review.
 */
import { CONFIG } from "../config.js";
import { readSnapshot } from "../catalog.js";
import { norm, tidy, validStoreURL } from "../utils.js";
import { graphPost } from "./publisher.js";
import { meaningfulDescription, vietnameseProductDescription, vietnameseText } from "./descriptions.js";

export const LEGACY_PREFIX="facebook:legacy-vi-v19:";
const OLD_DOMAIN=/https:\/\/free-games-messenger\.robloxphu113\.workers\.dev\/?/gi;
const OWN_BRAND=/(?:#FGUA\b|FG\s*&\s*UA|FG\s*ASSETS|free-games-messenger\.robloxphu113\.workers\.dev|#FreeGames\b|FreeGames\s*[|—])/i;
const NEXT_SECTION=/^(?:🏬|💰|🏷️|📉|🎟️|🎁|⏰|🔗|🌐|✨|🎮|🧩|#|https?:\/\/|━|Bản chơi thử miễn phí)/i;

export function postTitle(message){
  return String(message||"").match(/^\s*✨\s*([^\r\n]+)/m)?.[1]?.trim()||"";
}
export function postDescription(message){
  const lines=String(message||"").split(/\r?\n/);
  const at=lines.findIndex(s=>/^\s*📝\s*(?:GIỚI THIỆU|MÔ TẢ)(?:\s+SẢN PHẨM)?\s*$/i.test(s));
  if(at<0)return "";
  let i=at+1;
  while(i<lines.length&&!lines[i].trim())i++;
  const parts=[];
  for(;i<lines.length&&lines[i].trim()&&!NEXT_SECTION.test(lines[i].trim());i++)parts.push(lines[i]);
  return parts.join(" ").trim();
}
export function rewriteLegacyPost(message, offers=[], localized=""){
  const original=String(message||"");
  if(!OWN_BRAND.test(original))return null;
  const canonical=original.replace(OLD_DOMAIN,CONFIG.SITE_URL)
    .replace(/^✦ FG&UA \|/gm,"✦ FreeGames |")
    .replace(/^FG ASSETS —/gm,"FREEGAMES —");
  const title=postTitle(canonical);
  if(!title)return canonical===original?null:canonical; // e.g. weekly roundup
  const current=postDescription(canonical);
  const match=offers.find(item=>norm(item.title)===norm(title));
  const preferred=[localized,match?.description,current].find(value=>vietnameseText(value))||"";
  // Do not replace an inaccurate synopsis with an invented storefront template.
  if(!preferred)return canonical===original?null:canonical;
  const lines=canonical.split(/\r?\n/);
  const summaryAt=lines.findIndex(line=>/^\s*📝\s*(?:GIỚI THIỆU|MÔ TẢ)(?:\s+SẢN PHẨM)?\s*$/i.test(line));
  if(summaryAt>=0){
    let end=summaryAt+1;
    while(end<lines.length&&!lines[end].trim())end++;
    while(end<lines.length&&lines[end].trim()&&!NEXT_SECTION.test(lines[end].trim()))end++;
    lines.splice(summaryAt,end-summaryAt);
  }
  const titleAt=lines.findIndex(line=>/^\s*✨\s*\S/.test(line));
  let insertAt=titleAt+1;
  while(insertAt<lines.length&&!lines[insertAt].trim())lines.splice(insertAt,1);
  lines.splice(insertAt,0,"","📝 GIỚI THIỆU SẢN PHẨM",tidy(preferred,440),"");
  const result=lines.join("\n").replace(/\n{3,}/g,"\n\n").trimEnd();
  return result===original?null:result;
}
function validProductLink(post){
  const links=String(post||"").match(/https:\/\/[^\s<>]+/g)||[];
  for(const raw of links){
    const url=raw.replace(/[),.;]+$/,"");
    for(const source of CONFIG.SOURCES)if(validStoreURL(url,source))return {source,url};
  }
  return null;
}
function relevantOffer(post,offers){
  const title=postTitle(post);
  if(!title)return null;
  const link=validProductLink(post);
  const matched=offers.find(item=>norm(item.title)===norm(title)&&
    (!link||item.url.split("?")[0].replace(/\/$/,"")===link.url.split("?")[0].replace(/\/$/,"")))||
    offers.find(item=>norm(item.title)===norm(title));
  if(matched)return matched;
  if(!link)return null;
  return {source:link.source,url:link.url,title,
    category:["UNITY","FAB"].includes(link.source)?"ASSET":"FREE",description:""};
}
function readRecord(value){
  try{return JSON.parse(value||"{}")}catch{return {}}
}
export async function migrateLegacyPagePosts(env,{maxEdits=8,force=false}={}){
  if(env.ENABLE_PAGE_POSTS!=="true"||!env.PAGE_ACCESS_TOKEN||!env.FG_POSTS)
    return {ok:false,reason:"not-configured"};
  const kv=env.FG_POSTS;
  const cursorKey=LEGACY_PREFIX+"cursor",statusKey=LEGACY_PREFIX+"status";
  const oldCursor=await kv.get(cursorKey);
  if(oldCursor==="COMPLETE"&&!force)return {ok:true,complete:true,updated:0};
  let cursor=oldCursor==="COMPLETE"?"":oldCursor||"";
  let status=readRecord(await kv.get(statusKey));
  let pendingThisPass=cursor?Number(status.pendingThisPass||0):0;
  const max=Math.max(1,Math.min(15,Number(maxEdits)||8));
  const offers=[];
  try{
    const snapshots=await Promise.all(CONFIG.SOURCES.map(source=>readSnapshot(env,source)));
    for(const snapshot of snapshots)offers.push(...(snapshot?.offers||[]));
  }catch(error){console.warn("Legacy snapshot read:",tidy(error.message,120))}
  let scanned=0,updated=0,failed=0,pending=0,complete=false;
  let examined=0;
  for(let page=0;page<4;page++){
    const target=new URL(CONFIG.GRAPH+"/"+CONFIG.PAGE_ID+"/published_posts");
    target.searchParams.set("fields","id,message,created_time");
    target.searchParams.set("limit","40");
    if(cursor)target.searchParams.set("after",cursor);
    const response=await fetch(target,{
      headers:{"Authorization":"Bearer "+env.PAGE_ACCESS_TOKEN},
      signal:AbortSignal.timeout(12000)
    });
    if(!response.ok)throw new Error("Meta published_posts HTTP "+response.status);
    const payload=await response.json();
    if(payload.error)throw new Error(tidy(payload.error.message,140));
    const posts=Array.isArray(payload.data)?payload.data:[];
    let pageDone=true;
    for(const post of posts){
      scanned++;
      if(!new RegExp("^"+CONFIG.PAGE_ID+"_\\d+$").test(String(post.id||"")))continue;
      if(!OWN_BRAND.test(String(post.message||"")))continue;
      const key=LEGACY_PREFIX+"post:"+post.id;
      const prior=readRecord(await kv.get(key));
      if(prior.status==="UPDATED"||prior.status==="REVIEW")continue;
      if(prior.status==="PENDING"&&Date.now()-Date.parse(prior.at||"")<6*3600000){
        pendingThisPass++;
        continue;
      }
      if(examined>=max){pageDone=false;break;}
      examined++;
      const title=postTitle(post.message);
      let summary="";
      if(title){
        const existing=postDescription(post.message);
        if(vietnameseText(existing))summary=existing;
        else{
          const offer=relevantOffer(post.message,offers);
          if(offer)summary=await vietnameseProductDescription(offer,env);
        }
        if(!summary){
          pending++;
          pendingThisPass++;
          await kv.put(key,JSON.stringify({status:"PENDING",reason:"missing-verified-vietnamese-description",at:new Date().toISOString()}));
          continue;
        }
      }
      const candidate=rewriteLegacyPost(post.message,[],summary);
      if(!candidate){
        await kv.put(key,JSON.stringify({status:"UPDATED",unchanged:true,at:new Date().toISOString()}));
        continue;
      }
      try{
        const edited=await graphPost("/"+post.id,{message:candidate},env);
        if(edited.success!==true&&!edited.id)throw Error("Meta did not confirm update");
        await kv.put(key,JSON.stringify({status:"UPDATED",at:new Date().toISOString()}));
        updated++;
      }catch(error){
        failed++;
        await kv.put(key,JSON.stringify({status:"REVIEW",message:tidy(error.message,140),at:new Date().toISOString()}));
      }
    }
    if(!pageDone)break;
    const after=payload.paging?.cursors?.after;
    if(!after||!posts.length||after===cursor){
      complete=true;cursor="COMPLETE";break;
    }
    cursor=after;
    await kv.put(cursorKey,cursor);
  }
  // Periodically retry missing descriptions; a Page may contain expired offers
  // that are no longer present in the saved catalog.
  const done=complete&&pendingThisPass===0;
  if(complete)cursor=done?"COMPLETE":"";
  await kv.put(cursorKey,cursor);
  status={updated,failed,scanned,pending,complete:done,
    totalUpdated:Number(status.totalUpdated||0)+updated,
    totalFailed:Number(status.totalFailed||0)+failed,
    pendingThisPass:complete?0:pendingThisPass,
    pendingOutstanding:pendingThisPass,
    cursor:cursor==="COMPLETE"?"COMPLETE":cursor?"IN_PROGRESS":"RETRY_PENDING",
    lastAt:new Date().toISOString()};
  // A completed retry pass may have resolved previously pending posts.
  // Review progress via the authenticated Facebook status endpoint.
  await kv.put(statusKey,JSON.stringify(status));
  return {ok:true,...status};
}
