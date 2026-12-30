const BRIDGE = Object.freeze({
  sheetId: "FGAS_ASSET_SHEET_ID",
  token: "FGAS_ASSET_BRIDGE_TOKEN",
  worker: "FGAS_ASSET_WORKER_SYNC_URL",
  sheetTab: "AssetMap",
  driveReaderEmail: "fg-assets-web-reader@peak-elevator-519221-u0.iam.gserviceaccount.com"
});

function doPost(e) {
  try {
    const input = JSON.parse(String(e && e.postData && e.postData.contents || "{}"));
    const expected = PropertiesService.getScriptProperties().getProperty(BRIDGE.token) || "";
    if (!expected || !constantTimeEqual_(String(input.token || ""), expected)) return json_({ok:false,error:"Không được phép truy cập."});
    if (input.action === "sync") {
      const snapshot = syncSnapshot_();
      return json_({ok:true,entries:snapshot.entries,blockedFileIds:snapshot.blockedFileIds,blocked:snapshot.blocked});
    }
    if (input.action === "revoke") {
      return json_({ok:true,revoked:revokeAccess_(input.fileId,input.email,input.permissionId)});
    }
    if (input.action === "sendApprovalEmail") {
      return sendApprovalEmail_(input);
    }
    return json_({ok:false,error:"Thao tác không hợp lệ."});
  } catch (error) {
    return json_({ok:false,error:safeMessage_(error)});
  }
}

function authorizeMailSending() {
  return MailApp.getRemainingDailyQuota();
}

