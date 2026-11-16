/* Theme preference before the stylesheet is applied. No inline scripts. */
(()=>{try{
  const saved=localStorage.getItem("fgua-theme");
  const dark=saved==="dark"||(saved!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme=dark?"dark":"light";
}catch{document.documentElement.dataset.theme="light"}})();
