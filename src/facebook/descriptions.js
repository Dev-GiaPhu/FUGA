/** Verified, product-specific Vietnamese descriptions for FreeGames social posts.
 * Never invent a game synopsis from its title or storefront name.
 */
import { norm, tidy, validStoreURL } from "../utils.js";
import { officialDetails } from "../images/details.js";

const MODEL="@cf/meta/m2m100-1.2b";
const PREFIX="social:description:vi:v1:";
const generic=/(?:được giới thiệu trên|thông tin chi tiết về nội dung|điều kiện sử dụng có tại|truy cập cửa hàng chính thức|xem nội dung, tính năng|sản phẩm đang được giảm giá tại|game hoặc tài nguyên đang được tặng tại)/i;
const storefront=/(?:enable javascript|sign in to|accept all cookies|your browser does not support|this page requires|the official website of)/i;
const accents=/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function meaningfulDescription(value){
  const text=tidy(value,650).replace(/\s+/g," ").trim();
  return text.length>=45 && !generic.test(text) && !storefront.test(text) &&
    !/^(?:https?:|[\w.-]+\.(?:com|io)\b)/i.test(text);
}
export function vietnameseText(value){
  const valueText=String(value||"");
  return meaningfulDescription(valueText) && accents.test(valueText);
}
function sourceLanguage(text){
  if(/[\u3040-\u30ff]/.test(text))return "ja";
  if(/[\uac00-\ud7af]/.test(text))return "ko";
  if(/[\u4e00-\u9fff]/.test(text))return "zh";
  return "en";
}
async function descriptionKey(offer){
  const canonical=new URL(offer.url).origin+new URL(offer.url).pathname.replace(/\/$/,"");
  const binary=new TextEncoder().encode(offer.source+"|"+canonical);
  const digest=await crypto.subtle.digest("SHA-256",binary);
  return PREFIX+[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
/**
 * Cloudflare Workers AI translation binding, no external API key. Translate an
 * actual official listing synopsis; cached by canonical product URL in catalog KV.
 * If no useful source or no reliable Vietnamese translation exists, return "".
 */
export async function vietnameseProductDescription(offer,env,{official="",fetchDetails=true}={}){
  if(!offer||!validStoreURL(offer.url,offer.source))return "";
  let key="";
  try{key=await descriptionKey(offer)}catch{}
  const kv=env?.FG_CATALOG;
  if(key&&kv){
    try{
      const cached=await kv.get(key,"json");
      if(cached?.text&&vietnameseText(cached.text))return tidy(cached.text,440);
    }catch{}
  }
  let raw=meaningfulDescription(official)?tidy(official,600):"";
  // Prefer official current product copy to any stale synthetic description
  // previously written into the stored catalog.
  if(!raw && fetchDetails){
    try{
      const details=await officialDetails(offer);
      if(meaningfulDescription(details.description))raw=tidy(details.description,600);
    }catch(error){console.warn("Product synopsis lookup:",tidy(error.message,100))}
  }
  if(!raw && meaningfulDescription(offer.description))raw=tidy(offer.description,600);
  if(!raw)return "";
  let translated="";
  if(vietnameseText(raw)) translated=raw;
  else if(env?.AI && typeof env.AI.run==="function"){
    try{
      const result=await env.AI.run(MODEL,{
        text:raw.slice(0,500),
        source_lang:sourceLanguage(raw),
        target_lang:"vi"
      });
      const candidate=tidy(result?.translated_text||result?.translation||"",440);
      if(vietnameseText(candidate))translated=candidate;
    }catch(error){console.warn("Vietnamese translation:",tidy(error.message,120))}
  }
  if(!translated)return "";
  translated=tidy(translated,440);
  if(key&&kv){
    try{await kv.put(key,JSON.stringify({text:translated,source:"official",at:new Date().toISOString()}),
      {expirationTtl:60*86400});}catch(error){console.warn("Social description cache:",tidy(error.message,100))}
  }
  return translated;
}
