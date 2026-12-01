import {createHmac,timingSafeEqual} from 'node:crypto';
// Chỉ dùng API máy chủ; trình duyệt không được xác nhận đã thanh toán.
const signature=(data,key)=>createHmac('sha256',key).update(data).digest('hex');
export function payosProvider(env=process.env,request=fetch){
 if(env.FG_ENABLE_REAL_PAYMENTS!=='yes'||env.FG_COMMERCE_APPROVED!=='yes')return null;
 const client=env.PAYOS_CLIENT_ID,key=env.PAYOS_API_KEY,checksum=env.PAYOS_CHECKSUM_KEY;
 if(!client||!key||!checksum||!env.FG_ORIGIN?.startsWith('https://'))throw Error('Cần cấu hình payOS và HTTPS trước khi bật thanh toán.');
 const root='https://api-merchant.payos.vn/v2/payment-requests';
 async function call(path,body){const r=await request(root+path,{method:body?'POST':'GET',headers:{'x-client-id':client,'x-api-key':key,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(15000)});const j=await r.json();if(!r.ok||j.code!=='00'||!j.data)throw Object.assign(Error('Không thể đối soát với payOS.'),{status:502});return j.data}
 return {
  async create(order){const amount=order.amount,orderCode=order.id,description='FG '+order.id,returnUrl=env.FG_ORIGIN+'/#payments',cancelUrl=returnUrl;const data={amount,cancelUrl,description,orderCode,returnUrl};const raw=Object.keys(data).sort().map(k=>k+'='+data[k]).join('&');const d=await call('',{...data,signature:signature(raw,checksum)});return {id:d.paymentLinkId,url:d.checkoutUrl}},
  async get(order){const d=await call('/'+order.id);return {id:d.id,orderCode:d.orderCode,amount:d.amount,amountPaid:d.amountPaid,status:d.status,transactions:d.transactions}},
  // Webhook chỉ là tín hiệu; giao dịch phải được kiểm tra lại qua API GET.
  verify(payload){const data=payload?.data;if(!data||typeof data!=='object'||Array.isArray(data)||!/^[a-f0-9]{64}$/i.test(payload.signature||''))return false;const raw=Object.keys(data).sort().map(k=>{const v=data[k];return k+'='+(v===null||v===undefined?'':typeof v==='object'?JSON.stringify(v):String(v))}).join('&');return timingSafeEqual(Buffer.from(signature(raw,checksum),'hex'),Buffer.from(payload.signature,'hex'))}
 };
}
