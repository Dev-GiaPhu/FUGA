import {randomBytes,createHmac,createHash,timingSafeEqual} from 'node:crypto';
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
// RFC 6238: TOTP 6 chữ số, chu kỳ 30 giây, khóa 160 bit.
export function generateSecret(){let bits=0,value=0,out='';for(const byte of randomBytes(20)){value=(value<<8)|byte;bits+=8;while(bits>=5){out+=alphabet[(value>>>(bits-=5))&31]}}return out}
function decode(secret){if(!/^[A-Z2-7]{32}$/.test(secret))throw Error('Khóa TOTP không hợp lệ.');let bits=0,value=0,out=[];for(const c of secret){value=(value<<5)|alphabet.indexOf(c);bits+=5;if(bits>=8)out.push((value>>>(bits-=8))&255)}return Buffer.from(out)}
export function totp(secret,counter){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(counter));const h=createHmac('sha1',decode(secret)).update(b).digest(),offset=h.at(-1)&15;return String((h.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0')}
const digest=code=>createHash('sha256').update(code).digest('hex');
export function mfa({db,get,run,tx,fail,clock=Date.now}){
 db.exec('CREATE TABLE IF NOT EXISTS admin_mfa(user_id INTEGER PRIMARY KEY REFERENCES users(id),secret TEXT NOT NULL,last_counter INTEGER NOT NULL DEFAULT -1); CREATE TABLE IF NOT EXISTS admin_mfa_recovery(user_id INTEGER NOT NULL REFERENCES users(id),code_hash TEXT NOT NULL,PRIMARY KEY(user_id,code_hash))');
 function newCodes(id){const codes=Array.from({length:8},()=>randomBytes(16).toString('hex'));run('DELETE FROM admin_mfa_recovery WHERE user_id=?',id);for(const code of codes)run('INSERT INTO admin_mfa_recovery VALUES(?,?)',id,digest(code));return codes}
 function enrollWithinTransaction(id){const secret=generateSecret();run('INSERT INTO admin_mfa(user_id,secret) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret,last_counter=-1',id,secret);run('DELETE FROM sessions WHERE user_id=?',id);return {secret,recoveryCodes:newCodes(id)}}
 function verifyWithinTransaction(id,code,required){const row=get('SELECT * FROM admin_mfa WHERE user_id=?',id);if(!row){if(required)fail(403,'Admin chưa thiết lập mã xác thực hai bước.');return}if(typeof code!=='string'||!/^\d{6}$/.test(code))fail(401,'Cần mã xác thực Admin gồm 6 chữ số.');const now=Math.floor(clock()/30000);for(const counter of [now,now-1,now+1]){if(counter<=row.last_counter||counter<0)continue;if(timingSafeEqual(Buffer.from(code),Buffer.from(totp(row.secret,counter)))&&run('UPDATE admin_mfa SET last_counter=? WHERE user_id=? AND last_counter<?',counter,id,counter).changes)return true}fail(401,'Mã xác thực không hợp lệ hoặc đã dùng.')}
 return {enroll:id=>tx(()=>enrollWithinTransaction(id)),verify:(id,code,required)=>tx(()=>verifyWithinTransaction(id,code,required)),enabled:id=>!!get('SELECT 1 FROM admin_mfa WHERE user_id=?',id),
  // Khôi phục không cấp session. Mật khẩu đã được kiểm tra ở core; mã chỉ dùng một lần, thay toàn bộ khóa và thu hồi phiên cũ.
  recover(id,code){return tx(()=>{if(typeof code!=='string'||! /^[a-f0-9]{32}$/.test(code)||!run('DELETE FROM admin_mfa_recovery WHERE user_id=? AND code_hash=?',id,digest(code)).changes)fail(401,'Mã khôi phục không hợp lệ.');return enrollWithinTransaction(id)})},
  rotate(id,otp){return tx(()=>{verifyWithinTransaction(id,otp,true);return enrollWithinTransaction(id)})}
 }
}
