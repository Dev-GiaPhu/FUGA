import {mkdirSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs';import {join,resolve} from 'node:path';
export function localImages(directory){const root=resolve(directory);mkdirSync(root,{recursive:true,mode:0o700});const path=k=>{if(!/^[a-f0-9]{64}$/.test(k))throw Error('Key ảnh sai.');return join(root,k)};
 return {async put(k,data){writeFileSync(path(k),data,{flag:'wx',mode:0o600})},async get(k){try{return readFileSync(path(k))}catch(e){if(e.code==='ENOENT')return null;throw e}},async remove(k){try{unlinkSync(path(k))}catch(e){if(e.code!=='ENOENT')throw e}}}
}
