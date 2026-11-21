/* Offline Game Design Engine.
 * An explicitly rule-based concept draft, never presented as an AI answer.
 * Supports the same display/GDD data format while Gemini is unavailable.
 */
const trim=(x)=>String(x??"").trim();
function genreProfile(name){
 const n=name.toLowerCase();
 if(/builder|construction|city|architect|house|garden|diorama|workshop|terraform|settlement|colony/.test(n))return {objective:"xây dựng và mở rộng một hệ thống có mục tiêu rõ ràng",verb:"bố trí các thành phần, nối chúng thành một hệ thống hoạt động",result:"một công trình hoặc mạng lưới ngày càng hiệu quả"};
 if(/puzzle|logic|escape|pattern|chemistry|mathematic|detective|mystery/.test(n))return {objective:"giải quyết các thử thách bằng quan sát và suy luận",verb:"thử giả thuyết, thao tác lên vật thể và kiểm tra hệ quả",result:"một lời giải mở ra thử thách tiếp theo"};
 if(/strategy|tactics|management|tycoon|business|econom|logistic/.test(n))return {objective:"đạt mục tiêu dài hạn với tài nguyên giới hạn",verb:"phân bổ nguồn lực, lựa chọn thứ tự ưu tiên và đánh giá rủi ro",result:"một chiến lược vận hành ngày càng tối ưu"};
 if(/platform|parkour|movement|flight|walking/.test(n))return {objective:"chinh phục tuyến đường và vượt qua địa hình",verb:"di chuyển chính xác, đọc nhịp môi trường và tận dụng địa hình",result:"một khu vực mới và kỹ năng di chuyển tốt hơn"};
 if(/story|novel|fiction|narrative|conversation|folklore|histor/.test(n))return {objective:"khám phá một câu chuyện có nhiều cách diễn giải",verb:"trò chuyện, thu thập chi tiết và đưa ra lựa chọn",result:"câu chuyện phân nhánh dựa trên quyết định"};
 if(/rhythm|music|dance|orchestra|sound/.test(n))return {objective:"làm chủ các chuỗi tương tác theo nhịp và âm thanh",verb:"nhận diện tiết tấu, thử chuỗi âm và đồng bộ hành động",result:"một bản phối hoặc mẫu nhịp mới"};
 if(/exploration|adventure|cartograph|photograph|research|discover|archaeolog/.test(n))return {objective:"khám phá các địa điểm và quy luật chưa được biết",verb:"quan sát, ghi lại dấu vết và tìm đường đến vùng mới",result:"kiến thức và tuyến khám phá được mở rộng"};
 if(/farming|ecology|ecosystem|wildlife|nature|botany|creature|aquarium|plant/.test(n))return {objective:"nuôi dưỡng một hệ sinh thái hoặc quần thể",verb:"theo dõi điều kiện sống và điều chỉnh các mối quan hệ",result:"một hệ sinh thái phát triển cân bằng"};
 return {objective:"hoàn thành những mục tiêu tăng dần độ khó",verb:"khám phá quy tắc, thử hành động và tối ưu chiến lược",result:"kỹ năng và lựa chọn mới"};
}
function mechanicProfile(name){
 const n=name.toLowerCase();
 if(/time|rewind|delay|loop|synchron|pause/.test(n))return {rule:"thời điểm kích hoạt sẽ làm thay đổi hệ quả của cùng một hành động",challenge:"căn đúng thời gian và tận dụng khoảnh khắc then chốt",prototype:"một đồng hồ hoặc vòng thời gian ngắn có thể quan sát"};
 if(/gravity|physics|momentum|pressure|buoyancy|magnetic|fluid|wind/.test(n))return {rule:"các vật thể chịu ảnh hưởng của lực và môi trường theo quy tắc có thể dự đoán",challenge:"thử hướng tác động và kiểm soát chuỗi chuyển động",prototype:"một phòng thử nghiệm vật lý có vài vật thể tương tác"};
 if(/craft|building|modular|assembly|blueprint|structure|construction/.test(n))return {rule:"các bộ phận có thuộc tính khác nhau và tạo công năng mới khi kết hợp đúng",challenge:"lựa chọn vật liệu và thứ tự lắp ráp",prototype:"ba mô-đun và hai công thức kết hợp"};
 if(/resource|economy|trade|network|routing|supply|energy/.test(n))return {rule:"mỗi tài nguyên phải được luân chuyển giữa các điểm sử dụng có nhu cầu khác nhau",challenge:"giảm lãng phí và giải quyết nút thắt",prototype:"mạng lưới nhỏ có ba điểm sản xuất và tiêu thụ"};
 if(/dialogue|relationship|trust|memory|narrative|influence/.test(n))return {rule:"trạng thái quan hệ và thông tin đã biết làm thay đổi kết quả hội thoại",challenge:"chọn cách tương tác phù hợp và lưu ý hậu quả dài hạn",prototype:"ba nhân vật với vài trạng thái hội thoại"};
 if(/color|light|shadow|reflection|pattern|visual/.test(n))return {rule:"màu sắc, ánh sáng và hình dạng được dùng làm tín hiệu điều khiển",challenge:"nhận diện mẫu và biến đổi các thuộc tính đúng thứ tự",prototype:"một bàn thử có ba mẫu và hai cách biến đổi"};
 if(/weather|season|growth|climate|ecosystem|plant/.test(n))return {rule:"điều kiện môi trường biến đổi theo chu kỳ và tác động lên hệ thống",challenge:"chuẩn bị trước thay đổi và điều chỉnh để duy trì cân bằng",prototype:"hai trạng thái thời tiết và một đối tượng sinh trưởng"};
 return {rule:"người chơi có thể thay đổi một trạng thái xác định rồi quan sát phản ứng của hệ thống",challenge:"hiểu giới hạn và tìm cách kết hợp các tác động",prototype:"một cơ chế tương tác có trạng thái trước và sau"};
}
function twistProfile(name){
 const n=name.toLowerCase();
 if(/time|future|yesterday|history|memory|forgotten|dream/.test(n))return {constraint:"thông tin và trạng thái thế giới thay đổi theo ký ức hoặc thời điểm",feedback:"dấu vết thời gian và nhật ký thay đổi hiển thị rõ",scope:"giới hạn trong một khu vực với hai trạng thái thời gian"};
 if(/water|ocean|sea|flood|river|rain|cloud/.test(n))return {constraint:"mực nước và dòng chảy liên tục ảnh hưởng đến đường đi, năng lượng hoặc tài nguyên",feedback:"bản đồ độ cao, mực nước và âm thanh nước",scope:"một bản đồ nhỏ với hai mức nước"};
 if(/living|nature|forest|plant|tree|creature|ecolog/.test(n))return {constraint:"môi trường có thể sinh trưởng, phản ứng và thay đổi trước hành động",feedback:"thực thể thay đổi hình dạng, màu sắc và hành vi",scope:"ba loài hoặc đối tượng có trạng thái rõ ràng"};
 if(/city|house|architecture|building|room|road|library/.test(n))return {constraint:"cấu trúc không gian thay đổi khiến tuyến đường và chức năng công trình dịch chuyển",feedback:"bản đồ mặt bằng và mô hình thay đổi theo từng hành động",scope:"một khu gồm ba không gian liên kết"};
 if(/music|sound|language|song|silent/.test(n))return {constraint:"âm thanh hoặc giao tiếp là quy tắc vận hành thế giới",feedback:"tín hiệu âm thanh kết hợp phụ đề và hình ảnh hỗ trợ",scope:"hai kiểu tín hiệu và ba đối tượng phản hồi"};
 if(/machine|robot|artificial|digital|algorithm|technolog/.test(n))return {constraint:"hệ thống nhân tạo có quy luật riêng, đôi khi xung đột với môi trường tự nhiên",feedback:"đèn trạng thái, sơ đồ mạng và biểu tượng báo lỗi",scope:"một mạng nhỏ với ba thiết bị"};
 return {constraint:"bối cảnh có một quy tắc đặc biệt ảnh hưởng trực tiếp đến cách hoàn thành mục tiêu",feedback:"giao diện hiển thị rõ quy tắc đặc biệt và thay đổi sau tương tác",scope:"một màn chơi nơi quy tắc đặc biệt được chứng minh"};
}
export function generateOfflineConcept(keywords){
 if(!Array.isArray(keywords)||keywords.length!==3)throw new Error("Cần đúng ba từ khóa.");
 const [g,m,t]=keywords.map(x=>({en:trim(x.en),vi:trim(x.vi)}));
 if(!g.en||!m.en||!t.en)throw new Error("Từ khóa không hợp lệ.");
 const genre=genreProfile(g.en),mech=mechanicProfile(m.en),twist=twistProfile(t.en);
 const title=g.en+" · "+t.en;
 const pitch="Một ý tưởng "+g.vi.toLowerCase()+" đặt trong bối cảnh “"+t.vi.toLowerCase()+"”. Người chơi cần "+genre.objective+" thông qua việc "+genre.verb+". Hệ thống cốt lõi xoay quanh “"+m.vi.toLowerCase()+"”, trong đó "+mech.rule+". Yếu tố biến tấu tạo thêm thách thức: "+twist.constraint+". Trải nghiệm tập trung vào việc thử nghiệm, học quy tắc, nhận phản hồi rõ ràng rồi áp dụng để vượt qua thử thách mới.";
 return {
  source:"offline",
  title,
  tagline:"Bản phác thảo theo quy tắc · Có thể nâng cấp bằng AI",
  pitch,
  keywordAnalysis:"Thể loại “"+g.vi+"” đặt mục tiêu chính là "+genre.objective+". Cơ chế “"+m.vi+"” quyết định hành động và cách kiểm chứng kết quả: "+mech.rule+". Biến tấu “"+t.vi+"” bổ sung điều kiện thiết kế: "+twist.constraint+". Ba thành phần phải xuất hiện trong cùng một thử thách; nếu chỉ thay hình ảnh hoặc tên gọi thì ý tưởng chưa đạt.",
  coreLoop:"1. Quan sát trạng thái thế giới và xác định mục tiêu.\n2. "+genre.verb.charAt(0).toUpperCase()+genre.verb.slice(1)+".\n3. Áp dụng cơ chế "+m.vi.toLowerCase()+" để xử lý trở ngại.\n4. Điều chỉnh chiến lược khi "+twist.constraint+".\n5. Nhận phản hồi, hoàn thành mục tiêu và mở khóa thử thách kế tiếp.",
  mechanics:[
   "Hành động chính: "+genre.verb+"; cung cấp chỉ báo trạng thái trước và sau thao tác.",
   "Quy tắc tương tác: "+mech.rule+".",
   "Tác động bối cảnh: "+twist.constraint+".",
   "Thách thức: người chơi phải "+mech.challenge+".",
   "Phản hồi: "+twist.feedback+"; lỗi cần có cách sửa thay vì buộc chơi lại toàn bộ."
  ],
  uniqueHook:"Gắn “"+m.en+"” trực tiếp vào “"+t.en+"”: "+twist.constraint+"; người chơi phải "+mech.challenge+" thay vì chỉ thực hiện các thao tác quen thuộc của "+g.vi.toLowerCase()+".",
  progression:"Bắt đầu với một tình huống an toàn giới thiệu cơ chế chính; tăng dần độ khó bằng cách kết hợp nhiều trạng thái của hệ thống. Phần thưởng là "+genre.result+" cùng quyền thử các biến thể mới, không thêm quá nhiều tính năng ngay từ đầu.",
  mvp:"Vertical slice: "+mech.prototype+"; "+twist.scope+"; một mục tiêu rõ ràng, một hướng dẫn ngắn và ba thử thách tăng dần độ khó. Dùng hình khối tạm; ưu tiên kiểm thử tính dễ hiểu của cơ chế trước khi làm đồ họa.",
  risks:[
   "Cơ chế và biến tấu có thể khó hiểu nếu thiếu tín hiệu trực quan.",
   "Phạm vi dễ phình to khi mô phỏng quá nhiều trạng thái hoặc đối tượng.",
   "Các quy tắc tự động có thể tạo ra tình huống khó đoán; cần giới hạn trường hợp kiểm thử."
  ],
  scope:"Mục tiêu bản thử: một hệ thống tương tác, một khu vực, một điều kiện biến tấu và vài màn kiểm chứng. Đây là gợi ý từ bộ quy tắc định sẵn, chưa phải phân tích AI và cần game designer đánh giá thêm."
 };
}


