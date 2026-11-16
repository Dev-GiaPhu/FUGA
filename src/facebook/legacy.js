/** One-time, conservative migration of this Page's existing FG&UA posts.
 * Only messages explicitly tagged with FG&UA/FG ASSETS or the previous domain.
 * Never creates Facebook posts, alters other Pages, or edits Messenger messages.
 */
import { CONFIG } from "../config.js";
import { readSnapshot } from "../catalog.js";
import { norm, tidy } from "../utils.js";
import { graphPost } from "./publisher.js";

const MARK="facebook:legacy-v18-summary-order-v1:";

/**
 * Put the introduction immediately below the product title.
 * Reorder existing introductions (including ones appended after hashtags) instead of
 * duplicating them. Preserve prices, promotion codes, source and original links.
 */
export function rewriteLegacyPost(message, offers=[]) {
  const source=String(message||"");
  const isOurs=/(?:#FGUA\b|FG\s*&\s*UA|FG\s*ASSETS|free-games-messenger\.robloxphu113\.workers\.dev)/i.test(source);
  if(!isOurs)return null;
  const canonical=source.replace(/https:\/\/free-games-messenger\.robloxphu113\.workers\.dev\/?/gi,CONFIG.SITE_URL);
  const lines=canonical.split(/\r?\n/);
  const titleAt=lines.findIndex(line=>/^\s*✨\s*\S/.test(line));
  // Weekly round-ups or other posts without a named single product are left intact.
  if(titleAt<0)return canonical===source?null:canonical;
  const title=lines[titleAt].replace(/^\s*✨\s*/,"").trim();
  const summaryAt=lines.findIndex(line=>/^\s*📝\s*(?:GIỚI THIỆU|MÔ TẢ)(?:\s+SẢN PHẨM)?\s*$/i.test(line));
  let description="";
  let remaining=lines;
  if(summaryAt>=0){
    let end=summaryAt+1;
    while(end<lines.length&&!lines[end].trim())end++;
    const bodyAt=end;
    const nextSection=/^(?:🏬|💰|🏷️|📉|🎟️|🎁|⏰|🔗|🌐|✨|🎮|🧩|#|https?:\/\/|━|Bản chơi thử miễn phí)/i;
    while(end<lines.length&&lines[end].trim()&&!nextSection.test(lines[end].trim()))end++;
    description=lines.slice(bodyAt,end).join(" ").trim();
    remaining=[...lines.slice(0,summaryAt),...lines.slice(end)];
  }
  if(!description){
    const match=offers.find(item=>norm(item.title)===norm(title));
    const shop=match?.source||canonical.match(/🏬\s*Nền tảng:\s*([^\n]+)/i)?.[1]?.trim()||"cửa hàng chính thức";
    const asset=match?.asset||match?.category==="ASSET"||/🧩 ASSET/.test(canonical);
    const type=asset?"tài nguyên phát triển game":/BẢN CHƠI THỬ/i.test(canonical)?"bản chơi thử":"trò chơi";
    description=tidy(match?.description,390)||
      title+" là "+type+" được giới thiệu trên "+shop+
      ". Thông tin chi tiết về nội dung và điều kiện sử dụng có tại cửa hàng chính thức.";
  }
  const insertAt=remaining.findIndex(line=>/^\s*✨\s*\S/.test(line))+1;
  while(insertAt<remaining.length&&!remaining[insertAt].trim())remaining.splice(insertAt,1);
  remaining.splice(insertAt,0,"","📝 GIỚI THIỆU SẢN PHẨM",description,"");
  const next=remaining.join("\n").replace(/\n{3,}/g,"\n\n").trimEnd();
  return next===source?null:next;
}

export async function migrateLegacyPagePosts(env,{maxEdits=5}={}) {
  if(env.ENABLE_PAGE_POSTS!=="true"||!env.PAGE_ACCESS_TOKEN||!env.FG_POSTS)
    return {ok:false,reason:"not-configured"};
  const kv=env.FG_POSTS;
  const cursorKey=MARK+"cursor";
  const oldCursor=await kv.get(cursorKey);
  if(oldCursor==="COMPLETE")return {ok:true,complete:true,updated:0};
  let cursor=oldCursor||"";
  const offers=[];
  try {
    const records=await Promise.all(CONFIG.SOURCES.map(source=>readSnapshot(env,source)));
    for(const record of records)offers.push(...(record?.offers||[]));
  }catch(error){console.warn("Legacy post details unavailable:",error.message)}
  let scanned=0,updated=0,failed=0,completed=false;
  for(let page=0;page<2;page++){
    const target=new URL(CONFIG.GRAPH+"/"+CONFIG.PAGE_ID+"/published_posts");
    target.searchParams.set("fields","id,message,created_time");
    target.searchParams.set("limit","40");
    if(cursor)target.searchParams.set("after",cursor);
    const response=await fetch(target,{
      headers:{"Authorization":"Bearer "+env.PAGE_ACCESS_TOKEN},
      signal:AbortSignal.timeout(10000)
    });
    if(!response.ok)throw new Error("Meta published_posts HTTP "+response.status);
    const payload=await response.json();
    if(payload.error)throw new Error(tidy(payload.error.message,140));
    const posts=Array.isArray(payload.data)?payload.data:[];
    let pageFullyProcessed=true;
    for(const post of posts){
      scanned++;
      if(!new RegExp("^"+CONFIG.PAGE_ID+"_\\d+$").test(String(post.id||"")))continue;
      const candidate=rewriteLegacyPost(post.message,offers);
      if(!candidate)continue;
      const key=MARK+"post:"+post.id;
      if(await kv.get(key))continue;
      if(updated>=Math.max(1,Math.min(5,maxEdits))){
        pageFullyProcessed=false;
        break;
      }
      try{
        const result=await graphPost("/"+post.id,{message:candidate},env);
        if(result.success!==true && !result.id)throw Error("Meta did not confirm update");
        await kv.put(key,JSON.stringify({status:"UPDATED",at:new Date().toISOString()}));
        updated++;
      }catch(error){
        // Photo-linked posts can be restricted by Meta. Record for admin review, do not retry forever.
        await kv.put(key,JSON.stringify({status:"REVIEW",message:tidy(error.message,140),at:new Date().toISOString()}));
        failed++;
      }
    }
    if(!pageFullyProcessed)break;
    const after=payload.paging?.cursors?.after;
    if(!after||!posts.length||after===cursor){
      completed=true;
      cursor="COMPLETE";
      break;
    }
    cursor=after;
    await kv.put(cursorKey,cursor);
  }
  if(completed)await kv.put(cursorKey,"COMPLETE");
  const oldStatusRaw=await kv.get(MARK+"status");
  let oldStatus={};
  try{oldStatus=JSON.parse(oldStatusRaw||"{}")}catch{}
  await kv.put(MARK+"status",JSON.stringify({updated,failed,scanned,complete:completed,
    totalUpdated:Number(oldStatus.totalUpdated||0)+updated,
    totalFailed:Number(oldStatus.totalFailed||0)+failed,
    lastAt:new Date().toISOString()}));
  return {ok:true,updated,failed,scanned,complete:completed};
}