function sendApprovalEmail_(input) {
  const to = String(input.email || "").trim();
  const applicantName = safeMailText_(input.applicantName, 100) || "bạn";
  const assetName = safeMailText_(input.assetName, 180);
  const requestId = safeMailText_(input.requestId, 64);
  const code = String(input.code || "").trim();
  const assetUrl = String(input.assetUrl || "").trim();
  const expiresAt = new Date(String(input.expiresAt || ""));
  const now = Date.now();

  if (!/^[^\s@<>]{1,128}@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(to) ||
      !assetName || !/^[0-9]{6}$/.test(code) ||
      !/^https:\/\/assets\.fgassets\.id\.vn\/\?asset=(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(assetUrl) ||
      !Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= now ||
      expiresAt.getTime() > now + 24 * 60 * 60 * 1000 + 5 * 60 * 1000) {
    return json_({ok:false,error:"Thông tin email duyệt chưa hợp lệ."});
  }

  if (MailApp.getRemainingDailyQuota() < 1) {
    return json_({ok:false,error:"Tài khoản gửi đã hết lượt email hôm nay."});
  }

  const safeName = escapeMailHtml_(applicantName);
  const safeAsset = escapeMailHtml_(assetName);
  const safeRequestId = escapeMailHtml_(requestId);
  const safeCode = escapeMailHtml_(code);
  const safeUrl = escapeMailHtml_(assetUrl);
  const expiryLabel = Utilities.formatDate(expiresAt, "Asia/Ho_Chi_Minh", "dd/MM/yyyy 'lúc' HH:mm");
  const subject = "FG Assets | Yêu cầu sử dụng tài nguyên đã được duyệt";
  const plainBody = [
    "FG ASSETS — THƯ VIỆN TÀI NGUYÊN GAME",
    "",
    "Chào " + applicantName + ",",
    "Yêu cầu sử dụng “" + assetName + "” đã được duyệt.",
    "Mã tải: " + code,
    "Có hiệu lực đến: " + expiryLabel + " (giờ Việt Nam).",
    "Mã chỉ dùng một lần để mở một phiên tải; cùng phiên có thể tiếp tục trong 2 phút để hoàn tất.",
    "",
    "Mở tài nguyên đã duyệt: " + assetUrl,
    "Nhập đúng Gmail trong đơn cùng mã gồm 6 chữ số để tải.",
    "Mã có thể bị thu hồi trước hạn. Không chuyển tiếp mã hoặc chia sẻ tệp.",
    "Việc duyệt không thay thế giấy phép của nhà phát hành.",
    "",
    "Trân trọng,",
    "FG Assets"
  ].join("\n");
  const htmlBody = '<!doctype html><html lang="vi"><body style="margin:0;background:#111113;color:#f5f3f1;font-family:Arial,Helvetica,sans-serif;padding:24px 12px">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:640px;margin:0 auto;background:#1c1c1f;border:1px solid #39383b;border-radius:16px;overflow:hidden">' +
    '<tr><td style="padding:28px 34px;border-bottom:1px solid #363538"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' +
    '<td width="48" height="48" align="center" valign="middle" style="width:48px;height:48px"><img src="https://assets.fgassets.id.vn/logo.png" width="48" height="48" alt="FG Assets" style="display:block;width:48px;height:48px;border:0;border-radius:10px"></td>' +
    '<td style="padding-left:14px;color:#f8f6f4;font-size:17px;font-weight:700">FG Assets<small style="display:block;margin-top:4px;color:#aaa6a3;font-size:11px;letter-spacing:1.3px">THƯ VIỆN TÀI NGUYÊN GAME</small></td>' +
    '</tr></table></td></tr><tr><td style="padding:34px">' +
    '<p style="margin:0 0 10px;color:#ff956e;font-size:12px;font-weight:700;letter-spacing:1.5px">THÔNG BÁO KẾT QUẢ</p>' +
    '<h1 style="margin:0 0 16px;color:#f7f5f3;font-size:28px;line-height:1.25">Yêu cầu của bạn đã được duyệt</h1>' +
    '<p style="margin:0 0 24px;color:#c4c0bd;font-size:16px;line-height:1.7">Chào ' + safeName + ',<br>FG Assets đã chấp thuận yêu cầu sử dụng tài nguyên của bạn. Mã dưới đây được cấp riêng cho email đã gửi đơn.</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 22px;background:#252427;border:1px solid #424044;border-radius:12px"><tr><td style="padding:18px 20px">' +
    '<p style="margin:0 0 6px;color:#a9a4a0;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase">Tài nguyên được duyệt</p>' +
    '<p style="margin:0;color:#f5f3f1;font-size:16px;font-weight:700;line-height:1.5">' + safeAsset + '</p>' +
    (safeRequestId ? '<p style="margin:9px 0 0;color:#a9a4a0;font-size:12px">Mã yêu cầu: ' + safeRequestId + '</p>' : '') +
    '</td></tr></table>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 12px;background:#2b211d;border:1px solid #78482f;border-radius:12px;text-align:center"><tr><td style="padding:20px">' +
    '<p style="margin:0 0 7px;color:#f1b18e;font-size:12px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase">Mã dùng một lần · có hiệu lực đến ' + escapeMailHtml_(expiryLabel) + '</p>' +
    '<p style="margin:0;color:#ff8657;font-family:Consolas,\'Courier New\',monospace;font-size:34px;font-weight:800;letter-spacing:8px">' + safeCode + '</p>' +
    '</td></tr></table>' +
    '<p style="margin:0 0 24px;color:#a9a5a2;font-size:13px;line-height:1.6">Mã chỉ mở một phiên tải, chỉ xác thực cùng Gmail đã dùng trong đơn và có thể bị thu hồi trước hạn. Cùng phiên có thể tiếp tục trong 2 phút để hoàn tất; mã không thay thế giấy phép của nhà phát hành.</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 25px"><tr><td align="center" bgcolor="#ff7443" style="border-radius:9px">' +
    '<a href="' + safeUrl + '" style="display:inline-block;padding:14px 21px;color:#fff;text-decoration:none;font-size:15px;font-weight:700">Xem tài nguyên đã duyệt</a>' +
    '</td></tr></table>' +
    '<p style="margin:0;color:#c4c0bd;font-size:14px;line-height:1.7">Mở chi tiết gói, chọn <strong style="color:#f4f1ef">Nhập mã tải</strong>, rồi nhập Gmail trong đơn cùng mã gồm 6 chữ số. Mã chỉ dùng một lần.</p>' +
    '</td></tr><tr><td style="padding:20px 34px;border-top:1px solid #363538;color:#898582;font-size:12px;line-height:1.7">' +
    'Không chuyển tiếp mã hoặc chia sẻ tệp tải xuống. Quyền tải chỉ dành cho người được duyệt.' +
    '<br><span style="color:#b1aca8">FG Assets · Thư viện tài nguyên game</span></td></tr></table></body></html>';

  MailApp.sendEmail(to, subject, plainBody, {htmlBody:htmlBody, name:"FG Assets"});
  return json_({ok:true,sent:true});
}

function safeMailText_(value, maxLength) {
  return String(value || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, maxLength);
}

function escapeMailHtml_(value) {
  return String(value || "").replace(/[&<>"']/g, character => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;"
  }[character]));
}