/* A useful editable GDD when cloud generation is unavailable.
 * Content is explicitly labeled "rule-based draft" so it cannot be confused
 * with an AI-generated design document.
 */
export function generateOfflineGdd(concept,keywords=[]){
 const c=concept&&typeof concept==="object"?concept:{};
 const t=v=>String(v||"").trim();
 const tag=keywords.map(k=>t(k.vi||k.en)).filter(Boolean).join(" / ");
 const intro="BẢN NHÁP THEO QUY TẮC — CHƯA PHẢI KẾT QUẢ PHÂN TÍCH AI.\n\n";
 const mech=Array.isArray(c.mechanics)?c.mechanics.map((m,i)=>"- "+(i+1)+". "+t(m)).join("\n"):"- Xác định luật tương tác chính.\n- Xác định giới hạn của cơ chế.";
 const risks=Array.isArray(c.risks)?c.risks.map(x=>"- "+t(x)).join("\n"):"- Cần xác thực phạm vi dự án.\n- Cần playtest cơ chế chính.";
 const chapters=[
 ["overview","Tổng quan",intro+"Định hướng dự án:\n"+t(c.pitch)+"\n\nTừ khóa nền tảng: "+tag+"\n\nĐiểm khác biệt:\n"+t(c.uniqueHook)+"\n\nPhạm vi dự kiến: "+t(c.scope)],
 ["gameplay","Gameplay cốt lõi","Mục tiêu người chơi:\n"+t(c.pitch)+"\n\nVòng lặp gameplay:\n"+t(c.coreLoop)+"\n\nĐiều cần kiểm chứng:\n- Người chơi có hiểu mục tiêu và hành động chính trong vài phút không?\n- Phản hồi sau mỗi thao tác có dễ nhận biết không?"],
 ["mechanics","Cơ chế gameplay","Danh sách cơ chế dự kiến:\n"+mech+"\n\nNguyên tắc triển khai:\n- Mỗi tương tác cần điều kiện kích hoạt, điều kiện hợp lệ và kết quả rõ ràng.\n- Định nghĩa trạng thái trước/sau, trường hợp ngoại lệ và cách khôi phục khi mắc lỗi.\n- Không bổ sung cơ chế mới khi chưa kiểm chứng core loop."],
 ["progression","Tiến trình","Định hướng tiến trình:\n"+t(c.progression)+"\n\nPhân tầng thử thách:\n- Giai đoạn 1: giới thiệu một cơ chế ở môi trường an toàn.\n- Giai đoạn 2: thay đổi một điều kiện để người chơi áp dụng kiến thức.\n- Giai đoạn 3: kết hợp hai quy tắc đã học.\n\nCần kiểm tra nhịp tiến trình bằng playtest."],
 ["world","Thế giới và cốt truyện","Từ khóa bối cảnh: "+tag+"\n\nMô tả thế giới:\n"+t(c.pitch)+"\n\nQuy luật thế giới cần được thể hiện trong gameplay, không chỉ ở hình ảnh. Cần bổ sung nhân vật, mục tiêu cốt truyện và cấu trúc kể chuyện phù hợp với phạm vi MVP."],
 ["levels","Thiết kế màn chơi","MVP:\n"+t(c.mvp)+"\n\nCấu trúc gợi ý:\n- Màn hướng dẫn: một mục tiêu, một nút tương tác chính, phản hồi rõ.\n- Màn thực hành: biến thể của một quy tắc đã học.\n- Màn tổng hợp: yêu cầu kết hợp cơ chế và giới hạn của bối cảnh.\n\nĐịnh nghĩa trạng thái thắng/thua và khả năng thử lại cho từng màn."],
 ["art","Định hướng hình ảnh & UI","Giai đoạn prototype dùng hình khối đơn giản để tiết kiệm thời gian.\n\nYêu cầu:\n- Phân biệt rõ vật thể có thể tương tác và vật thể trang trí.\n- Trạng thái thay đổi cần tín hiệu hình ảnh dễ nhận biết.\n- Cung cấp phụ đề hoặc tín hiệu thay thế nếu cơ chế phụ thuộc âm thanh.\n- Xây dựng UI theo đúng thông tin gameplay cần thiết."],
 ["audio","Âm thanh","Hướng âm thanh giai đoạn MVP:\n- Một tín hiệu thành công, một tín hiệu thất bại và một tín hiệu tương tác.\n- Âm thanh nền không che lấp tín hiệu gameplay.\n- Các sự kiện quan trọng phải có thêm phản hồi hình ảnh.\n\nSử dụng âm thanh thử nghiệm có giấy phép phù hợp trong prototype."],
 ["technical","Kỹ thuật","Chưa giả định engine hay nền tảng cụ thể.\n\nCác hệ thống cần xác định:\n- Quản lý trạng thái gameplay.\n- Hệ thống tương tác và phản hồi.\n- Kiểm tra điều kiện hoàn thành mục tiêu.\n- Cơ chế lưu và khôi phục trạng thái khi cần.\n\nLựa chọn công nghệ theo MVP, tránh xây dựng hệ thống tổng quát quá sớm."],
 ["production","Kế hoạch sản xuất","Phạm vi đề xuất:\n"+t(c.mvp)+"\n\nRủi ro:\n"+risks+"\n\nThứ tự thực hiện:\n- Prototype core loop.\n- Playtest để kiểm chứng mức độ dễ hiểu.\n- Hoàn thiện vertical slice.\n- Quyết định tính năng giữ lại hoặc cắt bỏ."],
 ["testing","Kiểm thử","Các giả thuyết cần kiểm tra:\n- Người chơi có thể xác định hành động chính mà không cần giải thích dài.\n- Cơ chế vận hành nhất quán trong điều kiện bình thường và ngoại lệ.\n- Phản hồi trạng thái đủ rõ khi thực hiện hành động.\n- MVP có thể hoàn thành trong thời lượng thử nghiệm dự kiến.\n\nGhi nhận lỗi và hành vi thực tế thay vì suy đoán rằng thiết kế đã hiệu quả."]
 ];
 return {title:t(c.title)||"Game Design Document",summary:"Bản nháp GDD sinh từ bộ quy tắc, không dùng Gemini.",source:"offline",sections:chapters.map(([id,title,content])=>({id,title,content}))};
}
