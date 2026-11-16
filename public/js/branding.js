/* A missing public/logo.png keeps the FG. text mark visible. */
const logo=document.querySelector(".brand-logo");
if(logo){
  const update=()=>logo.classList.toggle("is-ready",logo.naturalWidth>0);
  logo.addEventListener("load",update);
  logo.addEventListener("error",()=>logo.classList.remove("is-ready"));
  if(logo.complete)update();
}
