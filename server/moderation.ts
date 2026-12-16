import type { Express, RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import {realPhotoSql} from './photo-provenance.ts';

export const REPORT_REASONS = ['선정적이거나 폭력적인 사진','개인정보·초상권 침해','저작권 침해','광고·도배','기타'] as const;
export const travelerKey = (value: unknown) => typeof value==='string' && /^[a-zA-Z0-9._:-]{8,160}$/.test(value) ? value : '';
export function initializeModeration(db:DatabaseSync) {
  const columns=db.prepare('PRAGMA table_info(human_events)').all() as {name:string}[];
  if(!columns.some(c=>c.name==='moderationStatus'))db.exec("ALTER TABLE human_events ADD COLUMN moderationStatus TEXT NOT NULL DEFAULT 'visible'");
  db.exec(`CREATE TABLE IF NOT EXISTS photo_reports (
    photoId TEXT NOT NULL REFERENCES human_events(id) ON DELETE CASCADE, reporterKey TEXT NOT NULL,
    reason TEXT NOT NULL, detail TEXT NOT NULL, createdAt TEXT NOT NULL, resolvedAt TEXT,
    PRIMARY KEY(photoId,reporterKey));
    CREATE TABLE IF NOT EXISTS moderation_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT, photoId TEXT NOT NULL, action TEXT NOT NULL,
    note TEXT NOT NULL, createdAt TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS photo_moderation_idx ON human_events(moderationStatus);`);
}
export function reportPhoto(db:DatabaseSync,photoId:string,reporter:string,reason:string,detail:string,threshold=3) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const photo=db.prepare("SELECT id,ownerKey,moderationStatus FROM human_events WHERE id=? AND visibility='PUBLIC'").get(photoId) as {ownerKey:string;moderationStatus:string}|undefined;
    if(!photo||photo.ownerKey===reporter)throw Error('신고할 공유 사진을 찾지 못했어요.');
    const inserted=db.prepare('INSERT OR IGNORE INTO photo_reports(photoId,reporterKey,reason,detail,createdAt) VALUES(?,?,?,?,?)').run(photoId,reporter,reason,detail,new Date().toISOString()).changes>0;
    const count=(db.prepare('SELECT COUNT(*) AS n FROM photo_reports WHERE photoId=? AND resolvedAt IS NULL').get(photoId) as {n:number}).n;
    if(count>=threshold&&photo.moderationStatus==='visible')db.prepare("UPDATE human_events SET moderationStatus='pending' WHERE id=?").run(photoId);
    db.exec('COMMIT');return {accepted:true,duplicate:!inserted,hidden:photo.moderationStatus!=='visible'||count>=threshold};
  }catch(e){db.exec('ROLLBACK');throw e;}
}
export function reviewPhoto(db:DatabaseSync,id:string,action:'restore'|'block',note:string) {
  db.exec('BEGIN IMMEDIATE');
  try {
    if(!db.prepare("SELECT id FROM human_events WHERE id=? AND (visibility='PUBLIC' OR EXISTS(SELECT 1 FROM photo_reports WHERE photoId=human_events.id))").get(id))throw Error('사진을 찾지 못했어요.');
    const now=new Date().toISOString();
    db.prepare('UPDATE human_events SET moderationStatus=? WHERE id=?').run(action==='restore'?'visible':'blocked',id);
    db.prepare('UPDATE photo_reports SET resolvedAt=? WHERE photoId=? AND resolvedAt IS NULL').run(now,id);
    db.prepare('INSERT INTO moderation_reviews(photoId,action,note,createdAt) VALUES(?,?,?,?)').run(id,action,note,now);
    db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
}
export function moderationAuthorization():RequestHandler {
  const secret=process.env.MODERATION_ADMIN_TOKEN||'';
  return (req,res,next)=>{
    const supplied=req.get('Authorization')?.replace(/^Bearer /,'')||'';
    if(secret.length<32||Buffer.byteLength(secret)!==Buffer.byteLength(supplied)||!timingSafeEqual(Buffer.from(secret),Buffer.from(supplied))){res.status(401).json({error:'관리자 인증이 필요해요.'});return;}
    res.set('Cache-Control','no-store');next();
  };
}
export function mountModeration(app:Express,db:DatabaseSync,uploads:string,seedImages:string) {
  initializeModeration(db);
  const raw=Number(process.env.PHOTO_REPORT_THRESHOLD||3),threshold=Number.isInteger(raw)&&raw>=1&&raw<=100?raw:3;
  const authorized=moderationAuthorization();
  app.get('/api/v2/moderation/policy',(_req,res)=>res.json({threshold,reasons:REPORT_REASONS}));
  app.post('/api/v2/photos/:id/report',(req,res)=>{
    const key=travelerKey(req.get('X-Traveler-Key')),reason=req.body?.reason,detail=req.body?.detail||'';
    if(!key||!REPORT_REASONS.includes(reason)||typeof detail!=='string'||detail.length>500){res.status(400).json({error:'신고 사유를 선택해 주세요. 설명은 500자까지 가능해요.'});return;}
    try{res.set('Cache-Control','no-store').json(reportPhoto(db,String(req.params.id),key,reason,detail.trim(),threshold));}catch(e){res.status(404).json({error:(e as Error).message});}
  });
  app.get('/api/v2/admin/reports',authorized,(req,res)=>{
    const all=req.query.scope==='photos';
    const status=['pending','blocked','visible'].includes(String(req.query.status))?String(req.query.status):'pending';
    const offset=Math.max(0,Math.min(10000,Math.trunc(Number(req.query.offset)||0)));
    const rows=db.prepare(`SELECT h.id,h.title,h.memo,h.authorName,h.moderationStatus,h.createdAt,
      (SELECT COUNT(*) FROM photo_reports r WHERE r.photoId=h.id AND r.resolvedAt IS NULL) AS openReports
      FROM human_events h WHERE h.moderationStatus=? AND ${all?"h.visibility='PUBLIC' AND "+realPhotoSql('h'):'EXISTS(SELECT 1 FROM photo_reports r WHERE r.photoId=h.id)'}
      ORDER BY openReports DESC,h.createdAt DESC LIMIT 25 OFFSET ?`).all(status,offset);
    res.json({photos:rows,threshold,hasMore:rows.length===25});
  });
  app.get('/api/v2/admin/photos/:id',authorized,(req,res)=>{
    const photo=db.prepare(`SELECT id,title,memo,authorName,moderationStatus,CASE WHEN ownerKey LIKE 'toss-%' THEN ownerKey END memberId FROM human_events WHERE id=? AND (visibility='PUBLIC' OR EXISTS(SELECT 1 FROM photo_reports WHERE photoId=human_events.id))`).get(String(req.params.id));
    if(!photo){res.sendStatus(404);return;}
    res.json({photo,reports:db.prepare('SELECT reason,detail,createdAt,resolvedAt FROM photo_reports WHERE photoId=? ORDER BY createdAt DESC').all(String(req.params.id)),reviews:db.prepare('SELECT action,note,createdAt FROM moderation_reviews WHERE photoId=? ORDER BY id DESC').all(String(req.params.id))});
  });
  app.get('/api/v2/admin/photos/:id/image',authorized,(req,res)=>{
    const photo=db.prepare("SELECT photoUrl FROM human_events WHERE id=? AND (visibility='PUBLIC' OR EXISTS(SELECT 1 FROM photo_reports WHERE photoId=human_events.id))").get(String(req.params.id)) as {photoUrl:string}|undefined;
    if(!photo){res.sendStatus(404);return;}
    if(photo.photoUrl.startsWith('/api/v2/travel-diaries/')){
      const image=db.prepare('SELECT image FROM travel_diary_stops WHERE postId=? AND publicPhoto=1 AND image IS NOT NULL ORDER BY position LIMIT 1').get(String(req.params.id))?.image;
      if (!(image instanceof Uint8Array)) {res.sendStatus(404);return;}
      res.set('X-Content-Type-Options','nosniff').type('jpeg').send(Buffer.from(image));return;
    }
    const root=photo.photoUrl.startsWith('/uploads/')?uploads:photo.photoUrl.startsWith('/seed-images/')?seedImages:null;
    if(!root){res.status(404).json({error:'외부 사진은 안전한 내부 미리보기를 제공하지 않아요.'});return;}
    res.sendFile(path.basename(photo.photoUrl),{root,dotfiles:'deny',cacheControl:false},err=>{if(err&&!res.headersSent)res.sendStatus(404)});
  });
  app.put('/api/v2/admin/photos/:id/review',authorized,(req,res)=>{
    const {action,note}=req.body||{};
    if(!['restore','block'].includes(action)||typeof note!=='string'||!note.trim()||note.length>500){res.status(400).json({error:'처리 결과와 검토 사유(500자 이내)를 남겨 주세요.'});return;}
    try{reviewPhoto(db,String(req.params.id),action,note.trim());res.json({ok:true,status:action==='restore'?'visible':'blocked'});}catch(e){res.status(404).json({error:(e as Error).message});}
  });
  // Gate original URLs too: hiding only feed JSON would leave a public image bypass.
  const mediaGuard:RequestHandler=(req,res,next)=>{
    let url:string;try{url=decodeURIComponent(req.path);}catch{res.sendStatus(400);return;}
    if(!/^\/(uploads|seed-images)\/[^/\\]+$/i.test(url)||url.includes('..')){res.sendStatus(404);return;}
    const photo=db.prepare('SELECT moderationStatus,visibility FROM human_events WHERE lower(photoUrl)=lower(?)').get(url) as {moderationStatus:string;visibility:string}|undefined;
    res.set('Cache-Control','no-store');
    if(!photo){res.sendStatus(404);return;}
    if(photo&&(photo.moderationStatus!=='visible'||photo.visibility!=='PUBLIC')){res.sendStatus(404);return;}
    next();
  };
  app.use((req,res,next)=>/^\/(uploads|seed-images)\//i.test(req.path)?mediaGuard(req,res,next):next());
}
