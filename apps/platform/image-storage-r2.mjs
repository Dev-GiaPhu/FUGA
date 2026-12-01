export function r2Images(bucket){const key=k=>{if(!/^[a-f0-9]{64}$/.test(k))throw Error('Key ảnh sai.');return 'images/'+k};
 return {async put(k,data,sha256){await bucket.put(key(k),data,{sha256,customMetadata:{sha256},httpMetadata:{contentType:'image/jpeg'}})},async get(k){const o=await bucket.get(key(k));if(!o||o.size>786432)return null;return Buffer.from(await o.arrayBuffer())},async remove(k){await bucket.delete(key(k))}}
}
