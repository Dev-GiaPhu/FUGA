/** FreeGames seasonal clock. Seasons are based on the Vietnamese calendar
 * convention: spring Feb–Apr, summer May–Jul, autumn Aug–Oct, winter Nov–Jan.
 * The date is read in Asia/Ho_Chi_Minh, independent of the visitor's timezone.
 * No geolocation, cookies, tracking, server request or permission required.
 */
export const SEASON_MONTHS=Object.freeze({
  spring:[2,3,4],
  summer:[5,6,7],
  autumn:[8,9,10],
  winter:[11,12,1]
});

export function seasonForMonth(month){
  const value=Number(month);
  if(!Number.isInteger(value)||value<1||value>12)
    throw new RangeError("Invalid month for seasonal cursor");
  if(value>=2&&value<=4)return "spring";
  if(value>=5&&value<=7)return "summer";
  if(value>=8&&value<=10)return "autumn";
  return "winter";
}

export function vietnamMonth(date=new Date()){
  const moment=date instanceof Date?date:new Date(date);
  if(!Number.isFinite(moment.getTime()))
    throw new RangeError("Invalid date for seasonal cursor");
  try{
    const parts=new Intl.DateTimeFormat("en-US",{
      timeZone:"Asia/Ho_Chi_Minh",month:"numeric"
    }).formatToParts(moment);
    const month=Number(parts.find(part=>part.type==="month")?.value);
    if(Number.isInteger(month)&&month>=1&&month<=12)return month;
  }catch{/* Fallback: Vietnam is UTC+7 with no daylight saving. */}
  return new Date(moment.getTime()+7*3600000).getUTCMonth()+1;
}

export function seasonAt(date=new Date()){
  return seasonForMonth(vietnamMonth(date));
}

export function syncSeason(date=new Date(),root=typeof document!=="undefined"?document.documentElement:null){
  const season=seasonAt(date);
  if(root&&root.dataset.season!==season)root.dataset.season=season;
  return season;
}

export function startSeasonClock(){
  // The clock changes seasons without requiring a page reload or a cron job.
  syncSeason();
  if(typeof window==="undefined"||typeof document==="undefined")return;
  const refresh=()=>syncSeason();
  window.addEventListener("pageshow",refresh);
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden)refresh();
  });
  window.setInterval(refresh,60*1000);
}
