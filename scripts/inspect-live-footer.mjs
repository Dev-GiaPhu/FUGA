const base="https://free-games-messenger.robloxphu113.workers.dev";
const u=await fetch(base+"/health",{headers:{"Cache-Control":"no-cache"}}).then(r=>r.json());
for(const query of ["","?v=fgua-diagnostic-"+Date.now()]){
 const response=await fetch(base+"/"+query,{headers:{"Cache-Control":"no-cache"}});
 const html=await response.text();
 const i=html.indexOf("footer-version");
 console.log(JSON.stringify({url:response.url,status:response.status,length:html.length,
  healthVersion:u.version,footer:html.slice(i-80,i+150),containsVersion:html.includes("V"+u.version),
  allVersions:[...html.matchAll(/V\d{2}\.\d{1,3}/g)].slice(0,10).map(x=>x[0]),
  script:html.match(/<script type="module"[^>]+>/)?.[0],
  cacheControl:response.headers.get("cache-control")
 }));
}
