import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {makeCore} from './core.mjs';
import {buildStorage,clamScan} from './builds.mjs';
import {localImages} from './image-storage-local.mjs';
import {inspect} from './preflight.mjs';
// Adapter Node giữ nguyên API local và dữ liệu cũ.
export function makeApp({path='platform.sqlite',storageDirectory=process.env.FG_BUILD_DIR||'private-builds',scanner=clamScan,...options}={}){const db=new DatabaseSync(path);db.exec('PRAGMA busy_timeout=5000');const core=makeCore({...options,db,storageDirectory,scanner,storageFactory:()=>buildStorage(storageDirectory),imageStorage:localImages(storageDirectory),staticFile:f=>readFileSync(new URL('./public/'+f,import.meta.url))});return {...core,server:http.createServer(core.handle)}}
if(process.argv[1]===fileURLToPath(import.meta.url)){const config=inspect();if(config.errors.length)throw Error(config.errors.join('\n'));const port=Number(process.env.PORT||8788),origin=process.env.FG_ORIGIN||`http://127.0.0.1:${port}`;const app=makeApp({path:process.env.FG_DB||'platform.sqlite',origin,secure:origin.startsWith('https:'),syncMinutes:Number(process.env.FG_SYNC_MINUTES||0)});if(process.argv[2]==='create-admin'){const email=process.env.FG_ADMIN_EMAIL,password=process.env.FG_ADMIN_PASSWORD;if(!email||!password)throw Error('Cần biến môi trường FG_ADMIN_EMAIL và FG_ADMIN_PASSWORD.');app.createUser(email,'Quản trị viên',password,'admin');app.close();console.log('Đã tạo admin.');}else if(process.argv[2]==='enroll-admin-mfa'){const a=app.enrollAdmin(process.env.FG_ADMIN_EMAIL);app.close();console.log('Nhập khóa này vào ứng dụng xác thực, không chia sẻ: '+a.secret+'\n'+ 'otpauth://totp/FGAssets:'+encodeURIComponent(a.email)+'?secret='+a.secret+'&issuer=FGAssets&digits=6&period=30');console.log('Mã khôi phục một lần, lưu ngoại tuyến:\n'+a.recoveryCodes.join('\n'));}else app.server.listen(port,process.env.FG_BIND_HOST||'127.0.0.1',()=>console.log('FG Platform:',origin));}
