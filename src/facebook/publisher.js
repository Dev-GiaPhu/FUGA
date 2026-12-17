/** FG&UA V18 — publisher.js */
import { CONFIG } from "../config.js";
import { cachedDetails, findCover } from "../images.js";
import { dateVN, imageHostAllowed, normalizeOffer, sourceName, tidy, timestamp, validStoreURL } from "../utils.js";
import { vietnameseProductDescription, vietnameseText } from "./descriptions.js";
import { officialGalleryImages } from "./gallery.js";
import { adultMetadata, adultText, moderateFacebookText, moderateFacebookImages } from "./moderation.js";

// Chỉ đối tượng đã thực sự kiểm duyệt trong lần chạy hiện tại mới được dùng prepared=true.
// Không tin cờ do API gửi lên hay dùng lại danh sách ảnh đã bị thay đổi.
const screenedOffers = new WeakMap();
export function approvedFacebookImages(offer) {
  const record = screenedOffers.get(offer);
  return record && record.signature===JSON.stringify(offer) ? [...record.images] : null;
}

export function facebookCaption(offer) {
  if(!vietnameseText(offer.description))throw new Error("Thiếu mô tả tiếng Việt thật của sản phẩm");
  const asset=offer.category==="ASSET";
  const demo=offer.dealType==="DEMO";
  const sale100=offer.dealType==="SALE100";
  const sale=offer.dealType==="SALE";
  const prefix=asset?"🧩 ASSET":"🎮 GAME";
  const heading=demo?"🎮 BẢN CHƠI THỬ":offer.dealType==="COUPON"?prefix+" MIỄN PHÍ VỚI MÃ":sale100?prefix+" GIẢM 100%":
    sale?prefix+" ĐANG GIẢM GIÁ":prefix+" MIỄN PHÍ";
  const description=tidy(offer.description,440);
  // Present the product introduction immediately below its name, before the deal metadata.
  const lines=[heading,"━━━━━━━━━━━━━━━━━━","","✨ "+offer.title,"",
    "📝 GIỚI THIỆU SẢN PHẨM",description,"",
    "🏬 Nền tảng: "+sourceName(offer.source)];
  if(sale100||sale){
    lines.push("💰 Giá gốc: "+offer.oldPrice,
      "🏷️ Giá hiện tại: "+(sale100?"Miễn phí":offer.price),
      "📉 Mức giảm: "+offer.discount+"%");
  }else if(offer.dealType==="COUPON"){
    lines.push("🎟️ Nhập mã khi thanh toán để nhận miễn phí.");
    if(offer.oldPrice)lines.push("💰 Giá gốc: "+offer.oldPrice);
  }else if(demo)lines.push("Bản chơi thử miễn phí — không phải trò chơi đầy đủ.");
  else lines.push("🎁 Giá hiện tại: Miễn phí (không phải chương trình giảm 100%)");
  if(offer.endsAt)lines.push("⏰ Hạn nhận: "+dateVN(offer.endsAt)+" (GMT+7)");
  else lines.push("⏰ Cửa hàng chưa công bố thời hạn");
  if(offer.coupon)lines.push("🎟️ Mã ưu đãi: "+offer.coupon);
  lines.push("","🔗 XEM VÀ NHẬN TẠI CỬA HÀNG",offer.url,
    "","🌐 Xem thêm ưu đãi:",CONFIG.SITE_URL,
    "","#FGUA #"+(asset?"GameAssets":"GameDeals")+" #"+(sale100?"Sale100":sale?"GameSale":"FreeGames"));
  return lines.join("\n");
}

