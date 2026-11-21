/* Real-browser E2E for the live, editable A4 GDD Studio (Chromium).
 * No AI calls or destructive operations outside Chromium's fresh test profile.
 */
import {chromium} from "playwright";
import {stat,readFile,mkdir} from "node:fs/promises";
import {join} from "node:path";
const site=process.env.IDEAFORGE_TEST_URL||"https://ideaforge.fgassets.id.vn/";
const proof=join(process.cwd(),"gdd-inline-browser-proof");
await mkdir(proof,{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const context=await browser.newContext({acceptDownloads:true,viewport:{width:1600,height:980}});
const page=await context.newPage();
const errors=[];
page.on("pageerror",error=>errors.push(error.message));
function assert(value,message){if(!value)throw Error(message);}
try{
 await page.goto(site,{waitUntil:"domcontentloaded",timeout:60000});
 await page.locator('button[data-view="studio"]').click();
 await page.locator("#emptyNewGdd").click();
 const root=page.locator("#gddPagesPreview");
 await root.locator(".gdd-cover-sheet").waitFor({timeout:20000});
 const initialPages=await root.locator(".gdd-sheet").count();
 assert(initialPages>=2,"Expected cover and chapter pages");
 assert(await root.locator(".gdd-sheet").first().getAttribute("data-page")==="cover","Cover must be the first paper sheet");
 assert(await page.locator("#gddEditorPanel").count()===0,"Separate editor panel must not exist");
 assert(await page.locator("#gddFormatToolbar").count()===1,"Formatting toolbar missing");
 assert(await root.locator('.gdd-page-editor[contenteditable="true"]').count()>=1,"Chapter pages are not editable");
 const title=root.locator('.gdd-cover-title[contenteditable="true"]');
 await title.fill("KIỂM THỬ GDD TRỰC TIẾP");
 const author=root.locator('[data-gdd-cover="author"][contenteditable="true"]');
 await author.fill("Người kiểm thử");
 const first=root.locator('.gdd-page-editor[data-chapter-index="0"]').first();
 const richText="DÒNG KIỂM TRA CHỈNH SỬA TRỰC TIẾP TRÊN A4.";
 await first.fill(richText);
 await first.press("ControlOrMeta+A");
 await page.locator('button[data-command="bold"]').click();
 await page.waitForTimeout(900);
 const firstHTML=await root.locator('.gdd-page-editor[data-chapter-index="0"]').first().innerHTML();
 assert(/<(?:strong|b)\b|font-weight:\s*(?:bold|700)/i.test(firstHTML),"Bold did not modify selected text on the A4 page");
 const secondContent="CHƯƠNG HAI CŨNG CHỈNH SỬA TRỰC TIẾP TRÊN TRANG A4.";
 await root.locator('.gdd-page-editor[data-chapter-index="1"]').first().fill(secondContent);
 await root.locator(".gdd-cover-title").click();
 await page.waitForTimeout(1200);
 const textSaved=await root.locator('.gdd-page-editor[data-chapter-index="0"]').first().innerText();
 assert(textSaved.includes(richText),"Text lost after A4 layout update");
 // Simulate a fresh browser visit; localStorage persistence must restore the same document.
 await page.reload({waitUntil:"domcontentloaded"});
 await page.locator('button[data-view="library"]').click();
 await page.locator("[data-document]").first().click();
 await root.locator(".gdd-cover-title").waitFor();
 assert((await root.locator(".gdd-cover-title").innerText()).includes("KIỂM THỬ GDD TRỰC TIẾP"),"Edited cover title was not persisted");
 assert((await root.locator('[data-gdd-cover="author"]').innerText()).includes("Người kiểm thử"),"Edited cover metadata was not persisted");
 assert((await root.locator('.gdd-page-editor[data-chapter-index="0"]').first().innerText()).includes(richText),"Edited chapter text was not persisted");
 assert((await root.locator('.gdd-page-editor[data-chapter-index="1"]').first().innerText()).includes(secondContent),"Second chapter was not editable or persisted");
 assert(await root.locator(".gdd-sheet").first().getAttribute("data-page")==="cover","Document order changed on reload");
 await page.screenshot({path:join(proof,"gdd-inline-editor.png"),fullPage:false});
 const [download]=await Promise.all([
  page.waitForEvent("download",{timeout:120000}),
  (async()=>{
   await page.locator("#exportMenu").click();
   await page.locator('[data-export="pdf"]').click();
  })()
 ]);
 const path=await download.path();
 const bytes=await readFile(path);
 assert(bytes.subarray(0,4).toString()==="%PDF","Export is not a valid PDF file");
 assert(bytes.length>15000,"PDF export unexpectedly empty");
 await page.waitForFunction(()=>document.querySelector(".gdd-page-editor")?.contentEditable==="true",{timeout:15000});
 const lastPage=root.locator(".gdd-page-editor").last();
 await lastPage.fill("VẪN CHỈNH SỬA ĐƯỢC SAU KHI XUẤT PDF.");
 assert((await lastPage.innerText()).includes("VẪN CHỈNH SỬA ĐƯỢC"),"PDF export left paper pages read-only");
 console.log("GDD_REAL_BROWSER_OK",JSON.stringify({
  coverFirst:true,editablePages:true,persistedTitle:true,persistedChapter:true,
  formattedText:true,secondChapterEditable:true,editableAfterPDF:true,pdfBytes:bytes.length,initialPages,jsErrors:errors
 }));
 assert(errors.length===0,"Uncaught browser error: "+errors.join("; "));
}catch(error){
 try{await page.screenshot({path:join(proof,"gdd-inline-editor-failure.png"),fullPage:false});}catch{}
 console.error("GDD_REAL_BROWSER_FAILED",String(error.stack||error));
 throw error;
}finally{
 await browser.close();
}
