/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { CONFIG } from "./config.js";
import { heroBannerResponse, imageProxy, productPoster, detailsEndpoint, coverEndpoint } from "./images.js";
import { json, tidy, timestamp } from "./utils.js";
import { catalogKV, readSnapshot, writeSnapshot, refreshStore, catalogStatus, getCatalog, getCatalogPage } from "./catalog.js";
import { messengerWebhook } from "./messenger.js";
import { publishOffer, localCalendarParts, publishNextFreeHourly, publishWeeklyAutomatic, pagePostStatus, weeklyDigest, markExpired, sendNotifications, migrateLegacyPagePosts } from "./facebook.js";
import { verifyMessenger, internalAuth } from "./security.js";
import { gameAssetsRoute, cleanupExpiredGameAssetRecords } from "./game-assets.js";
import { platformRoute, cleanupPlatformRecords } from "./platform.js";
import { PLATFORM_VERSION } from "./platform-version.js";
import { APP_VERSION } from "./version.js";
import { siteHTML } from "./website/render.js";

const GAME_ASSET_ORIGIN = "https://assets.fgassets.id.vn";
const GAME_ASSET_VERSION = `1.${String(APP_VERSION).split(".").at(-1) || "0"}`;

async function visibleGameAssetCatalogResponse(request, env) {
  const response = await gameAssetsRoute(new Request(GAME_ASSET_ORIGIN + "/api/game-assets/catalog", { method: "GET" }), env);
  if (request.method !== "HEAD") return response;
  return new Response(null, { status: response.status, statusText: response.statusText, headers: response.headers });
}

