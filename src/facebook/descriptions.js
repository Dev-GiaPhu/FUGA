/** Product-specific Vietnamese editorial copy, grounded in the official listing.
 * Never infer gameplay, engine, features or a narrative from the title alone.
 */
import {norm,tidy,validStoreURL} from "../utils.js";
import {officialDetails} from "../images/details.js";

const TRANSLATOR="@cf/meta/m2m100-1.2b";
const EDITOR="@cf/meta/llama-3.1-8b-instruct";
const PREFIX="social:description:vi:editorial:v2:";
const generic=/(?:được giới thiệu trên|thông tin chi tiết về nội dung|điều kiện sử dụng có tại|truy cập cửa hàng chính thức|xem nội dung, tính năng|sản phẩm đang được giảm giá tại|game hoặc tài nguyên đang được tặng tại)/i;
const storefront=/(?:enable javascript|sign in to|accept all cookies|your browser does not support|this page requires|the official website of)/i;
const accents=/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function meaningfulDescription(value){
 const text=tidy(value,1000).replace(/\s+/g," ").trim();
 return text.length>=45&&!generic.test(text)&&!storefront.test(text)&&
  !/^(?:https?:|[\w.-]+\.(?:com|io)\b)/i.test(text);
}
export function vietnameseText(value){
 const text=String(value||"");
 return meaningfulDescription(text)&&accents.test(text);
}
function sourceLanguage(text){
 if(/[\u3040-\u30ff]/.test(text))return "ja";
 if(/[\uac00-\ud7af]/.test(text))return "ko";
 if(/[\u4e00-\u9fff]/.test(text))return "zh";
 return "en";
}
async function descriptionKey(offer){
 const url=new URL(offer.url);
 const canonical=url.origin+url.pathname.replace(/\/$/,"");
 const bytes=new TextEncoder().encode(offer.source+"|"+canonical);
 const hash=await crypto.subtle.digest("SHA-256",bytes);
 return PREFIX+[...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
const commonWords=new Set("những một trong của trên với được người bạn rằng các này đây khi nơi cho cùng theo sau trước về và nhưng trò chơi game sản phẩm nhà phát triển".split(" "));
function keywords(text){
 return [...new Set(norm(text).split(" ").filter(s=>s.length>=4&&!commonWords.has(s)))];
}
/** Reject unsupported numbers, generic hype, and text that does not match the source. */
export function groundedEditorialCopy(candidate,verified){
 const text=tidy(candidate,440).replace(/^["'“”]+|["'“”]+$/g,"").trim();
 if(!vietnameseText(text)||text.length>440||text.length<85)return "";
 if(/\b(?:siêu phẩm|đỉnh cao|hay nhất mọi thời đại|không thể bỏ lỡ)\b/i.test(text))return "";
 const original=norm(verified);
 if(norm(text)===original)return "";
 const words=keywords(verified);
 const reused=keywords(text).filter(word=>words.includes(word));
 if(words.length>=3&&reused.length<2)return "";
 const numeric=String(text).match(/\b\d+(?:[.,]\d+)*\b/g)||[];
 if(numeric.some(value=>!String(verified).includes(value)))return "";
 if(/https?:\/\/|#[A-Za-z]{3,}|(?:\b(?:title|description|prompt|markdown):)/i.test(text))return "";
 return text;
}
async function composeEditorial(offer,translated,env){
 if(!env?.AI||typeof env.AI.run!=="function")return "";
 try{
  const response=await env.AI.run(EDITOR,{
   messages:[
    {role:"system",content:
     "Bạn là biên tập viên FreeGames chuyên giới thiệu game và tài nguyên phát triển game bằng tiếng Việt. "+
     "Viết 2–3 câu (100–390 ký tự), tự nhiên, hấp dẫn và cụ thể dựa CHỈ trên thông tin chính thức cung cấp. "+
     "Hãy diễn đạt lại, không sao chép nguyên văn. Nêu trải nghiệm/cơ chế/điểm nổi bật chỉ khi nguồn xác nhận. "+
     "KHÔNG suy đoán thể loại, đồ họa, chế độ chơi, cốt truyện, tính năng, công nghệ, đánh giá, giá, số lượng. "+
     "Không dùng câu rập khuôn, tán dương quá mức, danh sách, hashtag, tiêu đề, lời kêu gọi mua. "+
     "Nếu thiếu thông tin thì không thêm chi tiết. Chỉ trả về đoạn mô tả cuối cùng."},
    {role:"user",content:
     "Sản phẩm: "+tidy(offer.title,140)+"\nLoại: "+
     (offer.category==="ASSET"?"Tài nguyên cho nhà phát triển":"Trò chơi")+
     "\nThông tin từ cửa hàng chính thức (đã dịch):\n"+translated.slice(0,760)}
   ],
   temperature:0.2,max_tokens:230
  });
  const candidate=String(response?.response||response?.result?.response||"")
   .replace(/<think>[\s\S]*?<\/think>/g,"")
   .replace(/^\s*(?:Mô tả|Giới thiệu)\s*:\s*/i,"")
   .replace(/\s+/g," ").trim();
  return groundedEditorialCopy(candidate,translated);
 }catch(error){
  console.warn("Social editorial rewrite:",tidy(error.message,100));
  return "";
 }
}
/** Official first, translation second, grounded creative rewrite third.
 * Reuse cached copy so repeated hourly checks never incur duplicate AI work.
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
 let raw=meaningfulDescription(official)?tidy(official,800):"";
 if(!raw&&fetchDetails){
  try{
   const details=await officialDetails(offer);
   if(meaningfulDescription(details.description))raw=tidy(details.description,800);
  }catch(error){console.warn("Social source synopsis:",tidy(error.message,100))}
 }
 if(!raw&&meaningfulDescription(offer.description))raw=tidy(offer.description,800);
 if(!raw)return "";
 let translated="";
 if(vietnameseText(raw))translated=raw;
 else if(env?.AI&&typeof env.AI.run==="function"){
  try{
   const result=await env.AI.run(TRANSLATOR,{
    text:raw.slice(0,700),source_lang:sourceLanguage(raw),target_lang:"vi"
   });
   const candidate=tidy(result?.translated_text||result?.translation||"",700);
   if(vietnameseText(candidate))translated=candidate;
  }catch(error){console.warn("Social translation:",tidy(error.message,100))}
 }
 if(!translated)return "";
 const rewritten=await composeEditorial(offer,translated,env);
 const final=tidy(rewritten||translated,440);
 if(key&&kv){
  try{
   await kv.put(key,JSON.stringify({
    text:final,source:rewritten?"verified-editorial":"official-translation",
    at:new Date().toISOString()
   }),{expirationTtl:30*86400});
  }catch(error){console.warn("Social copy cache:",tidy(error.message,100))}
 }
 return final;
}
