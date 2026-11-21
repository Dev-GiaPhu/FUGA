/* Theme preference before the stylesheet is applied. No inline scripts. */
(()=>{try{
  const saved=localStorage.getItem("fgua-theme");
  // Default FreeGames to its signature dark gaming look. Respect saved preference.
  const dark=saved!=="light";
  document.documentElement.dataset.theme=dark?"dark":"light";
  const meta=document.querySelector?.('meta[name="theme-color"]');
  meta?.setAttribute("content",dark?"#101114":"#f5f2ef");
}catch{document.documentElement.dataset.theme="dark"}})();

/* Select only the seasonal mouse cursor before first paint; keep site colors untouched. */
(()=>{try{
  const now=new Date();
  let month;
  try{
    month=Number(new Intl.DateTimeFormat("en-US",{
      timeZone:"Asia/Ho_Chi_Minh",month:"numeric"
    }).format(now));
  }catch{
    month=new Date(now.getTime()+7*3600000).getUTCMonth()+1;
  }
  const season=month>=2&&month<=4?"spring":
    month>=5&&month<=7?"summer":
    month>=8&&month<=10?"autumn":"winter";
  document.documentElement.dataset.season=season;
}catch{/* Keep native theme/cursor if date APIs are unavailable. */}})();
