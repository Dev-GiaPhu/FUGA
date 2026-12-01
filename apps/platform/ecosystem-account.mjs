// Chia sẻ trạng thái tài khoản tối thiểu với ba hostname chính thức, không chia sẻ cookie/session token.
export const ecosystemOrigins=Object.freeze(['https://fgassets.id.vn','https://freegames.fgassets.id.vn','https://ideaforge.fgassets.id.vn']);
export function accountStatus(req,res,{origin,session,json}){
 const requested=req.headers.origin;if(req.method!=='GET'||origin!=='https://platform.fgassets.id.vn'||!ecosystemOrigins.includes(requested))return json({error:'Nguồn không được phép.'},403);
 res.setHeader('Access-Control-Allow-Origin',requested);res.setHeader('Access-Control-Allow-Credentials','true');res.setHeader('Vary','Origin');res.setHeader('Cross-Origin-Resource-Policy','same-site');
 const u=session(req);return json({signedIn:!!u,name:u?.name??null,accountUrl:origin+'/#portfolio'});
}
