import {openSync,readSync,closeSync} from 'node:fs';
import {badZip,validateZipReader} from './zip-structure.mjs';
export function validateZip(path,size){const fd=openSync(path,'r');try{return validateZipReader((pos,n)=>{if(!Number.isSafeInteger(pos)||pos<0||pos+n>size)badZip();const b=Buffer.alloc(n);if(readSync(fd,b,0,n,pos)!==n)badZip();return b},size)}finally{closeSync(fd)}}
