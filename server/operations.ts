import type {Express, Request} from 'express';
import {Router} from 'express';
import type {DatabaseSync, SQLInputValue} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {moderationAuthorization} from './moderation.ts';
import {realPhotoSql} from './photo-provenance.ts';

const memberKeys = '(SELECT ownerKey FROM account_photo_spaces UNION SELECT ownerKey FROM member_restrictions WHERE blocked=1)';
const publicPhotos = "visibility='PUBLIC' AND "+realPhotoSql();
const stages=['상담','협의','계약','종료'] as const;
const sources=['제휴','광고','기타'] as const;
const now=()=>new Date().toISOString();
function field(value:unknown,max:number){return typeof value==='string'&&value.trim().length<=max?value.trim():''}
function validDay(value:unknown):value is string {
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value;
}
function page(db:DatabaseSync, req:Request,sql:string,params:SQLInputValue[]=[]){
  const offset=Math.max(0,Math.min(1000000,Math.trunc(Number(req.query.offset)||0)));
  const rows=db.prepare(sql+' LIMIT 31 OFFSET ?').all(...params,offset);
  return {rows:rows.slice(0,30),hasMore:rows.length>30};
}
export function mountOperations(app:Express,db:DatabaseSync){
  db.exec(`
    CREATE TABLE IF NOT EXISTS ops_partners(id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE,contact TEXT NOT NULL,stage TEXT NOT NULL,note TEXT NOT NULL,revision INTEGER NOT NULL,updatedAt TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ops_settlements(id TEXT PRIMARY KEY,reference TEXT NOT NULL UNIQUE,day TEXT NOT NULL,source TEXT NOT NULL,partnerId TEXT REFERENCES ops_partners(id),amount INTEGER NOT NULL,note TEXT NOT NULL,createdAt TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ops_settlement_day ON ops_settlements(day);
  `);
  const router=Router();router.use(moderationAuthorization());
  const count=(sql:string)=>Number(db.prepare(sql).get()?.n||0);
  router.get('/summary',(_req,res)=>res.json({
    members:count('SELECT COUNT(*) n FROM '+memberKeys),
    blocked:count('SELECT COUNT(*) n FROM member_restrictions WHERE blocked=1'),
    photos:count('SELECT COUNT(*) n FROM human_events WHERE '+publicPhotos),
    reports:count('SELECT COUNT(*) n FROM photo_reports WHERE resolvedAt IS NULL'),
    places:count('SELECT COUNT(*) n FROM places WHERE isUserCreated=1'),
    businesses:count("SELECT COUNT(*) n FROM business_profiles WHERE status='pending'"),
    partners:count("SELECT COUNT(*) n FROM ops_partners WHERE stage='계약'"),
    revenue:count('SELECT sum(amount) n FROM ops_settlements'),
    entries:count('SELECT COUNT(*) n FROM ops_settlements')
  }));
  router.get('/members',(req,res)=>{
    const search=field(req.query.q,160);
    res.json(page(db,req,`SELECT k.ownerKey id,
      (SELECT h.authorName FROM human_events h WHERE h.ownerKey=k.ownerKey AND h.visibility='PUBLIC' AND ${realPhotoSql('h')} ORDER BY h.createdAt DESC,h.id LIMIT 1) displayName,coalesce(r.blocked,0) blocked,coalesce(r.revision,0) revision,coalesce(r.reason,'') reason,r.updatedAt,
      (SELECT COUNT(*) FROM human_events h WHERE h.ownerKey=k.ownerKey AND h.visibility='PUBLIC' AND ${realPhotoSql('h')}) photos
      FROM ${memberKeys} k LEFT JOIN member_restrictions r ON k.ownerKey=r.ownerKey
      WHERE instr(k.ownerKey,?)>0 OR instr(coalesce(displayName,''),?)>0 ORDER BY blocked DESC,k.ownerKey`,[search,search]));
  });
  router.put('/members/:id',(req,res)=>{
    const owner=String(req.params.id),{blocked,revision}=req.body||{},reason=field(req.body?.reason,500);
    if(typeof blocked!=='boolean'||!Number.isSafeInteger(revision)||!reason){res.status(400).json({error:'변경 상태와 처리 사유를 입력해 주세요.'});return}
    db.exec('BEGIN IMMEDIATE');
    try{
      if(!db.prepare('SELECT 1 FROM '+memberKeys+' WHERE ownerKey=?').get(owner)){db.exec('ROLLBACK');res.status(404).json({error:'등록된 토스 회원을 찾을 수 없어요.'});return}
      const old=db.prepare('SELECT blocked,revision FROM member_restrictions WHERE ownerKey=?').get(owner);
      if(Number(old?.revision??0)!==revision||Boolean(old?.blocked)===blocked){db.exec('ROLLBACK');res.status(409).json({error:'회원 상태가 변경됐어요. 목록을 새로고침해 주세요.'});return}
      const time=now();
      db.prepare('INSERT INTO member_restrictions VALUES(?,?,?,?,?) ON CONFLICT(ownerKey) DO UPDATE SET blocked=excluded.blocked,reason=excluded.reason,revision=excluded.revision,updatedAt=excluded.updatedAt').run(owner,Number(blocked),reason,revision+1,time);
      db.prepare('INSERT INTO member_reviews(ownerKey,blocked,reason,createdAt) VALUES(?,?,?,?)').run(owner,Number(blocked),reason,time);
      if(blocked)db.prepare('DELETE FROM app_sessions WHERE ownerKey=?').run(owner);
      db.exec('COMMIT');res.json({ok:true});
    }catch(e){db.exec('ROLLBACK');throw e}
  });
  router.get('/places',(req,res)=>res.json(page(db,req,`SELECT p.id,p.name,p.category,p.cityName,p.createdBy,p.createdAt,p.lat,p.lng,p.description,
    CASE WHEN b.id IS NOT NULL THEN '매장' WHEN c.placeId IS NOT NULL THEN '커뮤니티 오브젝트' ELSE '등록 명소' END kind
    FROM places p LEFT JOIN business_profiles b ON b.id=p.id LEFT JOIN community_objects c ON c.placeId=p.id
    WHERE p.isUserCreated=1 AND (instr(p.name,?) OR instr(p.cityName,?)) ORDER BY p.createdAt DESC,p.id`,[field(req.query.q,160),field(req.query.q,160)])));
  router.get('/partners',(req,res)=>res.json(page(db,req,'SELECT * FROM ops_partners WHERE instr(name,?) ORDER BY updatedAt DESC,id',[field(req.query.q,160)])));
  router.post('/partners',(req,res)=>{
    const name=field(req.body?.name,100),contact=field(req.body?.contact,160),note=field(req.body?.note,500);
    if(!name||!contact){res.status(400).json({error:'제휴사 이름과 담당 연락처를 입력해 주세요.'});return}
    const id=randomUUID(),r=db.prepare("INSERT INTO ops_partners VALUES(?,?,?,'상담',?,1,?) ON CONFLICT(name) DO NOTHING").run(id,name,contact,note,now());
    if(!r.changes){res.status(409).json({error:'이미 등록된 제휴사 이름이에요.'});return}res.status(201).json({id});
  });
  router.put('/partners/:id',(req,res)=>{
    const {revision,stage}=req.body||{},contact=field(req.body?.contact,160),note=field(req.body?.note,500);
    if(!contact||!stages.includes(stage)||!Number.isSafeInteger(revision)){res.status(400).json({error:'연락처와 제휴 상태를 확인해 주세요.'});return}
    const result=db.prepare('UPDATE ops_partners SET stage=?,contact=?,note=?,revision=revision+1,updatedAt=? WHERE id=? AND revision=?').run(stage,contact,note,now(),String(req.params.id),revision);
    if(!result.changes){res.status(409).json({error:'제휴 정보가 변경됐어요. 새로고침해 주세요.'});return}res.json({ok:true});
  });
  router.get('/revenue',(req,res)=>{
    const month=String(req.query.month??'');
    if(month&&!validDay(month+'-01')){res.status(400).json({error:'조회 월을 확인해 주세요.'});return}
    const where=' WHERE s.day LIKE ?',params=[month+'%'];
    res.json({...page(db,req,'SELECT s.*,p.name partner FROM ops_settlements s LEFT JOIN ops_partners p ON p.id=s.partnerId'+where+' ORDER BY s.day DESC,s.createdAt DESC,s.id',params),
      totals:db.prepare('SELECT source,sum(amount) amount,count(*) entries FROM ops_settlements s'+where+' GROUP BY source').all(...params)});
  });
  router.post('/revenue',(req,res)=>{
    const {source,amount,day}=req.body||{},reference=field(req.body?.reference,120),note=field(req.body?.note,500),partnerId=field(req.body?.partnerId,80)||null;
    if(!sources.includes(source)||!Number.isSafeInteger(amount)||!amount||Math.abs(amount)>1e12||!validDay(day)||!reference||!note||
       (source==='제휴'?!partnerId||!db.prepare('SELECT 1 FROM ops_partners WHERE id=?').get(partnerId):partnerId!==null)){
      res.status(400).json({error:'정산일, 금액, 증빙번호, 내용과 제휴사를 확인해 주세요.'});return}
    const id=randomUUID(),saved=db.prepare('INSERT INTO ops_settlements VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(reference) DO NOTHING').run(id,reference,day,source,partnerId,amount,note,now());
    if(!saved.changes){res.status(409).json({error:'이미 등록된 증빙번호예요.'});return}res.status(201).json({id});
  });
  app.use('/api/v2/admin/ops',router);
}
