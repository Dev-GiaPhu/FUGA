/* Theme preference before the stylesheet is applied. No inline scripts. */
(()=>{try{
  const saved=localStorage.getItem("fgua-theme");
  // Default FreeGames to its signature dark gaming look. Respect saved preference.
  const dark=saved!=="light";
  document.documentElement.dataset.theme=dark?"dark":"light";
}catch{document.documentElement.dataset.theme="dark"}})();
