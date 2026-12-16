import type { Express,RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { createHash,randomBytes,timingSafeEqual } from 'node:crypto';
import { createTossExchange,type TossExchange } from './toss-provider.ts';
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export type AuthConfig={mode:'device'|'toss';appName:string;environment:'DEFAULT'|'SANDBOX';certPath:string;keyPath:string;unlinkUser:string;unlinkPassword:string};
export function authConfig(env:NodeJS.ProcessEnv=process.env):AuthConfig{
  if(env.AUTH_MODE&&!['device','toss'].includes(env.AUTH_MODE))throw Error('AUTH_MODE must be device or toss');
  if(env.TOSS_ENVIRONMENT&&!['DEFAULT','SANDBOX'].includes(env.TOSS_ENVIRONMENT))throw Error('TOSS_ENVIRONMENT must be DEFAULT or SANDBOX');
  const config:AuthConfig={mode:env.AUTH_MODE==='toss'?'toss':'device',appName:env.TOSS_APP_NAME||'',environment:env.TOSS_ENVIRONMENT==='SANDBOX'?'SANDBOX':'DEFAULT',certPath:env.TOSS_MTLS_CERT_PATH||'',keyPath:env.TOSS_MTLS_KEY_PATH||'',unlinkUser:env.TOSS_UNLINK_USER||'',unlinkPassword:env.TOSS_UNLINK_PASSWORD||''};
  if(config.mode==='toss'&&(!/^[a-z0-9][a-z0-9-]{1,60}$/.test(config.appName)||!config.certPath||!config.keyPath||!config.unlinkUser||config.unlinkPassword.length<24))throw Error('Toss mode requires appName, mTLS certificate/key paths and unlink callback credentials. See TOSS_INTEGRATION.md.');
  return config;
}
export function accountKey(appName:string,userKey:string){return 'toss-'+hash(appName+':'+userKey).slice(0,40)}
export function initializeAuth(db:DatabaseSync){db.exec(`
  CREATE TABLE IF NOT EXISTS app_sessions(tokenHash TEXT PRIMARY KEY,ownerKey TEXT NOT NULL,expiresAt INTEGER NOT NULL,createdAt INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS session_owner_idx ON app_sessions(ownerKey);
  CREATE TABLE IF NOT EXISTS account_photo_spaces(ownerKey TEXT PRIMARY KEY,space TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS member_restrictions(ownerKey TEXT PRIMARY KEY, blocked INTEGER NOT NULL, reason TEXT NOT NULL, revision INTEGER NOT NULL, updatedAt TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS member_reviews(id INTEGER PRIMARY KEY,ownerKey TEXT NOT NULL,blocked INTEGER NOT NULL,reason TEXT NOT NULL,createdAt TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS toss_login_codes(codeHash TEXT PRIMARY KEY,createdAt INTEGER NOT NULL);
`)}
function equalSecret(a:string,b:string){const left=Buffer.from(a),right=Buffer.from(b);return left.length===right.length&&timingSafeEqual(left,right)}
export function mountTossAuth(app:Express,db:DatabaseSync,config=authConfig(),exchange?:TossExchange,now=Date.now){
  initializeAuth(db);
  const provider=exchange||(config.mode==='toss'?createTossExchange(config.certPath,config.keyPath):undefined);
  const allowedOrigins=new Set(config.appName?[`https://${config.appName}.apps.tossmini.com`,`https://${config.appName}.private-apps.tossmini.com`]:[]);
  app.use('/api',(req,res,next)=>{
    const origin=req.get('Origin');
    if(origin&&allowedOrigins.has(origin)){
      res.locals.allowedTossOrigin=true;
      res.set('Access-Control-Allow-Origin',origin).vary('Origin');
      res.set('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.set('Access-Control-Allow-Headers','Content-Type,Authorization,X-Traveler-Key,X-Photo-Record');
      if(req.method==='OPTIONS'){res.sendStatus(204);return;}
    }else if(config.mode==='toss'&&origin){
      // API requests from unlisted browser origins must not carry account actions.
      const sameOrigin=origin===`${req.protocol}://${req.get('host')}`;
      if(!sameOrigin){res.status(403).json({error:'허용되지 않은 앱 주소예요.'});return;}
    }
    next();
  });
  function session(req:Parameters<RequestHandler>[0]){
    const bearer=req.get('Authorization')||'';
    if(!/^Bearer [a-f0-9]{64}$/.test(bearer))return undefined;
    return db.prepare('SELECT ownerKey,expiresAt FROM app_sessions WHERE tokenHash=? AND expiresAt>?').get(hash(bearer.slice(7)),now()) as {ownerKey:string;expiresAt:number}|undefined;
  }
  function photoSpace(owner:string) {
    const row=db.prepare('SELECT space FROM account_photo_spaces WHERE ownerKey=?').get(owner);
    if(row)return String(row.space);
    const space=randomBytes(16).toString('hex');
    const created=db.prepare('INSERT INTO account_photo_spaces VALUES(?,?) ON CONFLICT(ownerKey) DO NOTHING').run(owner,space);
    if(created.changes)return space;
    return String(db.prepare('SELECT space FROM account_photo_spaces WHERE ownerKey=?').get(owner)!.space);
  }
  app.get('/api/v2/auth/config',(_req,res)=>res.set('Cache-Control','no-store').json({mode:config.mode,loginAvailable:!!provider}));
  app.get('/api/v2/auth/session',(req,res)=>{
    const current=session(req);res.set('Cache-Control','no-store').status(current?200:401).json(current?{...current,photoSpace:photoSpace(current.ownerKey)}:{error:'토스로 로그인해 주세요.'});
  });
  // Bounded in-memory throttling; raw codes and tokens never appear in logs or storage.
  const attempts=new Map<string,{count:number;until:number}>();
  app.post('/api/v2/auth/toss',async(req,res)=>{
    res.set('Cache-Control','no-store');
    if(config.mode!=='toss'||!provider){res.status(503).json({error:'토스 로그인 연결을 준비 중이에요.'});return;}
    const {authorizationCode,referrer}=req.body||{};
    if(typeof authorizationCode!=='string'||!authorizationCode||authorizationCode.length>2048||referrer!==config.environment){res.status(400).json({error:'로그인 환경을 확인하고 다시 시도해 주세요.'});return;}
    const time=now(),ip=req.ip||'unknown';
    for(const [key,item] of attempts)if(item.until<=time)attempts.delete(key);
    const limit=attempts.get(ip)||{count:0,until:time+60000};
    if(limit.count>=10||(!attempts.has(ip)&&attempts.size>=10000)){res.status(429).json({error:'잠시 후 다시 로그인해 주세요.'});return;}
    limit.count++;attempts.set(ip,limit);
    db.prepare('DELETE FROM toss_login_codes WHERE createdAt<?').run(time-15*60000);
    db.prepare('DELETE FROM app_sessions WHERE expiresAt<=?').run(time);
    const codeHash=hash(authorizationCode);
    if(db.prepare('INSERT OR IGNORE INTO toss_login_codes VALUES(?,?)').run(codeHash,time).changes===0){res.status(409).json({error:'이미 사용한 로그인 요청이에요. 토스 로그인을 다시 눌러 주세요.'});return;}
    try{
      const identity=await provider(authorizationCode,referrer);
      if(!/^\d{1,30}$/.test(identity.userKey)||!Number.isFinite(identity.expiresIn)||identity.expiresIn<=0)throw Error();
      const ownerKey=accountKey(config.appName,identity.userKey),token=randomBytes(32).toString('hex');
      if(db.prepare('SELECT 1 FROM member_restrictions WHERE ownerKey=? AND blocked=1').get(ownerKey)){
        res.status(403).json({error:'이용이 제한된 계정이에요.'});return;
      }
      const expiresAt=now()+Math.min(identity.expiresIn,3600)*1000;
      db.exec('BEGIN IMMEDIATE');
      let space:string;
      try {
        space=photoSpace(ownerKey);
        db.prepare('INSERT INTO app_sessions VALUES(?,?,?,?)').run(hash(token),ownerKey,expiresAt,now());
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
      res.json({token,ownerKey,expiresAt,photoSpace:space});
    }catch{res.status(502).json({error:'토스 로그인을 완료하지 못했어요. 로그인 버튼을 다시 눌러 주세요.'});}
  });
  app.post('/api/v2/auth/logout',(req,res)=>{
    const auth=req.get('Authorization')||'';if(auth.startsWith('Bearer '))db.prepare('DELETE FROM app_sessions WHERE tokenHash=?').run(hash(auth.slice(7)));
    res.set('Cache-Control','no-store').json({ok:true});
  });
  const unlink:RequestHandler=(req,res)=>{
    if(config.mode!=='toss'||!config.unlinkUser||config.unlinkPassword.length<24){res.sendStatus(503);return;}
    const expected='Basic '+Buffer.from(config.unlinkUser+':'+config.unlinkPassword).toString('base64');
    if(!equalSecret(req.get('Authorization')||'',expected)){res.sendStatus(401);return;}
    const data=req.method==='GET'?req.query:req.body;
    if(!data||!/^\d{1,30}$/.test(String(data.userKey))||!['UNLINK','WITHDRAWAL_TERMS','WITHDRAWAL_TOSS'].includes(data.referrer)){res.sendStatus(400);return;}
    const owner=accountKey(config.appName,String(data.userKey));
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM app_sessions WHERE ownerKey=?').run(owner);
      db.prepare('DELETE FROM account_photo_spaces WHERE ownerKey=?').run(owner);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.set('Cache-Control','no-store').json({ok:true});
  };
  app.get('/api/v2/auth/toss/unlink',unlink);app.post('/api/v2/auth/toss/unlink',unlink);
  // Resolve identity before any purchase, recommendation, report or upload route.
  app.use('/api/v2',(req,res,next)=>{
    if(config.mode!=='toss'||req.path.startsWith('/admin/')){next();return;}
    const current=session(req),owner=current?.ownerKey||'';
    if(owner)res.set('Cache-Control','no-store');
    req.headers['x-traveler-key']=owner;
    req.query.viewerKey=owner||'anonymous-public';
    res.locals.accountMode='toss';res.locals.authOwner=owner;
    const needsLogin=!['GET','HEAD','OPTIONS'].includes(req.method)||req.path==='/my-shares'||req.path==='/wallet'||req.path.startsWith('/purchases/')||req.path==='/exploration/progress'||req.query.mine==='true';
    if(!owner&&needsLogin){res.status(401).json({error:'토스로 로그인해 주세요.'});return;}
    next();
  });
}