// One shared throttle across hourly, weekly, Messenger admin, and GAS routes.
// A deployment does not write this key or publish anything.
export async function graphPost(path, data, env) {
  const creating = /\/(?:feed|photos)$/.test(path) && String(data.published ?? "true") !== "false";
  const throttleKey = "facebook:last-create-attempt:v1";
  if (!env.PAGE_ACCESS_TOKEN) throw new Error("Missing PAGE_ACCESS_TOKEN");
  if (creating) {
    if (!env.FG_POSTS || typeof env.FG_POSTS.get !== "function")
      throw new Error("Thiếu KV FG_POSTS, đã ngừng đăng để tránh trùng");
    const lastRaw = await env.FG_POSTS.get(throttleKey);
    let last = null;
    try { last = JSON.parse(lastRaw || "null"); } catch {}
    const lastAt = Date.parse(last?.at || "");
    if (Number.isFinite(lastAt) && Date.now() - lastAt < 60 * 60 * 1000)
      throw new Error("Facebook: chỉ được đăng một bài mỗi 60 phút");
    // Reserve before sending: uncertain Graph responses must not be retried automatically.
    await env.FG_POSTS.put(throttleKey, JSON.stringify({
      status:"SENDING", at:new Date().toISOString(), kind:path.split("/").pop()
    }));
  }

  const response = await fetch(
    CONFIG.GRAPH + path,
    {
      method: "POST",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization:
          "Bearer " +
          env.PAGE_ACCESS_TOKEN,
        "Content-Type":
          "application/x-www-form-urlencoded"
      },
      body:
        new URLSearchParams(
          data
        ).toString()
    }
  );

  const text = await response.text();

  let result = {};

  try {
    result = JSON.parse(text);
  } catch {}

  if (!response.ok || result.error) {
    // Keep SENDING reservation for 60 minutes: publication status may be ambiguous.
    throw new Error(
      result.error?.message ||
      text.slice(0, 220)
    );
  }

  if (creating) {
    await env.FG_POSTS.put(throttleKey, JSON.stringify({
      status:"POSTED", at:new Date().toISOString(),
      postId:String(result.post_id || result.page_story_id || result.id || "")
    }));
  }
  return result;
}

/** Prepare a social post with factual metadata before reserving any publishing slot. */
export async function prepareFacebookOffer(raw, env, {onSkip}={}) {
  const skip = reason => {
    if (reason !== "missing-verified-vietnamese-description")
      console.info("Facebook moderation:",reason,tidy(raw?.title,100),raw?.source);
    onSkip?.(reason);
    return null;
  };
  if (adultMetadata(raw)) return skip("adult-content");
  const offer=normalizeOffer(raw);
  if(!offer)return skip("missing-verified-vietnamese-description");
  let details={};
  try{details=await cachedDetails(offer,undefined,{facebookSafety:true})}catch(error){
    console.warn("Social product detail:",tidy(error.message,120));
  }
  if(details.facebookSafety?.adult || adultText(details.description)) return skip("adult-content");
  if(!details.facebookSafety?.verified || !details.facebookSafety.text?.trim())
    return skip("content-review-unavailable");
  const translated=await vietnameseProductDescription(offer,env,{
    official:details.description||"",fetchDetails:!details.description
  });
  if(!translated)return skip("missing-verified-vietnamese-description");
  const textDecision=await moderateFacebookText(offer,details.facebookSafety,translated,env);
  if(textDecision!=="safe") return skip(textDecision==="adult"?"adult-content":"content-review-unavailable");
  offer.description=translated;
  if(details.image)offer.image=details.image;
  if(details.oldPrice)offer.oldPrice=details.oldPrice;
  if(details.endsAt)offer.endsAt=details.endsAt;
  if(details.url&&validStoreURL(details.url,offer.source))offer.url=details.url;
  // Preserve official media across the prepared=true normalization boundary.
  // Full-size gallery images are selected before the potentially low-res cover.
  offer.socialImages=officialGalleryImages(offer,{details,max:4});
  // Chọn ảnh đúng như luồng cũ, nhưng kiểm tra cả fallback trước khi giữ lượt đăng.
  if(!offer.socialImages.length){
    const cover=await findCover(offer);
    if(cover)offer.socialImages.push(cover);
  }
  // Ngay cả khi bốn screenshot đã lấp đầy bài, bìa gốc vẫn phải được kiểm duyệt.
  // Kiểm tra tất cả ảnh chính thức do luồng hiện tại thu thập, không chỉ ảnh cuối cùng sẽ đăng.
  const reviewImages=[...new Set([...offer.socialImages,
    ...(Array.isArray(details.images)?details.images:[]),details.image,raw?.image]
    .filter(url=>imageHostAllowed(url,offer.source)))];
  const imageDecision=await moderateFacebookImages(reviewImages,offer.source,env);
  if(imageDecision!=="safe") return skip(imageDecision==="adult"?"adult-image":"image-review-unavailable");
  // Giữ chính xác bộ ảnh đã duyệt, không tải thêm ảnh sau bước này.
  const approved=Object.freeze([...offer.socialImages]);
  screenedOffers.set(offer,{images:approved,signature:JSON.stringify(offer)});
  return offer;
}