function installAssetWebsiteSync() {
  const spreadsheetId = required_(BRIDGE.sheetId);
  required_(BRIDGE.token);
  required_(BRIDGE.worker);
  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  const sheet = spreadsheet.getSheetByName(BRIDGE.sheetTab);
  if (!sheet) throw new Error("Không tìm thấy tab AssetMap.");
  readAssetMap_();

  ScriptApp.getProjectTriggers()
    .filter(trigger => ["syncAssetWebsite", "syncAssetWebsiteOnEdit"].includes(trigger.getHandlerFunction()))
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger("syncAssetWebsiteOnEdit").forSpreadsheet(spreadsheet).onEdit().create();

  try {
    syncAssetWebsite();
    return "Đã bật đồng bộ khi bạn thêm hoặc sửa dòng trong AssetMap và đã chạy lượt đầu tiên.";
  } catch (error) {
    return "Đã bật đồng bộ khi bạn thêm hoặc sửa dòng trong AssetMap. Lượt đầu chưa xong: " + safeMessage_(error);
  }
}

function syncAssetWebsiteOnEdit(event) {
  const range = event && event.range;
  const sheet = range && range.getSheet();
  if (!sheet || sheet.getName() !== BRIDGE.sheetTab || range.getLastRow() < 2) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    syncAssetWebsite();
  } finally {
    lock.releaseLock();
  }
}

function syncAssetWebsite() {
  const props = PropertiesService.getScriptProperties();
  const token = required_(BRIDGE.token);
  const endpoint = required_(BRIDGE.worker);
  const snapshot = syncSnapshot_();
  const response = UrlFetchApp.fetch(endpoint,{
    method:"post",contentType:"application/json",
    headers:{Authorization:"Bearer "+token},
    payload:JSON.stringify({entries:snapshot.entries,blockedFileIds:snapshot.blockedFileIds}),
    muteHttpExceptions:true
  });
  const status = response.getResponseCode();
  let result = {};
  try { result = JSON.parse(response.getContentText()); } catch (error) {}
  if (status < 200 || status >= 300 || result.ok !== true) {
    const message = safeMessage_({message:result.error || ("Worker trả về mã "+status)});
    props.setProperty("FGAS_ASSET_LAST_SYNC_ERROR",message);
    throw new Error(message);
  }
  props.setProperty("FGAS_ASSET_LAST_SYNC",new Date().toISOString());
  props.setProperty("FGAS_ASSET_BLOCKED_COUNT",String(snapshot.blocked.length));
  props.deleteProperty("FGAS_ASSET_LAST_SYNC_ERROR");
  return {result:result,blocked:snapshot.blocked};
}

function syncSnapshot_() {
  const entries = readAssetMap_();
  const ready = [], blocked = [];
  for (const entry of entries) {
    try {
      lockFile_(entry.fileId);
      ready.push(entry);
    } catch (error) {
      blocked.push({packageName:entry.packageName,fileId:entry.fileId,reason:safeMessage_(error)});
    }
  }
  return {
    entries:ready,
    blockedFileIds:blocked.map(item=>item.fileId),
    blocked:blocked.map(item=>({packageName:item.packageName,reason:item.reason})).slice(0,100)
  };
}

