/* Screenshot-accurate A4 PDF from the SAME .gdd-sheet elements shown in Studio.
 * A browser's native print adds its own date/time and about:blank headers,
 * which JavaScript cannot suppress. Export a real PDF instead.
 */
/* Retry loading local vendor libraries if an older cached page was opened.
 * These same files are now included in every Cloudflare deployment.
 */
const pdfVendor=[
 {name:"html2canvas",url:"/vendor/html2canvas.min.js",ready:()=>typeof globalThis.html2canvas==="function"},
 {name:"jsPDF",url:"/vendor/jspdf.umd.min.js",ready:()=>typeof globalThis.jspdf?.jsPDF==="function"}
];
let loadingVendors=null;
export async function ensureGddPdfLibraries(doc=typeof document!=="undefined"?document:null){
 if(pdfVendor.every(v=>v.ready()))return true;
 if(!doc)throw Error("Không có trình duyệt để nạp thư viện PDF.");
 if(loadingVendors)return loadingVendors;
 loadingVendors=(async()=>{
  for(const vendor of pdfVendor){
   if(vendor.ready())continue;
   await new Promise((resolve,reject)=>{
    const script=doc.createElement("script");
    script.src=vendor.url;
    script.async=true;
    script.onload=()=>vendor.ready()?resolve():reject(Error("Thư viện "+vendor.name+" tải nhưng không khởi tạo."));
    script.onerror=()=>reject(Error("Không tải được thư viện "+vendor.name+" tại "+vendor.url+"."));
    doc.head.appendChild(script);
   });
  }
  return true;
 })();
 try{return await loadingVendors}
 finally{loadingVendors=null}
}
export async function createGddPDF(pagesRoot,{
  rasterize=globalThis.html2canvas,
  PDF=globalThis.jspdf?.jsPDF,
  onProgress=()=>{}
}={}){
 if(typeof rasterize!=="function"||typeof PDF!=="function")
  throw Error("Thiếu thư viện xuất PDF. Hãy tải lại trang và thử lại.");
 const pages=[...pagesRoot.querySelectorAll(".gdd-sheet")];
 if(!pages.length)throw Error("GDD chưa có trang để xuất.");
 try{await pagesRoot.ownerDocument.fonts?.ready}catch{}
 // Wait until images actually decode before capturing the A4 sheets.
 for(const image of pagesRoot.querySelectorAll("img")){
  try{await image.decode?.()}catch{}
 }
 const doc=new PDF({orientation:"portrait",unit:"mm",format:"a4",compress:true});
 for(let i=0;i<pages.length;i++){
  const page=pages[i];
  const zoom=page.style.zoom;
  const logo=page.querySelector?.(".gdd-cover-logo");
  const logoStyle=logo?.getAttribute?.("style");
  if(logo?.naturalWidth&&logo?.naturalHeight){
   const ratio=logo.naturalWidth/logo.naturalHeight;
   const maxW=Math.max(25,Math.min(85,Number(logo.dataset.gddLogoWidth)||56));
   const maxH=55;
   logo.style.width=Math.min(maxW,maxH*ratio)+"mm";
   logo.style.height=Math.min(maxH,maxW/ratio)+"mm";
   logo.style.objectFit="contain";
  }
  page.style.zoom="1";
  try{
   onProgress({page:i+1,total:pages.length});
   const canvas=await rasterize(page,{
    backgroundColor:"#faf9f6",scale:1.7,logging:false,useCORS:true,
    imageTimeout:12000,scrollX:0,scrollY:0
   });
   if(i)doc.addPage("a4","portrait");
   doc.addImage(canvas.toDataURL("image/jpeg",.92),"JPEG",0,0,210,297,undefined,"FAST");
   canvas.width=0;canvas.height=0;
  }finally{
   page.style.zoom=zoom;
   if(logo){
    if(logoStyle===null)logo.removeAttribute("style");
    else if(logoStyle!==undefined)logo.setAttribute("style",logoStyle);
   }
  }
 }
 return new Blob([doc.output("arraybuffer")],{type:"application/pdf"});
}
