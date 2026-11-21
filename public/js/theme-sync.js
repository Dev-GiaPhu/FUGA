/* FG Assets cross-subdomain appearance.
 * Stores only "light" or "dark" as a non-sensitive preference.
 * Uses a same-site cookie for fgassets.id.vn and its subdomains, plus
 * existing localStorage keys for backward compatibility and workers.dev.
 * Run before stylesheets to avoid a mismatched first paint.
 */
(function(){
 "use strict";
 var ROOT=document.documentElement;
 var COOKIE="fg_ecosystem_theme";
 var KEYS=["fgua-theme","fg-idea-forge-theme","fg-hub-theme"];
 function valid(v){return v==="dark"||v==="light"?v:null}
 function fromCookie(){
  try{
   var fields=document.cookie.split("; ");
   for(var i=0;i<fields.length;i++){
    var field=fields[i],start=COOKIE+"=";
    if(field.indexOf(start)===0)return valid(decodeURIComponent(field.slice(start.length)));
   }
  }catch(e){}
  return null;
 }
 function fromStorage(){
  for(var i=0;i<KEYS.length;i++){
   try{
    var v=valid(localStorage.getItem(KEYS[i]));
    if(v)return v;
   }catch(e){}
  }
  return null;
 }
 function save(theme){
  var mode=valid(theme);
  if(!mode)return;
  ROOT.dataset.theme=mode;
  try{localStorage.setItem("fg-ecosystem-theme",mode)}catch(e){}
  try{
   var cookie=COOKIE+"="+mode+"; Path=/; Max-Age=31536000; SameSite=Lax";
   if(location.protocol==="https:")cookie+="; Secure";
   if(/(^|\.)fgassets\.id\.vn$/i.test(location.hostname))cookie+="; Domain=fgassets.id.vn";
   document.cookie=cookie;
  }catch(e){}
 }
 var initial=fromCookie()||fromStorage();
 if(!initial){try{initial=valid(localStorage.getItem("fg-ecosystem-theme"))}catch(e){}}
 initial=initial||"light";
 ROOT.dataset.theme=initial;
 window.FGEcosystemTheme=Object.freeze({read:function(){return fromCookie()||valid(ROOT.dataset.theme)||"light"},save:save});
})();
