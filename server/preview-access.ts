import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import express from 'express';

const loginPath='/__preview/login';
const cookieName='travel_preview';
const sessionMs=12*60*60*1000;
const attemptWindow=10*60*1000;
const maxAttempts=8;

function gatePage(message='') {
  return `<!doctype html><html lang="ko"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow"><title>여행살롱 · 공유 테스트</title>
  <style>
    *{box-sizing:border-box}body{min-height:100dvh;margin:0;padding:24px;display:grid;place-items:center;background:#edf3ec;color:#203a33;font:1rem/1.5 system-ui,sans-serif}
    main{width:min(100%,420px);padding:clamp(24px,6vw,40px);border:1px solid #d6e3dc;border-radius:24px;background:#fffdf8;box-shadow:0 12px 36px #203a3312}
    h1{font-size:2rem;margin:0}p{margin:8px 0 24px}form{display:grid;gap:10px}label{font-weight:650}input,button{width:100%;min-height:48px;border-radius:10px;font:inherit;padding:10px 14px}
    input{border:1px solid #8da49a;background:white;color:inherit}button{border:0;background:#285648;color:white;font-weight:650;cursor:pointer}input:focus-visible,button:focus-visible{outline:3px solid #377f69;outline-offset:3px}[role=alert]{color:#943b29;margin:0}
  </style><main><h1>여행살롱</h1><p>공유받은 비밀번호를 입력해 테스트에 참여하세요.</p>
  <form method="post" action="${loginPath}"><label for="pin">테스트 비밀번호</label>
  <input id="pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="4" pattern="[0-9]{4}" required>
  ${message?`<p role="alert">${message}</p>`:''}<button type="submit">들어가기</button></form></main></html>`;
}

export function mountPreviewAccess(app:express.Express,pin?:string) {
  if(pin===undefined){
    if(process.env.SHARE_TEST_MODE==='true')throw new Error('PREVIEW_ACCESS_PIN is required in share test mode.');
    return;
  }
  if(!/^\d{4}$/.test(pin))throw new Error('PREVIEW_ACCESS_PIN must contain four digits.');

  const key=randomBytes(32);
  const sign=(value:string)=>createHmac('sha256',key).update(value).digest('base64url');
  const matches=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
  const attempts=new Map<string,{count:number;expires:number}>();

  // Render terminates HTTPS and forwards from one trusted hop.
  if(process.env.RENDER==='true')app.set('trust proxy',1);

  app.post(loginPath,express.urlencoded({extended:false,limit:'1kb',parameterLimit:1}),(req,res)=>{
    res.set('Cache-Control','no-store');
    const now=Date.now();
    for(const [address,entry] of attempts)if(entry.expires<=now)attempts.delete(address);
    const address=req.ip??'';
    const attempt=attempts.get(address)??{count:0,expires:now+attemptWindow};
    if(attempt.count>=maxAttempts||(!attempts.has(address)&&attempts.size>=4096)){
      res.set('Retry-After',String(Math.ceil(attemptWindow/1000))).status(429).send(gatePage('입력 횟수를 초과했어요. 잠시 뒤 다시 시도해 주세요.'));
      return;
    }
    const entered=req.body?.pin;
    if(typeof entered!=='string'||!/^\d{4}$/.test(entered)||!matches(entered,pin)){
      attempts.set(address,{...attempt,count:attempt.count+1});
      res.status(401).send(gatePage('비밀번호를 다시 확인해 주세요.'));
      return;
    }
    attempts.delete(address);
    const value=`${now+sessionMs}.${randomBytes(16).toString('base64url')}`;
    res.cookie(cookieName,`${value}.${sign(value)}`,{httpOnly:true,secure:req.secure,sameSite:'lax',path:'/',maxAge:sessionMs});
    res.redirect(303,'/');
  });

  app.use((req,res,next)=>{
    if(req.path==='/api/v2/health'&&(req.method==='GET'||req.method==='HEAD')){next();return;}
    res.set('Cache-Control','private, no-store');
    res.set('X-Robots-Tag','noindex, nofollow');
    res.vary('Cookie');
    const cookie=req.headers.cookie?.split(/;\s*/).find(part=>part.startsWith(`${cookieName}=`))?.slice(cookieName.length+1);
    if(cookie&&/^\d{13}\.[\w-]{22}\.[\w-]{43}$/.test(cookie)){
      const [expires,nonce,signature]=cookie.split('.');
      if(Number(expires)>Date.now()&&matches(signature,sign(`${expires}.${nonce}`))){next();return;}
    }
    if((req.method==='GET'||req.method==='HEAD')&&req.accepts('html')&&req.path==='/'){
      res.send(gatePage());
      return;
    }
    res.status(401).json({error:'테스트 비밀번호를 입력해 주세요.'});
  });
}
