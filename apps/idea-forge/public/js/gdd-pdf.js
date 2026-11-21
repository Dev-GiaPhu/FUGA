/* Screenshot-accurate A4 PDF from the SAME .gdd-sheet elements shown in Studio.
 * A browser's native print adds its own date/time and about:blank headers,
 * which JavaScript cannot suppress. Export a real PDF instead.
 */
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
 const doc=new PDF({orientation:"portrait",unit:"mm",format:"a4",compress:true});
 for(let i=0;i<pages.length;i++){
  const page=pages[i];
  const zoom=page.style.zoom;
  // Prevent mobile preview zoom from reducing the PDF quality.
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
  }finally{page.style.zoom=zoom}
 }
 return new Blob([doc.output("arraybuffer")],{type:"application/pdf"});
}