function readAssetMap_() {
  const sheet = SpreadsheetApp.openById(required_(BRIDGE.sheetId)).getSheetByName(BRIDGE.sheetTab);
  if (!sheet) throw new Error("Không tìm thấy tab AssetMap.");
  const values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return [];
  const headers = values[0].map(headerKey_);
  const find = names => headers.findIndex(header => names.map(headerKey_).includes(header));
  const col = {
    packageName:find(["File Name","Package Name","Tên gói"]),
    fileId:find(["Drive File ID","File ID","Drive Link","Liên kết Drive"]),
    category:find(["Category","Loại"]),
    name:find(["Official Asset","Asset Name","Tên tài nguyên"]),
    sourceUrl:find(["Unity Store URL","Official URL","Source URL","Trang nguồn"]),
    coverUrl:find(["Cover URL","Image URL","Ảnh bìa"]),
    contributor:find(["Contributor","Người đóng góp"])
  };
  if (col.packageName < 0 || col.fileId < 0) throw new Error("AssetMap cần có cột File Name và Drive File ID.");
  const entries=[];
  for(let r=1;r<values.length;r++){
    const row=values[r], packageName=cell_(row,col.packageName), fileId=parseDriveId_(cell_(row,col.fileId));
    if(!packageName||!fileId) continue;
    entries.push({
      packageName:packageName,fileId:fileId,category:cell_(row,col.category),
      name:cell_(row,col.name)||packageName.replace(/\.(?:unitypackage|zip|rar|7z)$/i,""),
      sourceUrl:cell_(row,col.sourceUrl),coverUrl:cell_(row,col.coverUrl),
      contributor:cell_(row,col.contributor)
    });
  }
  return entries;
}

function lockFile_(fileIdValue) {
  const fileId=validFileId_(fileIdValue), permissions=listPermissions_(fileId);
  const readerEmail=String(BRIDGE.driveReaderEmail).trim().toLowerCase();
  const allowedReader=permission=>permission.type==="user"&&
    String(permission.emailAddress||"").trim().toLowerCase()===readerEmail&&
    permission.role==="reader";
  const unsafeInherited=permissions.some(permission=>
    (permission.permissionDetails||[]).some(detail=>detail.inherited)&&
    !["owner","organizer","fileOrganizer"].includes(permission.role)&&
    !allowedReader(permission)
  );
  if(unsafeInherited) {
    throw new Error("Tệp vẫn kế thừa quyền của người khác hoặc nhóm từ thư mục cha. Chỉ tài khoản đọc riêng của website được phép kế thừa quyền.");
  }
  for(const permission of permissions) {
    if(["owner","organizer","fileOrganizer"].includes(permission.role)||allowedReader(permission)) continue;
    if(permission.id) driveApi_("delete","files/"+encodeURIComponent(fileId)+"/permissions/"+encodeURIComponent(permission.id)+"?supportsAllDrives=true");
  }
}
function revokeAccess_(fileIdValue,emailValue,permissionIdValue) {
  const fileId=validFileId_(fileIdValue), email=String(emailValue||"").trim().toLowerCase(), permissionId=String(permissionIdValue||"");
  let revoked=false;
  for(const p of listPermissions_(fileId)){
    const match=permissionId?p.id===permissionId:String(p.emailAddress||"").trim().toLowerCase()===email;
    if(!match) continue;
    if((p.permissionDetails||[]).some(d=>d.inherited)) throw new Error("Quyền đến từ thư mục dùng chung nên không thể thu hồi riêng trên tệp.");
    if(["owner","organizer","fileOrganizer"].includes(p.role)) continue;
    driveApi_("delete","files/"+encodeURIComponent(fileId)+"/permissions/"+encodeURIComponent(p.id)+"?supportsAllDrives=true");
    revoked=true;
  }
  const access=readAccess_(fileId);
  if(email) delete access[email];
  else if(permissionId) Object.keys(access).forEach(address=>{if(access[address].permissionId===permissionId) delete access[address];});
  writeAccess_(fileId,access);
  return revoked;
}

