/* Shared source of truth for manually entered game-design keywords.
 * The three user strings go to Gemini exactly as typed. No invented translation,
 * keyword-library lookup or implicit replacement with roulette values.
 */
export const KEYWORD_FIELDS=Object.freeze([
 {group:"genre",label:"Thể loại"},
 {group:"mechanic",label:"Cơ chế"},
 {group:"twist",label:"Biến tấu"}
]);
export function manualKeywordsFromValues(values){
 if(!Array.isArray(values)||values.length!==KEYWORD_FIELDS.length)
  throw new Error("Cần nhập đúng 3 từ khóa.");
 return KEYWORD_FIELDS.map(({group,label},index)=>{
  const raw=values[index];
  const term=String(raw??"").replace(/\s+/g," ").trim();
  if(!term)throw new Error("Chưa nhập từ khóa "+(index+1)+" — "+label+".");
  if(term.length>80)throw new Error("Từ khóa "+(index+1)+" không được quá 80 ký tự.");
  // API accepts {en,vi}. Reuse the original text for both fields when the user
  // supplies only one language, rather than claiming it was auto-translated.
  return {group,label,en:term,vi:term,source:"manual"};
 });
}
export function validProjectKeywords(keywords){
 return Array.isArray(keywords)&&keywords.length===3&&keywords.every((keyword,index)=>
  keyword&&typeof keyword==="object"&&
  (keyword.group===KEYWORD_FIELDS[index].group||!keyword.group)&&
  typeof keyword.en==="string"&&keyword.en.trim().length>0&&
  typeof keyword.vi==="string"&&keyword.vi.trim().length>0
 );
}
export function keywordValues(keywords){
 return validProjectKeywords(keywords)?keywords.map(keyword=>keyword.en):["","",""];
}
export function sameKeywordValues(keywords,values){
 if(!validProjectKeywords(keywords)||!Array.isArray(values)||values.length!==3)return false;
 return keywords.every((keyword,i)=>keyword.en===String(values[i]??"").replace(/\s+/g," ").trim());
}