export default {
  async scheduled(controller, env, ctx) {
    const cron = controller.cron;
    const planned = new Date(controller.scheduledTime || Date.now());
    if (cron === '0 5,11,17,23 * * *') {
      // UTC 17,23,05,11 = Vietnam 00:00,06:00,12:00,18:00.
      // Dispatch all six sources at minute 00. Individual queue messages run
      // in separate invocations to preserve Cloudflare Free's subrequest budget.
      const slot=planned.toISOString();
      if(!env.FG_REFRESH_QUEUE?.sendBatch){
        console.error("Catalog queue binding unavailable",slot);
        return;
      }
      await env.FG_REFRESH_QUEUE.sendBatch(
        CONFIG.SOURCES.map(source=>({body:{source,slot}}))
      );
      console.log("Six source refresh jobs queued",slot);
      return;
    }
    if (cron === '7,22,37,52 * * * *') {
      // Purge D1 records whose request or temporary access lifetime has ended.
      try {
        const removed = await cleanupExpiredGameAssetRecords(env);
        if (removed) console.log("Expired game asset records removed:", removed);
      } catch(error) {
        console.warn("Expired game asset cleanup:", tidy(error.message,130));
      }
      try {
        const removed = await cleanupPlatformRecords(env);
        if (removed) console.log("Expired account records removed:", removed);
      } catch(error) {
        console.warn("Account record cleanup:", tidy(error.message,130));
      }
      // Repair only existing FreeGames Page posts, bounded per run.
      // This does not create Facebook posts and does not touch the hourly throttle.
      try {
        console.log("Legacy Vietnamese posts:",JSON.stringify(
          await migrateLegacyPagePosts(env,{maxEdits:8})));
      } catch(error) {
        console.warn("Legacy Vietnamese migration:",tidy(error.message,130));
      }
      return;
    }
    if (cron === '0 * * * *') {
      // Sunday 18:05 and 19:05 VN reserve the hourly slot for the weekly digest.
      // Never publish on Worker deploy or ordinary HTTP requests.
      const local = localCalendarParts(planned);
      if (local.weekday === 0 && (local.hour === 18 || local.hour === 19)) {
        console.log('Hourly Facebook: reserved for weekly digest');
        return;
      }
      try {console.log('Hourly Facebook:',JSON.stringify(await publishNextFreeHourly(env,ctx)));}
      catch(error){console.error('Hourly Facebook error:',tidy(error.message));}
      return;
    }
    if (cron === '5 11 * * 1' || cron === '5 12 * * 1') {
      try {console.log('Weekly Facebook:',JSON.stringify(await publishWeeklyAutomatic(env,
        cron === '5 11 * * 1' ? 'asset' : 'games')));}
      catch(error){console.error('Weekly Facebook error:',tidy(error.message));}
    }
  },

  async queue(batch, env, ctx) {
    if(batch.queue!=="freegames-catalog-refresh")return;
    for(const message of batch.messages){
      const data=message.body||{};
      const source=String(data.source||"").toUpperCase();
      const slot=String(data.slot||"");
      const ms=timestamp(slot),now=Date.now();
      const scheduledDate=ms?new Date(ms):null;
      const validSlot=scheduledDate&&scheduledDate.getUTCMinutes()===0&&
        [5,11,17,23].includes(scheduledDate.getUTCHours());
      if(!CONFIG.SOURCES.includes(source)||!validSlot||ms>now+60000||
         now-ms>=6*3600000){
        console.warn("Invalid or expired catalog job",source,slot);
        message.ack();continue;
      }
      try{
        const previous=await readSnapshot(env,source);
        if(timestamp(previous?.lastScheduledSlot)>=ms){
          message.ack();continue;
        }
        const result=await refreshStore(env,source,{force:true,scheduled:true,slot});
        if(result.state==="stale"||result.state==="unavailable")
          throw new Error("No verified feed completed for "+source);
        console.log("Catalog scan",source,"scheduled",slot,
          "finished",new Date().toISOString(),
          "count",result.offers?.length||0,"state",result.state);
        message.ack();
      }catch(error){
        console.error("Retry catalog scan",source,slot,tidy(error.message,130));
        message.retry({delaySeconds:60});
      }
    }
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const path = url.pathname;

    if (path === "/api/platform" || path.startsWith("/api/platform/")) {
      return platformRoute(request, env, ctx);
    }

    if (url.hostname === "accounts.fgassets.id.vn") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405, headers: { "Allow": "GET, HEAD, OPTIONS, POST" } });
      }
      const accountMap = {
        "/": "/account/index.html",
        "/index.html": "/account/index.html",
        "/quanli": "/account/index.html",
        "/quanli/": "/account/index.html",
        "/app.css": "/account/app.css",
        "/app.js": "/account/app.js",
        "/logo.png": "/logo.png"
      };
      if (path === "/catalog.json") {
        return visibleGameAssetCatalogResponse(request, env);
      }
      const accountPath = accountMap[path];
      if (!accountPath) return new Response("Không tìm thấy trang.", { status: 404 });
      const asset = await env.ASSETS.fetch(new Request(new URL(accountPath, url.origin), { method: request.method }));
      if (!asset.ok) return asset;
      const headers = new Headers(asset.headers);
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("Referrer-Policy", "no-referrer");
      if (accountPath.endsWith(".html")) {
        const body = (await asset.text()).replaceAll("__FG_ACCOUNT_VERSION__", PLATFORM_VERSION);
        headers.set("Cache-Control", "no-store");
        headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' https: data:; font-src 'self' https://fonts.gstatic.com; base-uri 'none'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests");
        headers.set("X-Frame-Options", "DENY");
        headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        return new Response(request.method === "HEAD" ? null : body, { status: asset.status, statusText: asset.statusText, headers });
      }
      headers.set("Cache-Control", "no-cache, max-age=0, must-revalidate");
      return new Response(request.method === "HEAD" ? null : asset.body, { status: asset.status, statusText: asset.statusText, headers });
    }

    if (path === "/api/game-assets" || path.startsWith("/api/game-assets/")) {
      return gameAssetsRoute(request, env);
    }

    if (url.hostname === "assets.fgassets.id.vn") {
      if (path === "/game-assets" || path === "/game-assets/") return Response.redirect(GAME_ASSET_ORIGIN + "/", 308);
      if (path === "/game-assets/admin" || path === "/game-assets/admin/") return Response.redirect(GAME_ASSET_ORIGIN + "/quanli", 308);
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
      }
      if (path === "/catalog.json") {
        return visibleGameAssetCatalogResponse(request, env);
      }
      const assetMap = {
        "/": "/game-assets/index.html",
        "/index.html": "/game-assets/index.html",
        "/quanli": "/game-assets/index.html",
        "/quanli/": "/game-assets/index.html",
        "/email-preview": "/game-assets/email-preview.html",
        "/email-preview.html": "/game-assets/email-preview.html",
        "/app.css": "/game-assets/app.css",
        "/app.js": "/game-assets/app.js",
        "/game-assets-cover.webp": "/game-assets/game-assets-cover.webp",
        "/game-assets-cover-hero-v2.webp": "/game-assets-cover-hero-v2.webp",
        "/game-assets-hero.webp": "/game-assets/game-assets-hero.webp"
      };
      const assetPath = assetMap[path];
      if (assetPath) {
        const asset = await env.ASSETS.fetch(new Request(new URL(assetPath, url.origin), { method: request.method }));
        if (!asset.ok) return asset;
        const headers = new Headers(asset.headers);
        headers.delete("Content-Length");
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("Referrer-Policy", "no-referrer");
        let body = asset.body;
        if (assetPath.endsWith(".html")) {
          body = (await asset.text()).replaceAll("__FG_ASSET_VERSION__", GAME_ASSET_VERSION);
          headers.set("Cache-Control", "no-store");
          headers.set("Content-Security-Policy",
            "default-src 'self'; " +
            "style-src 'self' " + (assetPath === "/game-assets/email-preview.html" ? "'unsafe-inline' " : "") + "https://fonts.googleapis.com; " +
            "font-src 'self' https://fonts.gstatic.com; " +
            "script-src 'self'; " +
            "connect-src 'self' https://accounts.fgassets.id.vn; " +
            "img-src 'self' https: data:; " +
            "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com; " +
            "media-src 'self' https://assetstore.unity.com https://marketplace.unity.com https://assetstorev1-prd-cdn.unity3d.com https://itch.io https://*.itch.io https://*.itch.zone https://syntystore.com https://www.syntystore.com https://cdn.shopify.com https://fab.com https://www.fab.com https://*.fab.com https://video.wixstatic.com; " +
            "base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests");
          headers.set("X-Frame-Options", "DENY");
          headers.set("Cross-Origin-Opener-Policy", "same-origin");
          headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        } else {
          headers.set("Cache-Control", assetPath.endsWith(".json") ? "public, max-age=300" : "no-cache, max-age=0, must-revalidate");
        }
        return new Response(request.method === "HEAD" ? null : body, { status: asset.status, statusText: asset.statusText, headers });
      }
      const sharedAsset = path === "/logo.png" || /^\/(?:css\/[a-z0-9_-]+\.css|js\/[a-z0-9_-]+\.js|donate\/(?:coffee(?:-widget)?\.css|config\.json|qr\.(?:png|jpe?g|webp)))$/i.test(path);
      if (!sharedAsset) return new Response("Not found", { status: 404 });
    }

    if (path === "/game-assets" || path.startsWith("/game-assets/")) {
      const target = /\/admin\/?$/.test(path) ? "/quanli" : "/";
      return Response.redirect(GAME_ASSET_ORIGIN + target + url.search, 308);
    }

    if (request.method === "GET" && /^\/banner\/[123]$/.test(path)) {
      // Compatibility with old Messenger banner URLs.
      return env.ASSETS.fetch(new URL(path + ".png", url.origin).href);
    }

    if (request.method === "GET" && (path === "/app.css" || path === "/app.js" || path === "/logo.png" ||
        /^\/banner\/[123]\.png$/.test(path) ||
        /^\/brands\/(?:steam|epic|gog|itch|unity|fab|fab-official)\.svg$/.test(path) ||
        /^\/cursors\/(?:optimized\/)?(?:spring|summer|autumn|winter)(?:-pointer)?\.png$/.test(path) ||
        /^\/donate\/(?:config\.json|coffee(?:-widget)?\.css|qr\.(?:png|jpe?g|webp))$/i.test(path) ||
        /^\/(?:css\/[a-z0-9_-]+\.css|js\/[a-z0-9_-]+\.js)$/i.test(path))) {
      const asset=await env.ASSETS.fetch(request);
      // Module imports have stable paths. Revalidation avoids a new HTML
      // version accidentally importing obsolete catalog.js or render.js.
      if((/\.(?:js|css)$/i.test(path)||path.startsWith("/donate/")||path.startsWith("/cursors/"))&&asset.ok){
        const headers=new Headers(asset.headers);
        headers.set("Cache-Control","no-cache, max-age=0, must-revalidate");
        return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
      }
      return asset;
    }

    if (
      path === "/health" &&
      request.method === "GET"
    ) {
      return json({
        ok: true,
        version: CONFIG.VERSION,
        // Never publish configuration state, secret presence or binding names.
        service:"FreeGames"
      });
    }

    if(path==="/api/catalog-status"&&request.method==="GET"){
      const status=await catalogStatus(env);
      return json({ok:true,version:CONFIG.VERSION,readyStores:status.readyStores,
        sources:status.sources.map(x=>({
          source:x.source,ready:x.ready,count:x.count,updatedAt:x.updatedAt,
          scheduledSlot:x.lastScheduledSlot||""
        }))});
    
    }
    if(path==="/api/facebook-status"&&request.method==="GET"){
      if(!internalAuth(request,env.BRIDGE_SECRET))return json({ok:false,error:"Unauthorized"},401);
      return json(await pagePostStatus(env));
    }
    if(path==="/api/refresh"&&request.method==="POST"){
      const origin=request.headers.get("Origin");
      if(!origin||origin!==url.origin)return json({ok:false,error:"Yêu cầu không hợp lệ"},403);
      const refreshKey=request.headers.get('X-FG-Refresh-Key') || '';
      if (!env.ADMIN_REFRESH_KEY || refreshKey !== env.ADMIN_REFRESH_KEY)
        return json({ok:false,error:'Cần mã quản trị cập nhật nguồn'},403);
      const source=String(url.searchParams.get("source")||"").toUpperCase();
      if(!CONFIG.SOURCES.includes(source))return json({ok:false,error:"Nguồn không hợp lệ"},400);
      try{
        const last=await readSnapshot(env,source);
        const cooldown=last?.manualRefreshAt && Date.now()-timestamp(last.manualRefreshAt)<2*60*1000;
        const data=cooldown?{...last,skipped:"cooldown"}:await refreshStore(env,source,{force:true});
        if(!cooldown){
          const updated={...data,manualRefreshAt:new Date().toISOString()};
          await writeSnapshot(env,source,updated);
        }
        return json({ok:true,source,skipped:data.skipped||"",state:data.state,
          count:data.offers.length,updatedAt:data.lastSuccessAt});
      }catch(error){
        console.warn("Admin refresh:",tidy(error.message,100));
        return json({ok:false,error:"Nguồn đang tạm thời không khả dụng"},503);
      }
    }

    if (path === "/api/catalog-page" && request.method === "GET") {
      const category = (url.searchParams.get('category') || 'ALL').toUpperCase();
      const source = (url.searchParams.get('source') || 'ALL').toUpperCase();
      const productType = (url.searchParams.get('productType') || 'ALL').toUpperCase();
      if (!CONFIG.CATEGORIES.includes(category) || !['ALL',...CONFIG.SOURCES].includes(source) ||
          !['ALL','GAME','DEMO','ASSET'].includes(productType)) return json({ok:false,error:'Bộ lọc không hợp lệ'},400);
      try {
        const result=await getCatalogPage(env, {
          category, source, productType,
          search:url.searchParams.get('q') || '',
          sort:url.searchParams.get('sort') || 'latest',
          page:Number(url.searchParams.get('page') || 1),
          pageSize:20,
          highOnly:url.searchParams.get('verified') === '1',
          endingOnly:url.searchParams.get('ending') === '1'
        });
        // The public catalog contains offers and availability only; crawler
        // exceptions, feed health and source diagnostics are private.
        const {warnings,sourcesStatus,...publicPage}=result;
        return json(publicPage);
      } catch (error) {
        console.error('Page catalog:',error);
        return json({ok:false,error:'Không thể đọc danh mục đã lưu'},503);
      }
    }

    if (
      path === "/api/offers" &&
      request.method === "GET"
    ) {
      let category = String(
        url.searchParams.get("category") ||
        "ALL"
      ).toUpperCase();

      let source = String(
        url.searchParams.get("source") ||
        "ALL"
      ).toUpperCase();

      if (source === "GAMES") {
        source = "ALL";

        if (category === "ALL") {
          category = "FREE";
        }
      }

      if (
        !CONFIG.CATEGORIES.includes(category) ||
        ![
          "ALL",
          ...CONFIG.SOURCES
        ].includes(source)
      ) {
        return json(
          {
            ok: false,
            error: "Invalid filter"
          },
          400
        );
      }

      const limit = Math.min(
        900,
        Math.max(
          1,
          Number(
            url.searchParams.get("limit")
          ) || 600
        )
      );

      try {
        const data = await getCatalog(
          env,
          {
            category,
            source,
            limit,
            ctx
          }
        );

        return json({
          ok: true,
          offers: data.offers,
          updatedAt: data.updatedAt,
          readAt:
            new Date().toISOString(),
          cached: data.cached,
          pendingSources: data.pendingSources
        });
      } catch (error) {
        console.error(
          "Catalog:",
          error
        );

        return json(
          {
            ok: false,
            error:
              "Catalog temporarily unavailable"
          },
          503
        );
      }
    }

    if (
      path === "/api/image" &&
      request.method === "GET"
    ) {
      return imageProxy(
        request,
        ctx
      );
    }

    if (
      path === "/api/poster" &&
      request.method === "GET"
    ) {
      return productPoster(
        request,
        ctx
      );
    }

    if (
      path === "/api/details" &&
      request.method === "GET"
    ) {
      return detailsEndpoint(
        request,
        ctx
      );
    }

    if (
      path === "/api/cover" &&
      request.method === "GET"
    ) {
      return coverEndpoint(
        request,
        ctx
      );
    }

    if (
      path === "/" &&
      request.method === "GET" &&
      url.searchParams.has("hub.mode")
    ) {
      const valid =
        env.VERIFY_TOKEN &&
        url.searchParams.get("hub.mode") ===
          "subscribe" &&
        url.searchParams.get(
          "hub.verify_token"
        ) === env.VERIFY_TOKEN;

      return valid
        ? new Response(
            url.searchParams.get(
              "hub.challenge"
            ) || ""
          )
        : new Response(
            "Forbidden",
            { status: 403 }
          );
    }

    if (
      path === "/" &&
      request.method === "GET"
    ) {
      return new Response(
        siteHTML(),
        {
          headers: {
            "Content-Type":
              "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Content-Type-Options":
              "nosniff",
            "Content-Security-Policy":
              "default-src 'none'; " +
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
              "font-src 'self' https://fonts.gstatic.com; " +
              "script-src 'self'; " +
              "connect-src 'self'; " +
              "img-src 'self' https: data:; " +
              "base-uri 'none'; " +
              "form-action 'none'; " +
              "frame-ancestors 'none'; " +
              "object-src 'none'; upgrade-insecure-requests",
            "Referrer-Policy":"no-referrer",
            "X-Frame-Options":"DENY",
            "Strict-Transport-Security":"max-age=31536000",
            "Cross-Origin-Opener-Policy":"same-origin",
            "Permissions-Policy":"camera=(), microphone=(), geolocation=()"
          }
        }
      );
    }

    if (path.startsWith("/internal/")) {
      if (
        request.method !== "POST" ||
        !internalAuth(
          request,
          env.BRIDGE_SECRET
        )
      ) {
        return json(
          {
            ok: false,
            error: "Unauthorized"
          },
          401
        );
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return json(
          {
            ok: false,
            error: "Invalid JSON"
          },
          400
        );
      }

      if(path==="/internal/catalog-status"){
        // Explicitly authenticated diagnostics; these never appear in F12
        // for a visitor opening the website or public catalog endpoints.
        return json(await catalogStatus(env));
      }
      if(path==="/internal/catalog-refresh"){
        const source=String(body.source||"").toUpperCase();
        if(!CONFIG.SOURCES.includes(source))return json({ok:false,error:"Invalid source"},400);
        try{
          const data=await refreshStore(env,source,{force:body.force===true});
          return json({ok:true,source,state:data.state,count:data.offers.length,errors:data.errors});
        }catch(error){return json({ok:false,error:tidy(error.message)},503)}
      }

      if(path==="/internal/facebook-repair"){
        // Authenticated one-off retry, edits existing Page posts only; no new posts.
        return json(await migrateLegacyPagePosts(env,{
          maxEdits:Math.min(15,Math.max(1,Number(body.maxEdits)||8)),
          force:body.force===true
        }));
      }

      if (path === "/internal/notify") {
        return sendNotifications(
          body,
          env
        );
      }

      if (path === "/internal/page-post") {
        if (body.manual !== true) {
          return json({ok: true, posted: false, skipped: true, reason: "hourly-queue"});
        }
        return json(
          await publishOffer(
            body.offer,
            env,
            {
              published: true
            }
          )
        );
      }

      if (
        path ===
        "/internal/page-post-category"
      ) {
        if (body.manual !== true) {
          return json({ok: true, posted: false, skipped: true, reason: "hourly-queue"});
        }
        const category = String(
          body.category || ""
        ).toUpperCase();

        if (
          !["SALE", "DEMO"].includes(category)
        ) {
          return json(
            {
              ok: false,
              error: "Invalid category"
            },
            400
          );
        }

        const data = await getCatalog(
          env,
          {
            category,
            source: "STEAM",
            limit: 15
          }
        );

        if (!data.offers.length) {
          return json({
            ok: true,
            posted: false,
            error: "No verified products"
          });
        }

        return json(
          await publishOffer(
            data.offers[0],
            env,
            {
              published: true
            }
          )
        );
      }

      if (
        path ===
        "/internal/page-expired"
      ) {
        return markExpired(
          body,
          env
        );
      }

      if (path === "/internal/page-weekly") {
        // Old Google Apps Script compatibility. Automatic weekly jobs use Cron only;
        // explicit admin requests can still use the historical weeklyDigest().
        if (body.manual === true) return json(await weeklyDigest(body,env));
        return json({ok:true,posted:false,skipped:true,reason:"scheduled-weekly-cron"});
      }
      if (path === "/internal/digest") {
        return json(await publishWeeklyAutomatic(env,"games"));
      }

      return json(
        {
          ok: false,
          error: "Not found"
        },
        404
      );
    }

    if (
      path !== "/" ||
      request.method !== "POST"
    ) {
      return new Response(
        "Not found",
        {
          status: 404
        }
      );
    }

    const raw =
      await request.arrayBuffer();

    const valid =
      await verifyMessenger(
        raw,
        request.headers.get(
          "X-Hub-Signature-256"
        ),
        env.APP_SECRET
      );

    if (!valid) {
      return new Response(
        "Invalid signature",
        {
          status: 403
        }
      );
    }

    let data;

    try {
      data = JSON.parse(
        new TextDecoder().decode(raw)
      );
    } catch {
      return new Response(
        "Invalid JSON",
        {
          status: 400
        }
      );
    }

    if (data.object !== "page") {
      return new Response(
        "Unsupported",
        {
          status: 404
        }
      );
    }

    ctx.waitUntil(
      messengerWebhook(
        data,
        env
      )
    );

    return new Response(
      "EVENT_RECEIVED"
    );
  }
};
