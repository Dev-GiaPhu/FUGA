/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { CONFIG } from "./config.js";
import { heroBannerResponse, imageProxy, productPoster, detailsEndpoint, coverEndpoint } from "./images.js";
import { json, tidy, timestamp } from "./utils.js";
import { catalogKV, readSnapshot, writeSnapshot, refreshStore, catalogStatus, getCatalog, getCatalogPage } from "./catalog.js";
import { messengerWebhook } from "./messenger.js";
import { publishOffer, localCalendarParts, publishNextFreeHourly, publishWeeklyAutomatic, pagePostStatus, weeklyDigest, markExpired, sendNotifications, migrateLegacyPagePosts } from "./facebook.js";
import { verifyMessenger, internalAuth } from "./security.js";
import { siteHTML } from "./website/render.js";

export default {
  async scheduled(controller, env, ctx) {
    const cron = controller.cron;
    const planned = new Date(controller.scheduledTime || Date.now());
    if (cron === '0,2,4,6,8,10 5,8,17,23 * * *') {
      // UTC 17/23/05/08 = Vietnam 00/06/12/15. Each of the four
      // fixed daily windows refreshes all six sources, staggered by 2 min:
      // this keeps each source in a separate Worker invocation to respect
      // Cloudflare Free plan's subrequest and CPU limits.
      const minuteOffsets=[0,2,4,6,8,10];
      const sourceOrder=["EPIC","STEAM","GOG","ITCH","UNITY","FAB"];
      const index=minuteOffsets.indexOf(planned.getUTCMinutes());
      const source=sourceOrder[index];
      if(!source)return;
      try{
        // Force the fixed scan regardless of any previous manual refresh.
        // Manual updates cannot shift, skip, or reset this clock schedule.
        const result=await refreshStore(env,source,{force:true,scheduled:true});
        console.log("Fixed Vietnam-time catalog refresh:",
          source,result.state,result.offers?.length||0,planned.toISOString());
      }catch(error){
        console.warn("Fixed catalog source error:",source,tidy(error.message,150));
      }
      return;
    }
    if (cron === '7,22,37,52 * * * *') {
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

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const path = url.pathname;

    if (request.method === "GET" && /^\/banner\/[123]$/.test(path)) {
      // Compatibility with old Messenger banner URLs.
      return env.ASSETS.fetch(new URL(path + ".png", url.origin).href);
    }

    if (request.method === "GET" && (path === "/app.css" || path === "/app.js" || path === "/logo.png" ||
        /^\/banner\/[123]\.png$/.test(path) ||
        /^\/brands\/(?:steam|epic|gog|itch|unity|fab|fab-official)\.svg$/.test(path) ||
        /^\/cursors\/(?:optimized\/)?(?:spring|summer|autumn|winter)(?:-pointer)?\.png$/.test(path) ||
        /^\/donate\/(?:config\.json|qr\.(?:png|jpe?g|webp))$/i.test(path) ||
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
          source:x.source,ready:x.ready,count:x.count,updatedAt:x.updatedAt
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
              "style-src 'self' 'unsafe-inline'; " +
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
