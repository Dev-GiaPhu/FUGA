const BRIDGE = Object.freeze({
  sheetId: "FGAS_ASSET_SHEET_ID",
  token: "FGAS_ASSET_BRIDGE_TOKEN",
  worker: "FGAS_ASSET_WORKER_SYNC_URL",
  sheetTab: "AssetMap"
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
    if (input.action === "grant") {
      const permission = grantAccess_(input.fileId,input.email,input.expiresAt);
      return json_({ok:true,permissionId:permission.id,expiresAt:permission.expirationTime || input.expiresAt});
    }
    if (input.action === "revoke") {
      return json_({ok:true,revoked:revokeAccess_(input.fileId,input.email,input.permissionId)});
    }
    return json_({ok:false,error:"Thao tác không hợp lệ."});
  } catch (error) {
    return json_({ok:false,error:safeMessage_(error)});
  }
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

function grantAccess_(fileIdValue,emailValue,expiresValue) {
  const fileId=validFileId_(fileIdValue), email=String(emailValue||"").trim().toLowerCase();
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) throw new Error("Gmail trong đơn chưa hợp lệ.");
  const expires=new Date(expiresValue), now=Date.now();
  if(!Number.isFinite(expires.getTime())||expires.getTime()<=now||expires.getTime()>now+24*60*60*1000+2*60*1000) throw new Error("Thời hạn cấp quyền phải nằm trong 24 giờ.");
  lockFile_(fileId);
  const existing=listPermissions_(fileId).find(p=>String(p.emailAddress||"").trim().toLowerCase()===email);
  if(existing) driveApi_("delete","files/"+encodeURIComponent(fileId)+"/permissions/"+encodeURIComponent(existing.id)+"?supportsAllDrives=true");
  const permission=driveApi_("post","files/"+encodeURIComponent(fileId)+"/permissions?supportsAllDrives=true&sendNotificationEmail=false&fields=id,type,emailAddress,role,expirationTime",{
    type:"user",role:"reader",emailAddress:email,expirationTime:expires.toISOString()
  });
  if(!permission||!permission.id) throw new Error("Google Drive không trả về quyền cho Gmail đã duyệt.");
  const access=readAccess_(fileId);
  access[email]={permissionId:permission.id,expiresAt:expires.toISOString()};
  writeAccess_(fileId,access);
  return permission;
}

function lockFile_(fileIdValue) {
  const fileId=validFileId_(fileIdValue), permissions=listPermissions_(fileId);
  const unsafeInherited = permissions.some(p =>
    (p.permissionDetails || []).some(detail => detail.inherited) &&
    !["owner", "organizer", "fileOrganizer"].includes(p.role)
  );
  if (unsafeInherited) {
    throw new Error("Tệp vẫn kế thừa quyền của người khác hoặc nhóm từ thư mục cha. Hãy chuyển gói ra khỏi thư mục đó rồi đồng bộ lại.");
  }
  const prior=readAccess_(fileId), active={}, retained={}, now=Date.now();
  Object.keys(prior).forEach(email=>{if(Date.parse(prior[email].expiresAt||"")>now) active[email]=prior[email];});
  for(const p of permissions){
    if(["owner","organizer","fileOrganizer"].includes(p.role)) continue;
    const email=String(p.emailAddress||"").trim().toLowerCase(), approved=active[email];
    if(p.type==="user"&&approved&&approved.permissionId===p.id){retained[email]=approved;continue;}
    if(p.id) driveApi_("delete","files/"+encodeURIComponent(fileId)+"/permissions/"+encodeURIComponent(p.id)+"?supportsAllDrives=true");
  }
  writeAccess_(fileId,retained);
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
