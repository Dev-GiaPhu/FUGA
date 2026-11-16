/** FG&UA V18 — cards.js */
import { CONFIG } from "../config.js";
import { findCover, steamCover } from "../images.js";
import { dateVN, imageHostAllowed, sourceName, tidy } from "../utils.js";
import { messengerSend, messengerText } from "./api.js";
import { menuButtons } from "./menu.js";

export function messengerOfferElement(item, image) {
  const shop = sourceName(item.source);
  const isSale = item.category === "SALE" || ["SALE","SALE100"].includes(item.dealType);
  const isDemo = item.category === "DEMO";
  const parts = ["🏬 " + shop];
  if (isSale) parts.push("🏷️ -" + item.discount + "% · " + item.oldPrice + " → " + item.price);
  else if (isDemo) parts.push("🎮 Bản chơi thử miễn phí");
  else if (item.dealType === "COUPON") parts.push("🎟️ Mã: " + item.coupon);
  else parts.push("🎁 " + (item.price || "Miễn phí"));
  const description=tidy(item.description,130);
  if(description)parts.push("📝 "+description);
  if (item.endsAt) parts.push("⏰ " + dateVN(item.endsAt));
  const element = {
    title: item.title.slice(0, 80),
    subtitle: description
      ? (parts.filter(part=>!part.startsWith("📝 ")).join(" | ").slice(0,45)
        +" · 📝 "+description.slice(0,25)).slice(0,80)
      : parts.join(" | ").slice(0,80),
    buttons: [
      {type: "web_url", title: isSale ? "Xem giá ưu đãi" : isDemo ? "Chơi thử" : "Nhận ưu đãi", url: item.url},
      {type: "web_url", title: "Khám phá FreeGames", url: (()=>{
        const site=new URL(CONFIG.SITE_URL);
        const deal=["SALE","FREE","SALE100","COUPON"].includes(item.dealType)
          ?(item.dealType==="COUPON"?"SALE100":item.dealType):"ALL";
        if(deal!=="ALL")site.searchParams.set("category",deal);
        if(item.asset||item.category==="ASSET")site.searchParams.set("type","ASSET");
        else if(isDemo)site.searchParams.set("type","DEMO");
        return site.href;
      })()}
    ]
  };
  if (image && imageHostAllowed(image, item.source)) element.image_url = image;
  return element;
}

export async function messengerSendOfferCards(psid, offers, env, state, mode = "RESPONSE") {
  if (!offers.length) return messengerText(psid, "📭 Hiện chưa có ưu đãi phù hợp.", env, menuButtons(state));
  const items = offers.slice(0, 10);
  const images = await Promise.all(items.map(async offer => {
    if (offer.image && imageHostAllowed(offer.image, offer.source)) return offer.image;
    try { return await findCover(offer); } catch { return steamCover(offer); }
  }));
  const elements = items.map((item, i) => messengerOfferElement(item, images[i]));
  try {
    return await messengerSend(psid, {
      attachment: { type: "template", payload: {
        template_type: "generic", image_aspect_ratio: "horizontal", elements
      }},
      quick_replies: menuButtons(state)
    }, env, mode);
  } catch (error) {
    console.warn("Messenger rich cards:", tidy(error.message));
    const lines = items.map(item => [
      "🎮 " + item.title, "🏬 " + sourceName(item.source),
      "🏷️ " + item.price, item.description?"📝 "+tidy(item.description,160):"",
      item.endsAt ? "⏰ " + dateVN(item.endsAt) : "",
      "🔗 " + item.url
    ].filter(Boolean).join("\n"));
    return messengerSend(psid, {
      text: lines.join("\n\n").slice(0, 1900),
      quick_replies: menuButtons(state)
    }, env, mode);
  }
}
