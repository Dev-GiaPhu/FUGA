import test from 'node:test';import assert from 'node:assert/strict';import {verifyPreview} from '../scripts/verify-live-preview.mjs';
test('Live gate rejects empty asset catalog and wrong version, checks free and auth',async()=>{
 let total=39,version='test';
 const request=async url=>{const p=new URL(url),response=p.pathname==='/api/health'?{ok:true,version}:p.pathname==='/api/bootstrap'?{version,freeMode:true,commerceEnabled:false,me:null}:p.pathname==='/api/catalog'?p.searchParams.get('kind')==='asset'?{total,items:total?[{kind:'asset',title:'Asset',sourceOnly:true,source:'https://assetstore.unity.com/packages/asset-1'}]:[]}:{total:0,items:[]}:p.pathname==='/api/forum'?{items:[]}:p.pathname==='/api/jam-contests'?{items:[]}:null;return Response.json(response||{error:'Login required'},{status:response?200:401});};
 assert.equal((await verifyPreview({version:'test',request})).assets,39);total=0;await assert.rejects(verifyPreview({version:'test',request}),/Asset Store vẫn trống/);total=39;version='old';await assert.rejects(verifyPreview({version:'test',request}),/Version/);
});