function listPermissions_(fileId) {
  const all=[];let page="";
  do{
    const query="files/"+encodeURIComponent(fileId)+"/permissions?supportsAllDrives=true&pageSize=100&fields=nextPageToken,permissions(id,type,role,emailAddress,expirationTime,permissionDetails(inherited,role))"+(page?"&pageToken="+encodeURIComponent(page):"");
    const result=driveApi_("get",query);all.push.apply(all,result.permissions||[]);page=result.nextPageToken||"";
  }while(page);
  return all;
}

function driveApi_(method,path,payload) {
  const options={method:method,contentType:"application/json",headers:{Authorization:"Bearer "+ScriptApp.getOAuthToken()},muteHttpExceptions:true};
  if(payload) options.payload=JSON.stringify(payload);
  const response=UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/"+path,options);
  const status=response.getResponseCode(), text=response.getContentText();
  let result={};try{result=text?JSON.parse(text):{};}catch(error){}
  if(status<200||status>=300) throw new Error(result.error&&result.error.message||("Google Drive trả về mã "+status+"."));
  return result;
}

function readAccess_(fileId) {
  const raw=PropertiesService.getScriptProperties().getProperty("FGAS_ASSET_ACCESS_"+fileId)||"{}";
  try{const value=JSON.parse(raw);return value&&typeof value==="object"?value:{};}catch(error){return {};}
}
function writeAccess_(fileId,value) {
  const props=PropertiesService.getScriptProperties(),key="FGAS_ASSET_ACCESS_"+fileId;
  if(Object.keys(value).length) props.setProperty(key,JSON.stringify(value)); else props.deleteProperty(key);
}
function required_(name) {
  const value=PropertiesService.getScriptProperties().getProperty(name);
  if(!value) throw new Error("Chưa đặt thuộc tính "+name+" trong Apps Script.");
  return value.trim();
}
function headerKey_(value) {
  return String(value||"").trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"");
}
function cell_(row,index) { return index<0?"":String(row[index]||"").trim(); }
function parseDriveId_(value) {
  const text=String(value||"").trim();
  if(/^[A-Za-z0-9_-]{10,200}$/.test(text)) return text;
  const match=text.match(/(?:\/file\/d\/|[?&]id=)([A-Za-z0-9_-]{10,200})/);
  return match?match[1]:"";
}
function validFileId_(value) {
  const id=String(value||"").trim();
  if(!/^[A-Za-z0-9_-]{10,200}$/.test(id)) throw new Error("Liên kết tệp Google Drive chưa hợp lệ.");
  return id;
}
function constantTimeEqual_(leftValue,rightValue) {
  const left=String(leftValue||""),right=String(rightValue||"");let diff=left.length^right.length;
  for(let i=0,n=Math.max(left.length,right.length);i<n;i++) diff|=(left.charCodeAt(i)||0)^(right.charCodeAt(i)||0);
  return diff===0;
}
function safeMessage_(error) {
  return String(error&&error.message||"Có lỗi trong Apps Script.").replace(/[\u0000-\u001f\u007f]/g," ").slice(0,220);
}
function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function scheduleAssetWebsiteQuotaRetry() {
  const handler = "syncAssetWebsiteAfterQuotaReset";
  ScriptApp.getProjectTriggers()
    .filter(trigger => trigger.getHandlerFunction() === handler)
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger(handler).timeBased().after(15 * 60 * 60 * 1000).create();
  return "Đã lên lịch thử lại một lần sau khi lượt lưu hằng ngày được làm mới.";
}

function syncAssetWebsiteAfterQuotaReset() {
  const handler = "syncAssetWebsiteAfterQuotaReset";
  ScriptApp.getProjectTriggers()
    .filter(trigger => trigger.getHandlerFunction() === handler)
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
  syncAssetWebsite();
}
