/* FG Assets Hub — independent Worker for fgassets.id.vn.
 * Map all homepage aliases to the same physical HTML asset.
 */
const plain=(message,status)=>new Response(message,{status,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const HOME="/ecosystem/index.html";
export function resolveAssetPath(path){
 if(path==="/"||path==="/index.html"||path==="/ecosystem"||path==="/ecosystem/"||path===HOME)return HOME;
 if(path==="/favicon.ico"||path==="/logo.png")return "/logo.png";
 // Reuse the public coffee configuration, identical to Free Games.
 if(path==="/donate/config.json"||path==="/donate/qr.png"||path==="/donate/coffee.css"||path==="/donate/coffee-widget.css"||path==="/js/donate.js"||path==="/js/coffee-dock.js"||path==="/js/theme-sync.js"||path==="/fg-design-system.css")return path;
 if(path.startsWith("/api/")||path==="/api")return null;
 if(/^\/ecosystem\/[A-Za-z0-9._/-]+\.(css|js|json|png|svg|ico|webp|jpg|jpeg)$/.test(path)&&!path.includes(".."))return path;
 return null;
}
export default {
 async fetch(request,env){
  if(request.method!=="GET"&&request.method!=="HEAD")return plain("Method not allowed",405);
  const url=new URL(request.url);
  const assetPath=resolveAssetPath(url.pathname);
  if(!assetPath)return plain("Not found",404);
  url.pathname=assetPath;
  return env.ASSETS.fetch(new Request(url.toString(),request));
 }
};