import https from 'node:https';
import fs from 'node:fs';
export type TossIdentity={userKey:string;expiresIn:number};
export type TossExchange=(authorizationCode:string,referrer:'DEFAULT'|'SANDBOX')=>Promise<TossIdentity>;
export const TOSS_API='https://apps-in-toss-api.toss.im';
const PREFIX='/api-partner/v1/apps-in-toss/user/oauth2/';
// No caller-controlled URL, certificate, TLS options or forwarded response bodies.
export function createTossExchange(certPath:string,keyPath:string):TossExchange{
  const agent=new https.Agent({cert:fs.readFileSync(certPath),key:fs.readFileSync(keyPath),rejectUnauthorized:true,keepAlive:true,maxSockets:4});
  async function call(endpoint:'generate-token'|'login-me',body?:unknown,accessToken?:string):Promise<Record<string,unknown>>{
    const payload=body?JSON.stringify(body):undefined;
    return new Promise((resolve,reject)=>{
      const req=https.request(TOSS_API+PREFIX+endpoint,{agent,method:payload?'POST':'GET',headers:{Accept:'application/json',...(payload?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}:{}),...(accessToken?{Authorization:'Bearer '+accessToken}:{})}},res=>{
        let size=0;const chunks:Buffer[]=[];
        res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>128*1024)req.destroy(Error('Toss response too large'));else chunks.push(chunk)});
        res.on('error',()=>reject(Error('토스 로그인 응답을 받지 못했어요.')));
        res.on('end',()=>{
          try{const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
            if(res.statusCode!==200||data.resultType!=='SUCCESS'||!data.success||typeof data.success!=='object')throw Error();
            resolve(data.success);
          }catch{reject(Error('토스 인증을 완료하지 못했어요. 다시 로그인해 주세요.'))}
        });
      });
      const deadline=setTimeout(()=>req.destroy(Error('Toss request timed out')),12000);deadline.unref();
      req.on('close',()=>clearTimeout(deadline));
      req.on('error',()=>reject(Error('토스 로그인 연결이 지연되고 있어요. 다시 시도해 주세요.')));
      req.end(payload);
    });
  }
  return async(authorizationCode,referrer)=>{
    const token=await call('generate-token',{authorizationCode,referrer});
    if(typeof token.accessToken!=='string'||!token.accessToken||typeof token.expiresIn!=='number'||token.expiresIn<=0)throw Error('토스 로그인 응답을 확인하지 못했어요.');
    const me=await call('login-me',undefined,token.accessToken);
    // Only the opaque user identifier is used. Name, phone, access/refresh tokens are not stored.
    if(!(typeof me.userKey==='string'&&/^\d{1,30}$/.test(me.userKey))&&!(typeof me.userKey==='number'&&Number.isSafeInteger(me.userKey)&&me.userKey>0))throw Error('토스 사용자 정보를 확인하지 못했어요.');
    return {userKey:String(me.userKey),expiresIn:token.expiresIn};
  };
}