/**
 * A Page post with several photos is created as ONE publication:
 * 1. Upload each photo unpublished to Page/photos.
 * 2. Publish one Page/feed with attached_media[0..n] IDs.
 * Never retry the final publishing request if Facebook's outcome is uncertain.
 */
export async function publishFacebookMediaPost(caption,images,env,{published=true}={}){
 const page="/"+CONFIG.PAGE_ID;
 const valid=[...new Set((images||[]).filter(Boolean))].slice(0,4);
 if(valid.length>=2){
  const responses=await Promise.all(valid.map(async(url)=>{
   try{
    const result=await graphPost(page+"/photos",{
     url,published:"false"
    },env);
    return /^\d+$/.test(String(result.id||""))?String(result.id):"";
   }catch(error){
    console.warn("Page gallery image rejected:",tidy(error.message,100));
    return "";
   }
  }));
  const ids=responses.filter(Boolean);
  if(ids.length>=2){
   const data={message:caption,published:String(published)};
   ids.forEach((id,index)=>{
    data["attached_media["+index+"]"]=JSON.stringify({media_fbid:id});
   });
   const result=await graphPost(page+"/feed",data,env);
   return {...result,mediaCount:ids.length};
  }
  if(ids.length===1){
   // The staged photo is unpublished; publish one single-photo post rather
   // than publishing a text-only feed or two separate public photo posts.
   const image=valid[responses.indexOf(ids[0])];
   const result=await graphPost(page+"/photos",{
    url:image,caption,published:String(published)
   },env);
   return {...result,mediaCount:1};
  }
  throw new Error("Facebook không thể nhận ảnh chính thức của sản phẩm");
 }
 if(valid.length===1){
  const result=await graphPost(page+"/photos",{
   url:valid[0],caption,published:String(published)
  },env);
  return {...result,mediaCount:1};
 }
 // Truly imageless products retain the existing text-only behaviour.
 const result=await graphPost(page+"/feed",{message:caption,published:String(published)},env);
 return {...result,mediaCount:0};
}

export async function publishOffer(
  raw,
  env,
  {
    published = true,
    test = false,
    force = false,
    prepared = false
  } = {}
) {
  if (
    !force &&
    env.ENABLE_PAGE_POSTS !== "true"
  ) {
    return {
      ok: true,
      posted: false,
      skipped: true
    };
  }

  let skipReason="missing-verified-vietnamese-description";
  const screened=prepared&&approvedFacebookImages(raw);
  const reviewed=screened?raw:await prepareFacebookOffer(raw,env,{onSkip:reason=>{skipReason=reason;}});
  // Giữ lượt normalize thứ hai như luồng prepared cũ (giá, loại ưu đãi, thời hạn).
  const offer=screened?normalizeOffer(reviewed):reviewed;
  if(!offer){
    return {ok:true,posted:false,skipped:true,reason:skipReason};
  }
  if(!test&&offer.confidence!=="HIGH")
    return {ok:true,posted:false,skipped:true,reason:"unverified-offer"};
  if(offer.endsAt&&timestamp(offer.endsAt)<=Date.now())
    return {ok:true,posted:false,skipped:true,reason:"expired"};

  const gallery=approvedFacebookImages(reviewed);
  if(!gallery)return {ok:true,posted:false,skipped:true,reason:"image-review-unavailable"};
  const caption=facebookCaption(offer);

  try{
    const result=await publishFacebookMediaPost(caption,gallery,env,{published});
    return {
      ok:true,posted:true,
      mediaCount:result.mediaCount||0,
      photoId:result.mediaCount===1?String(result.id||""):"",
      postId:String(result.post_id||result.page_story_id||
        (result.mediaCount===1?"":result.id)||"")
    };
  } catch (error) {
    return {
      ok: true,
      posted: false,
      error: tidy(error.message)
    };
  }
}
