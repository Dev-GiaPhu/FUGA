/** FG&UA V18 — offers.js */
import { tidy, norm, timestamp, normalizedSource } from "./base.js";
import { decodeEntities } from "./html.js";
import { httpsURL, validStoreURL } from "./urls.js";
import { priceNumber, validDiscountPair, verifiedOfferDeal } from "./pricing.js";

export function cleanProductTitle(value) {
  const input=decodeEntities(String(value || ""));
  if (/href\s*=|class\s*=|<\/?[a-z]|\/listings\/[0-9a-f-]{36}/i.test(input)) return "";
  const clean=tidy(input.replace(/\s+/g," "),160);
  return clean.length>2 ? clean : "";
}

export function normalizeOffer(raw) {
  if (!raw || !validStoreURL(raw.url, raw.source)) return null;
  if (!cleanProductTitle(raw.title)) return null;
  if (/\b(casino|betting|gambling|poker|adult only|nsfw|pornography|guns?|firearms?|rifles?|pistols?|shotguns?|ammunition|knives|switchblades?|weapons?)\b/i
      .test(String(raw.title||"")+" "+String(raw.kind||""))) return null;

  const asset = raw.asset === true || raw.category === "ASSET" ||
    raw.source === "UNITY" || raw.source === "FAB" ||
    /\b(game asset|unity asset|unreal asset|texture pack|sprite pack)\b/i.test(String(raw.kind||""));
  const category = asset ? "ASSET" : raw.category === "DEMO" ? "DEMO" :
    raw.category === "SALE" ? "SALE" : "FREE";
  const dealType = verifiedOfferDeal(raw, category);
  if (dealType === "UNKNOWN") return null;
  const oldPrice = tidy(raw.oldPrice,80);
  const price = tidy(raw.price,80);
  // Không hiển thị Sale thiếu giá hoặc giá 100% chưa có giá gốc thật.
  const couponZero=dealType==="SALE100" && !!raw.coupon && raw.priceAfterCoupon===0;
  if (["SALE","SALE100"].includes(dealType) &&
      !validDiscountPair(couponZero?"Miễn phí":price,oldPrice,
        dealType==="SALE100" ? 100 : (Number(raw.discount) ||
          Math.round((1-priceNumber(price)/priceNumber(oldPrice))*100)))) return null;
  return {
    id: tidy(raw.id,200), source:raw.source, category, dealType,
    asset, freePermanent:raw.freePermanent === true,
    platform:tidy(raw.platform || (raw.source === "FAB" ? "Fab" : raw.source === "UNITY" ? "Unity" : ""),50),
    title:cleanProductTitle(raw.title),url:raw.url,kind:tidy(raw.kind,80),
    description:tidy(raw.description||raw.summary||raw.shortDescription,440),
    image:httpsURL(raw.image),oldPrice,
    price:price || (dealType === "FREE" || dealType === "SALE100" ? "Miễn phí" :
      dealType === "COUPON" ? "Miễn phí với mã" : ""),
    discount:dealType === "SALE100" ? 100 : dealType === "FREE" ? 0 :
      dealType === "SALE" ? Math.max(1,Math.min(99,
        Number(raw.discount) || Math.round((1-priceNumber(price)/priceNumber(oldPrice))*100))) :
      Math.max(0,Math.min(100,Number(raw.discount)||0)),
    coupon:tidy(raw.coupon,50),
    priceAfterCoupon:raw.priceAfterCoupon===0 ? 0 : null,
    endsAt:String(raw.endsAt||""),
    firstSeen:String(raw.firstSeen||""),verifiedAt:String(raw.verifiedAt||""),
    checkedAt:String(raw.checkedAt||""),confidence:raw.confidence === "HIGH" ? "HIGH" : "REVIEW"
  };
}

export function uniqueOffers(items) {
  const map = new Map();

  for (const item of items || []) {
    const offer = normalizeOffer(item);

    if (!offer) continue;

    if (
      offer.endsAt &&
      timestamp(offer.endsAt) <= Date.now()
    ) {
      continue;
    }

    const key = offer.coupon && offer.source === "UNITY"
      ? ["UNITY_GIVEAWAY", offer.coupon.toUpperCase()].join("|")
      : [offer.category, offer.dealType, offer.source, norm(offer.title)].join("|");

    const old = map.get(key);

    if (!old) {
      map.set(key, offer);
      continue;
    }

    const quality = value =>
      (value.confidence === "HIGH" ? 100 : 0) +
      (value.image ? 20 : 0) +
      (value.oldPrice ? 8 : 0) +
      (value.endsAt ? 4 : 0);

    if (quality(offer) > quality(old)) {
      map.set(key, offer);
    }
  }

  return resolveConflictingOffers([...map.values()].sort(
    (a,b)=>timestamp(b.firstSeen)-timestamp(a.firstSeen)
  ));
}


/**
 * Prevent one verified storefront product appearing as both "FREE" and "SALE100".
 * A store + exact normalized title + product family is one listing.
 * Keep DEMO and ASSET distinct, and never borrow an unverified original price.
 */
export function resolveConflictingOffers(items) {
  const chosen=new Map();
  for(const offer of items||[]) {
    if(!offer)continue;
    const family=offer.asset===true||offer.category==="ASSET"?"ASSET":
      offer.dealType==="DEMO"||offer.category==="DEMO"?"DEMO":"GAME";
    const key=normalizedSource(offer.source)+"|"+family+"|"+norm(offer.title);
    const before=chosen.get(key);
    if(!before) { chosen.set(key,offer);continue; }
    const rank=item=>{
      const deal=item.dealType;
      if(deal==="SALE100"&&validDiscountPair(item.priceAfterCoupon===0?"Miễn phí":item.price,item.oldPrice,100))return 500;
      if(deal==="COUPON"&&item.coupon)return 450;
      if(deal==="SALE"&&validDiscountPair(item.price,item.oldPrice,item.discount))return 400;
      if(deal==="DEMO")return 300;
      if(deal==="FREE")return 200;
      return 0;
    };
    const beforeRank=rank(before),nextRank=rank(offer);
    const beforeQuality=(before.confidence==="HIGH"?30:0)+(before.image?10:0)+(before.description?5:0);
    const nextQuality=(offer.confidence==="HIGH"?30:0)+(offer.image?10:0)+(offer.description?5:0);
    const winner=nextRank>beforeRank||(nextRank===beforeRank&&nextQuality>beforeQuality)?offer:before;
    const loser=winner===offer?before:offer;
    // Only presentation metadata is shared; never copy prices / discount / expiry.
    chosen.set(key,{
      ...winner,
      image:winner.image||loser.image||"",
      description:winner.description||loser.description||""
    });
  }
  return [...chosen.values()];
}
