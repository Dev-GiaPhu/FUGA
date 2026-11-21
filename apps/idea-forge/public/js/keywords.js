import { GENRE_EXTRA } from "./genre-extra.js";
import { MECHANIC_EXTRA } from "./mechanic-extra.js";
import { TWIST_EXTRA } from "./twist-extra.js";
/* FG Idea Forge — curated, category-safe bilingual terminology.
   Add entries here without changing the roulette or AI logic. */
export const GROUPS = [
  {id:"genre",en:"GENRE",vi:"Thể loại",items:[
    ["Roguelite","Phiêu lưu lặp lại"],["City Builder","Xây dựng thành phố"],["Puzzle Platformer","Giải đố đi cảnh"],["Tower Defense","Phòng thủ tháp"],["Survival","Sinh tồn"],["Metroidvania","Khám phá mở khóa kỹ năng"],["Farming Sim","Mô phỏng nông trại"],["Deckbuilder","Xây dựng bộ bài"],["Rhythm Game","Trò chơi nhịp điệu"],["Life Simulation","Mô phỏng cuộc sống"],["Management Sim","Mô phỏng quản lý"],["Adventure","Phiêu lưu"],["Narrative Puzzle","Giải đố cốt truyện"],["Exploration","Khám phá"],["Cozy Game","Trò chơi thư giãn"],["Physics Puzzle","Giải đố vật lý"],["Automation","Tự động hóa"],["Factory Builder","Xây dựng nhà máy"],["Social Deduction","Suy luận xã hội"],["Strategy","Chiến thuật"],["Turn-Based Tactics","Chiến thuật theo lượt"],["Real-Time Strategy","Chiến thuật thời gian thực"],["Sandbox","Thế giới tự do"],["Stealth","Ẩn mình"],["Role-Playing Game","Nhập vai"],["Action RPG","Nhập vai hành động"],["Platformer","Đi cảnh"],["Point-and-Click","Phiêu lưu trỏ và nhấp"],["Mystery","Bí ẩn"],["Detective Game","Trò chơi trinh thám"],["Cooking Sim","Mô phỏng nấu ăn"],["Music Sandbox","Sáng tạo âm nhạc"],["Creature Collector","Sưu tầm sinh vật"],["Puzzle Adventure","Phiêu lưu giải đố"],["Idle Management","Quản lý nhàn rỗi"],["Resource Management","Quản lý tài nguyên"],["Colony Sim","Mô phỏng thuộc địa"],["Dungeon Crawler","Khám phá hầm ngục"],["Park Builder","Xây dựng công viên"],["Logistics Sim","Mô phỏng hậu cần"],["Sports Puzzle","Giải đố thể thao"],["Photography Sim","Mô phỏng nhiếp ảnh"],["Ecosystem Sim","Mô phỏng hệ sinh thái"],["Crafting Adventure","Phiêu lưu chế tạo"],["Cooperative Puzzle","Giải đố hợp tác"],["Incremental Game","Trò chơi tăng trưởng"],["Narrative Adventure","Phiêu lưu kể chuyện"],["Construction Puzzle","Giải đố xây dựng"],["Open-World Exploration","Khám phá thế giới mở"],["Party Game","Trò chơi nhóm"]
  ]},
  {id:"mechanic",en:"MECHANIC",vi:"Cơ chế",items:[
    ["Time Rewind","Tua ngược thời gian"],["Rhythm Input","Điều khiển theo nhịp"],["Chain Reaction","Phản ứng dây chuyền"],["Resource Trading","Trao đổi tài nguyên"],["Gravity Shift","Thay đổi trọng lực"],["Shape Shifting","Biến đổi hình dạng"],["Modular Building","Xây dựng mô-đun"],["Dynamic Weather","Thời tiết biến đổi"],["Crafting","Chế tạo"],["Procedural Generation","Sinh nội dung theo thuật toán"],["Turn Planning","Lập kế hoạch theo lượt"],["Resource Routing","Điều phối tài nguyên"],["Companion AI","Bạn đồng hành AI"],["Physics Interaction","Tương tác vật lý"],["Light and Shadow","Ánh sáng và bóng tối"],["Environmental Storytelling","Kể chuyện qua môi trường"],["Dialogue Choices","Lựa chọn hội thoại"],["Reputation System","Hệ thống danh tiếng"],["Skill Combining","Kết hợp kỹ năng"],["Inventory Tetris","Sắp xếp vật phẩm theo ô"],["Blueprint System","Hệ thống bản thiết kế"],["Asymmetric Roles","Vai trò bất đối xứng"],["Territory Control","Kiểm soát lãnh thổ"],["World Editing","Chỉnh sửa thế giới"],["Pattern Recognition","Nhận dạng mẫu"],["Sound Navigation","Định hướng bằng âm thanh"],["Fluid Simulation","Mô phỏng chất lỏng"],["Magnetic Attraction","Lực hút từ tính"],["Teleportation","Dịch chuyển tức thời"],["Perspective Shift","Thay đổi góc nhìn"],["Size Manipulation","Thay đổi kích thước"],["Looping Timeline","Dòng thời gian lặp"],["Memory Fragments","Mảnh ký ức"],["Flocking Behavior","Hành vi bầy đàn"],["Emotion System","Hệ thống cảm xúc"],["Community Building","Xây dựng cộng đồng"],["Energy Network","Mạng lưới năng lượng"],["Seasonal Growth","Sinh trưởng theo mùa"],["Card Synergies","Tương tác cộng hưởng thẻ"],["Tile Placement","Đặt ô địa hình"],["Movement Momentum","Quán tính chuyển động"],["Dual Character Control","Điều khiển hai nhân vật"],["Risk and Reward","Đánh đổi rủi ro và phần thưởng"],["Resource Recycling","Tái chế tài nguyên"],["Adaptive Difficulty","Độ khó thích ứng"],["Terrain Deformation","Biến dạng địa hình"],["Object Possession","Điều khiển vật thể"],["Color Mixing","Pha trộn màu sắc"],["Network Hacking Puzzle","Giải đố mạng máy tính"],["Cooperative Timing","Phối hợp thời điểm"]
  ]},
  {id:"twist",en:"DESIGN TWIST",vi:"Biến tấu",items:[
    ["Living World","Thế giới sống động"],["Reverse Roles","Đảo ngược vai trò"],["Flooded World","Thế giới ngập nước"],["One Life","Chỉ một mạng sống"],["Shifting Reality","Thực tại biến đổi"],["Tiny Civilization","Nền văn minh tí hon"],["Infinite Night","Đêm bất tận"],["Unreliable Narrator","Người kể chuyện không đáng tin"],["Forgotten City","Thành phố bị lãng quên"],["Underground Society","Xã hội dưới lòng đất"],["Floating Islands","Đảo bay"],["No Direct Control","Không điều khiển trực tiếp"],["Everything Is Alive","Mọi vật đều có sự sống"],["Time Is Currency","Thời gian là tiền tệ"],["Dream Logic","Logic của giấc mơ"],["Parallel Worlds","Những thế giới song song"],["One Shared Resource","Một tài nguyên dùng chung"],["Fragile Ecosystem","Hệ sinh thái mong manh"],["Reversed Gravity","Trọng lực đảo chiều"],["The World Remembers","Thế giới ghi nhớ"],["Changing Seasons","Bốn mùa biến đổi"],["Silent Communication","Giao tiếp không lời"],["Artificial Nature","Thiên nhiên nhân tạo"],["Invisible Paths","Những con đường vô hình"],["Living Architecture","Kiến trúc sống"],["The Last Garden","Khu vườn cuối cùng"],["Everything Shrinks","Mọi thứ thu nhỏ"],["Midnight Market","Chợ đêm kỳ lạ"],["The Player Is the World","Người chơi chính là thế giới"],["Unstable Technology","Công nghệ bất ổn"],["Shared Dreams","Giấc mơ chung"],["A World Without Color","Thế giới không màu"],["Upside-Down City","Thành phố lộn ngược"],["Ancient Machines","Máy móc cổ đại"],["Lost in Translation","Hiểu lầm ngôn ngữ"],["Nature Reclaims Cities","Thiên nhiên chiếm lại đô thị"],["Collective Memory","Ký ức tập thể"],["A Single Room","Chỉ một căn phòng"],["Evolving Rules","Luật chơi tiến hóa"],["A World in a Bottle","Thế giới trong chai"],["Vanishing Land","Đất đai dần biến mất"],["Living Music","Âm nhạc có sự sống"],["Forgotten Technology","Công nghệ thất truyền"],["No Sunlight","Không có ánh mặt trời"],["Organic Machines","Máy móc hữu cơ"],["Every Choice Echoes","Mọi lựa chọn để lại dư âm"],["Wandering Home","Ngôi nhà biết di chuyển"],["The Map Is Wrong","Bản đồ không chính xác"],["Reality Has Layers","Thực tại nhiều lớp"],["Nature Writes History","Thiên nhiên ghi lại lịch sử"]
  ]}
];
/* Append curated data after legacy indices (existing saved selections remain valid). */
const extras=[GENRE_EXTRA,MECHANIC_EXTRA,TWIST_EXTRA];
for(let i=0;i<GROUPS.length;i++){
 const known=new Set(GROUPS[i].items.map(row=>row[0].toLowerCase()));
 for(const pair of extras[i]){
  if(!pair[0]||!pair[1])continue;
  const key=pair[0].toLowerCase();
  if(known.has(key))continue;
  GROUPS[i].items.push(pair);known.add(key);
 }
}
export function diversePick(groupIndex,previousIndex,history=[]){
 const items=GROUPS[groupIndex]?.items;
 if(!items?.length)throw new Error("Không có dữ liệu từ khóa.");
 const avoid=new Set([previousIndex,...history.slice(-18)]);
 let choices=[];
 for(let i=0;i<items.length;i++)if(!avoid.has(i))choices.push(i);
 if(!choices.length)for(let i=0;i<items.length;i++)if(i!==previousIndex)choices.push(i);
 if(!choices.length)return 0;
 return choices[Math.floor(Math.random()*choices.length)];
}
export function pickRandom(items,previousIndex=-1){
  if(!Array.isArray(items)||!items.length)throw new Error("Empty keyword category");
  if(items.length===1)return 0;
  const start=Math.floor(Math.random()*(items.length-1));
  return start>=previousIndex?start+1:start;
}
export function validSelection(selection){return Array.isArray(selection)&&selection.length===3&&selection.every((index,i)=>Number.isInteger(index)&&index>=0&&index<GROUPS[i].items.length)}
export function getKeywords(selection){return GROUPS.map((group,i)=>({group:group.id,label:group.vi,en:group.items[selection[i]][0],vi:group.items[selection[i]][1]}))}
