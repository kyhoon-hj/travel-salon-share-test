import {featureTags} from '../src/mobile/placeOptions.ts';
import type {Express,Request,Response} from 'express';
import type {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {moderationAuthorization,travelerKey} from './moderation.ts';
import {BUSINESS_COVER_LIMIT,BUSINESS_CURRENCIES,BUSINESS_ITEM_LIMIT,BUSINESS_KINDS,BUSINESS_LANGUAGES,BUSINESS_MEDIA_LIMITS,isNaverPlaceUrl,type BusinessDetails,type BusinessDraft,type BusinessMediaRef,type BusinessRecord,type BusinessSnapshot} from '../src/mobile/businessTypes.ts';
import type {Place} from '../src/types/world.ts';
import {canBookBusiness,REQUEST_MODES,type RequestMode} from '../src/mobile/businessRequestTypes.ts';

class BusinessError extends Error {status:number;constructor(message:string,status=400){super(message);this.status=status}}
type Row={id:string;ownerKey:string;requestId:string;requestHash:string;claimKey:string;status:BusinessRecord['status'];revision:number;draftJson:string;publishedJson:string|null;reviewNote:string;createdAt:string;updatedAt:string;intakeMode?:RequestMode};
export function initializeBusinesses(db:DatabaseSync){db.exec(`
  CREATE TABLE IF NOT EXISTS business_profiles(id TEXT PRIMARY KEY,ownerKey TEXT NOT NULL,requestId TEXT NOT NULL,requestHash TEXT NOT NULL,claimKey TEXT NOT NULL,status TEXT NOT NULL,revision INTEGER NOT NULL,draftJson TEXT NOT NULL,publishedJson TEXT,reviewNote TEXT NOT NULL DEFAULT '',createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL,UNIQUE(ownerKey,requestId));
  CREATE INDEX IF NOT EXISTS business_owner_idx ON business_profiles(ownerKey);
  CREATE INDEX IF NOT EXISTS business_claim_idx ON business_profiles(claimKey);
  CREATE TABLE IF NOT EXISTS business_reviews(id INTEGER PRIMARY KEY AUTOINCREMENT,businessId TEXT NOT NULL REFERENCES business_profiles(id),revision INTEGER NOT NULL,action TEXT NOT NULL,note TEXT NOT NULL,snapshotHash TEXT NOT NULL,createdAt TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS business_covers(businessId TEXT NOT NULL REFERENCES business_profiles(id),photoKey TEXT NOT NULL,body BLOB NOT NULL,PRIMARY KEY(businessId,photoKey));
  CREATE TABLE IF NOT EXISTS business_request_settings(businessId TEXT PRIMARY KEY REFERENCES business_profiles(id),mode TEXT NOT NULL CHECK(mode IN ('ask','book','off')));
`)}
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
function text(value:unknown,max:number,min=0){if(typeof value!=='string'||value.trim().length<min||value.length>max)throw new BusinessError('이름·소개·주소·검토용 연락처를 확인해 주세요.');return value.trim()}
function url(value:unknown){const s=text(value??'',500);if(!s)return '';try{const u=new URL(s);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error();return u.href}catch{throw new BusinessError('링크는 http 또는 https 주소로 입력해 주세요.')}}
function object(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new BusinessError('방문 안내 정보를 확인해 주세요.');
  return value as Record<string,unknown>;
}
function optionalText(value:unknown,max:number){return text(value??'',max)||undefined;}
function clock(value:unknown){
  const time=optionalText(value,5);
  if(time&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))throw new BusinessError('시간을 다시 선택해 주세요.');
  return time;
}
function eventTime(value:unknown){
  const time=optionalText(value,16);
  if(!time||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))throw new BusinessError('행사 시작과 종료 일시를 입력해 주세요.');
  const check=new Date(time+'Z');
  if(!Number.isFinite(check.getTime())||check.toISOString().slice(0,16)!==time)throw new BusinessError('행사 날짜를 확인해 주세요.');
  return time;
}
function amount(value:unknown,max:number,integer=false){
  if(value===undefined)return;
  if(typeof value!=='number'||!Number.isFinite(value)||value<(integer?1:0)||value>max||(integer?!Number.isInteger(value):Math.round(value*100)/100!==value))throw new BusinessError('가격 또는 이용 인원을 확인해 주세요.');
  return value;
}
function detailsFor(value:unknown,kind:BusinessDraft['kind']):BusinessDetails|undefined{
  if(value===undefined&&kind!=='행사')return undefined;
  if(value===undefined)throw new BusinessError('행사 시작과 종료 일시를 입력해 주세요.');
  const d=object(value),currency=d.currency as BusinessDetails['currency'];
  if(!BUSINESS_CURRENCIES.includes(currency))throw new BusinessError('가격 통화를 선택해 주세요.');
  if(!Array.isArray(d.languages)||!d.languages.every(code=>typeof code==='string'&&Object.hasOwn(BUSINESS_LANGUAGES,code)))throw new BusinessError('안내 언어를 확인해 주세요.');
  const languages=[...new Set(d.languages)] as BusinessDetails['languages'];
  const timezone=text(d.timezone,60,1);
  try{new Intl.DateTimeFormat('en',{timeZone:timezone});}catch{throw new BusinessError('장소의 시간대를 선택해 주세요.');}
  if(!Array.isArray(d.items)||d.items.length>BUSINESS_ITEM_LIMIT)throw new BusinessError(`대표 항목은 ${BUSINESS_ITEM_LIMIT}개까지 등록할 수 있어요.`);
  const items=d.items.map(value=>{
    const item=object(value);
    const time=kind==='행사'?clock(item.time):undefined;
    const capacity=['숙소','체험','행사'].includes(kind)?amount(item.capacity,100000,true):undefined;
    return {name:text(item.name,60,1),price:amount(item.price,100000000),capacity,time,note:optionalText(item.note,160)};
  });
  const base={currency,languages,timezone,items,visitNotes:optionalText(d.visitNotes,400),bookingPolicy:optionalText(d.bookingPolicy,400)};
  if(kind==='숙소')return {...base,checkIn:clock(d.checkIn),checkOut:clock(d.checkOut)};
  if(kind==='행사'){
    const eventStart=eventTime(d.eventStart),eventEnd=eventTime(d.eventEnd);
    if(eventEnd<=eventStart)throw new BusinessError('행사 종료는 시작보다 뒤여야 해요.');
    return {...base,eventStart,eventEnd};
  }
  return base;
}
export function validateBusiness(input:unknown):BusinessDraft {
  if(!input||typeof input!=='object')throw new BusinessError('매장 정보를 확인해 주세요.');const d=input as Record<string,unknown>;
  if(!BUSINESS_KINDS.includes(d.kind as BusinessDraft['kind'])||typeof d.lat!=='number'||typeof d.lng!=='number'||!Number.isFinite(d.lat)||!Number.isFinite(d.lng)||Math.abs(d.lat)>85||Math.abs(d.lng)>180)throw new BusinessError('매장 종류와 지도 위치를 확인해 주세요.');
  let tags:string[];
  try{tags=featureTags(d.features)}catch(e){throw new BusinessError((e as Error).message)}
  const kind=d.kind as BusinessDraft['kind'],details=detailsFor(d.details,kind);
  const naverPlaceUrl=text(d.naverPlaceUrl??'',500);
  if(naverPlaceUrl&&!isNaverPlaceUrl(naverPlaceUrl))throw new BusinessError('네이버 플레이스에서 복사한 HTTPS 공유 링크를 입력해 주세요.');
  return{...(tags.length?{features:tags}:{}),name:text(d.name,60,2),kind,description:text(d.description,500,10),address:text(d.address,200,3),country:text(d.country,60,2),lat:d.lat,lng:d.lng,phone:text(d.phone??'',40),hours:text(d.hours??'',160),website:url(d.website),...(naverPlaceUrl?{naverPlaceUrl}:{}),ownerContact:text(d.ownerContact,120,3),ownershipNote:text(d.ownershipNote,500,10),proofUrl:url(d.proofUrl),...(details?{details}:{})};
}
type BusinessSubmission=BusinessDraft&Pick<BusinessSnapshot,'coverKey'|'media'>;
const publicFields=(d:BusinessSubmission):BusinessSnapshot=>({name:d.name,kind:d.kind,description:d.description,address:d.address,country:d.country,lat:d.lat,lng:d.lng,phone:d.phone,hours:d.hours,website:d.website,...(d.naverPlaceUrl?{naverPlaceUrl:d.naverPlaceUrl}:{}),...(d.features?.length?{features:d.features}:{}),...(d.details?{details:d.details}:{}),...(d.coverKey?{coverKey:d.coverKey}:{}),...(d.media?.length?{media:d.media}:{})});
const claim=(d:BusinessDraft)=>hash(`${d.name.normalize('NFKC').toLowerCase().replace(/\s/g,'')}|${d.lat.toFixed(4)}|${d.lng.toFixed(4)}`);
function record(r:Row):BusinessRecord{
  const {coverKey,media,...draft}=JSON.parse(r.draftJson) as BusinessSubmission;
  const published=r.publishedJson?JSON.parse(r.publishedJson) as BusinessSnapshot:null;
  return {id:r.id,status:r.status,revision:r.revision,draft,published,requestMode:intake(r,published),hasDraftCover:!!coverKey,draftMedia:media,reviewNote:r.reviewNote,createdAt:r.createdAt,updatedAt:r.updatedAt};
}
const profileQuery='SELECT b.*,s.mode AS intakeMode FROM business_profiles b LEFT JOIN business_request_settings s ON s.businessId=b.id';
const row=(db:DatabaseSync,id:string)=>db.prepare(profileQuery+' WHERE b.id=?').get(id) as Row|undefined;
function intake(entry:Row,place:BusinessSnapshot|null):RequestMode{
  if(!place||!entry.intakeMode)return 'off';
  if(entry.intakeMode==='book'&&(!place.details?.timezone||!canBookBusiness(place.kind)))return 'ask';
  return entry.intakeMode;
}
export function requestBusiness(db:DatabaseSync,id:string){
  const entry=row(db,id);
  if(!entry)return;
  const published=entry.publishedJson?JSON.parse(entry.publishedJson) as BusinessSnapshot:null;
  return {ownerKey:entry.ownerKey,published,mode:intake(entry,published)};
}
function ownerRow(db:DatabaseSync,id:string,owner:string){const r=row(db,id);if(!r||r.ownerKey!==owner)throw new BusinessError('내 매장 신청을 찾지 못했어요.',404);return r}
function revisionCheck(r:Row,revision:unknown){if(r.revision!==revision)throw new BusinessError('다른 화면에서 변경됐어요. 목록을 새로 열어 주세요.',409)}
function duplicateCheck(db:DatabaseSync,key:string,id=''){if(db.prepare("SELECT id FROM business_profiles WHERE claimKey=? AND id<>? AND status<>'withdrawn'").get(key,id))throw new BusinessError('같은 위치에 이 이름의 매장이 이미 등록 또는 검토 중이에요.',409)}
function decodeCover(value:unknown){
  if(value===undefined||value===null)return value;
  const prefix='data:image/jpeg;base64,';
  if(typeof value!=='string'||value.length>prefix.length+Math.ceil(BUSINESS_COVER_LIMIT/3)*4||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))throw new BusinessError('사진은 장당 600KB 이하 JPEG로 준비해 주세요.');
  const bytes=Buffer.from(value.slice(prefix.length),'base64');
  if(bytes.length<12||bytes.length>BUSINESS_COVER_LIMIT||!bytes.subarray(0,3).equals(Buffer.from([255,216,255]))||bytes.readUInt16BE(bytes.length-2)!==0xffd9)throw new BusinessError('사진의 JPEG 형식을 확인해 주세요.');
  return bytes;
}
function decodeMedia(value:unknown){
  if(value===undefined)return;
  if(!Array.isArray(value)||value.length>BUSINESS_MEDIA_LIMITS.gallery+BUSINESS_MEDIA_LIMITS.menu)throw new BusinessError('사진 첨부 개수를 확인해 주세요.');
  const counts={gallery:0,menu:0};
  return value.map((entry:unknown)=>{
    const item=object(entry),kind=item.kind;
    if(kind!=='gallery'&&kind!=='menu')throw new BusinessError('사진 종류를 확인해 주세요.');
    if(++counts[kind]>BUSINESS_MEDIA_LIMITS[kind])throw new BusinessError('사진 첨부 개수를 확인해 주세요.');
    const bytes=decodeCover(item.image);
    const key=bytes?createHash('sha256').update(bytes).digest('hex'):item.key;
    if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))throw new BusinessError('첨부 사진을 다시 선택해 주세요.');
    return {ref:{kind,key} satisfies BusinessMediaRef,bytes};
  });
}
export function saveBusiness(db:DatabaseSync,owner:string,input:unknown,requestId:string,id?:string,revision?:number,coverInput?:unknown,mediaInput?:unknown){
  if(!travelerKey(owner)||!travelerKey(requestId))throw new BusinessError('로그인 정보를 확인해 주세요.',401);
  const draft:BusinessSubmission=validateBusiness(input),cover=decodeCover(coverInput),media=decodeMedia(mediaInput);
  if(media?.length)draft.media=media.map(item=>item.ref);
  if(cover)draft.coverKey=createHash('sha256').update(cover).digest('hex');
  const requestHash=hash(JSON.stringify(draft)),claimKey=claim(draft),now=new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try{
    if(!id){const existing=db.prepare(profileQuery+' WHERE b.ownerKey=? AND b.requestId=?').get(owner,requestId) as Row|undefined;if(existing){if(existing.requestHash!==requestHash)throw new BusinessError('이미 다른 내용으로 접수된 요청이에요.',409);db.exec('COMMIT');return record(existing)}}
    duplicateCheck(db,claimKey,id);
    const previous=id?ownerRow(db,id,owner):undefined;
    if(previous)revisionCheck(previous,revision);
    const previousDraft=previous?JSON.parse(previous.draftJson) as BusinessSubmission:undefined;
    if(media?.some(item=>!item.bytes&&!previousDraft?.media?.some(ref=>ref.kind===item.ref.kind&&ref.key===item.ref.key)))throw new BusinessError('첨부 사진을 다시 선택해 주세요.');
    if(media===undefined&&previousDraft?.media?.length)draft.media=previousDraft.media;
    if(previousDraft?.naverPlaceUrl&&!Object.hasOwn(input as BusinessDraft,'naverPlaceUrl'))draft.naverPlaceUrl=previousDraft.naverPlaceUrl;
    if(id){
      if(cover===undefined)draft.coverKey=previousDraft?.coverKey;
      db.prepare("UPDATE business_profiles SET draftJson=?,claimKey=?,status='pending',revision=revision+1,reviewNote='',updatedAt=? WHERE id=?").run(JSON.stringify(draft),claimKey,now,id);
    }else{id='business-'+randomUUID();db.prepare("INSERT INTO business_profiles(id,ownerKey,requestId,requestHash,claimKey,status,revision,draftJson,createdAt,updatedAt) VALUES(?,?,?,?,?,'pending',1,?,?,?)").run(id,owner,requestId,requestHash,claimKey,JSON.stringify(draft),now,now)}
    const insertPhoto=db.prepare('INSERT OR IGNORE INTO business_covers(businessId,photoKey,body) VALUES(?,?,?)');
    if(cover&&draft.coverKey)insertPhoto.run(id,draft.coverKey,cover);
    for(const item of media??[])if(item.bytes)insertPhoto.run(id,item.ref.key,item.bytes);
    const result=record(row(db,id)!);db.exec('COMMIT');return result;
  }catch(error){db.exec('ROLLBACK');throw error}
}
export function reviewBusiness(db:DatabaseSync,id:string,revision:number,action:'approve'|'reject'|'suspend',note:string,ownershipVerified:boolean){
  note=text(note,500,10);if(!['approve','reject','suspend'].includes(action))throw new BusinessError('검토 결과를 선택해 주세요.');
  if(action==='approve'&&!ownershipVerified)throw new BusinessError('매장 운영 권한을 실제로 확인한 뒤 승인해 주세요.');
  db.exec('BEGIN IMMEDIATE');
  try{
    const r=row(db,id);if(!r)throw new BusinessError('신청을 찾지 못했어요.',404);revisionCheck(r,revision);
    if(action!=='suspend'&&r.status!=='pending')throw new BusinessError('검토 대기 중인 신청만 처리할 수 있어요.',409);
    const now=new Date().toISOString(),submission=JSON.parse(r.draftJson) as BusinessSubmission;let published=r.publishedJson;
    if(action==='approve'){
      const draft={...validateBusiness(submission),coverKey:submission.coverKey,media:submission.media};
      published=JSON.stringify(publicFields(draft));
      db.prepare(`INSERT INTO places(id,cityId,cityName,province,country,name,category,spotType,theme,pointValue,lat,lng,specialtyMaterial,description,originStory,isFeatured,isUserCreated,createdBy,createdAt)
        VALUES(?,'business',?,'',?,?,?,?,'local',0,?,?,'업주가 소개하는 매장',?,'',0,1,'확인된 업주',?)
        ON CONFLICT(id) DO UPDATE SET cityName=excluded.cityName,country=excluded.country,name=excluded.name,category=excluded.category,spotType=excluded.spotType,lat=excluded.lat,lng=excluded.lng,description=excluded.description`).run(id,draft.address,draft.country,draft.name,draft.kind,draft.kind==='행사'?'festival':'promo',draft.lat,draft.lng,draft.description,now);
    }else if(action==='suspend'){
      published=null;db.prepare("UPDATE business_request_settings SET mode='off' WHERE businessId=?").run(id);
    }
    db.prepare('UPDATE business_profiles SET status=?,publishedJson=?,reviewNote=?,revision=revision+1,updatedAt=? WHERE id=?').run(action==='approve'?'approved':action==='reject'?'rejected':'withdrawn',published,note,now,id);
    db.prepare('INSERT INTO business_reviews(businessId,revision,action,note,snapshotHash,createdAt) VALUES(?,?,?,?,?,?)').run(id,r.revision,action,note,hash(r.draftJson),now);
    const result=record(row(db,id)!);db.exec('COMMIT');return result;
  }catch(error){db.exec('ROLLBACK');throw error}
}
export function withdrawBusiness(db:DatabaseSync,id:string,owner:string,revision:number){
  db.exec('BEGIN IMMEDIATE');try{const r=ownerRow(db,id,owner);revisionCheck(r,revision);const now=new Date().toISOString();db.prepare("UPDATE business_profiles SET status='withdrawn',publishedJson=NULL,revision=revision+1,updatedAt=? WHERE id=?").run(now,id);db.prepare("UPDATE business_request_settings SET mode='off' WHERE businessId=?").run(id);db.prepare('INSERT INTO business_reviews(businessId,revision,action,note,snapshotHash,createdAt) VALUES(?,?,?,?,?,?)').run(id,r.revision,'withdraw','업주가 공개를 중지함',hash(r.draftJson),now);const result=record(row(db,id)!);db.exec('COMMIT');return result}catch(error){db.exec('ROLLBACK');throw error}
}
export function withBusiness(db:DatabaseSync,place:Place):Place{
  if(!place.id.startsWith('business-'))return place;const r=row(db,place.id);if(!r?.publishedJson)return place;
  const p:BusinessSnapshot=JSON.parse(r.publishedJson);
  const media=p.media?.map(({kind,key})=>({kind,url:`/api/v2/businesses/${r.id}/media/${key}`}));
  const coverPhotoUrl=p.coverKey?`/api/v2/businesses/${r.id}/photo?v=${p.coverKey}`:media?.find(item=>item.kind==='gallery')?.url;
  return{...place,business:{id:r.id,verified:true,kind:p.kind,address:p.address,phone:p.phone,hours:p.hours,website:p.website,naverPlaceUrl:p.naverPlaceUrl,features:p.features||[],details:p.details,coverPhotoUrl,media,requestMode:intake(r,p)}};
}
export const businessVisibleSql="NOT EXISTS(SELECT 1 FROM business_profiles b WHERE b.id=p.id AND b.publishedJson IS NULL)";
export function mountBusinesses(app:Express,db:DatabaseSync){
  initializeBusinesses(db);const admin=moderationAuthorization();
  const handle=(fn:(req:Request,res:Response)=>void)=>(req:Request,res:Response)=>{res.set('Cache-Control','no-store');try{fn(req,res)}catch(e){res.status(e instanceof BusinessError?e.status:500).json({error:e instanceof BusinessError?e.message:'매장 요청을 처리하지 못했어요. 다시 시도해 주세요.'})}};
  const owner=(req:Request)=>{const key=travelerKey(req.get('X-Traveler-Key'));if(!key)throw new BusinessError('로그인이 필요해요.',401);return key};
  app.get('/api/v2/businesses/mine',handle((req,res)=>{const rows=db.prepare(profileQuery+' WHERE b.ownerKey=? ORDER BY b.updatedAt DESC LIMIT 100').all(owner(req)) as Row[];res.json({businesses:rows.map(record)})}));
  app.post('/api/v2/businesses',handle((req,res)=>{res.json({business:saveBusiness(db,owner(req),req.body?.draft,req.body?.requestId,undefined,undefined,req.body?.cover,req.body?.media)})}));
  app.put('/api/v2/businesses/:id',handle((req,res)=>{res.json({business:saveBusiness(db,owner(req),req.body?.draft,req.body?.requestId,String(req.params.id),req.body?.revision,req.body?.cover,req.body?.media)})}));
  app.post('/api/v2/businesses/:id/withdraw',handle((req,res)=>{res.json({business:withdrawBusiness(db,String(req.params.id),owner(req),req.body?.revision)})}));
  app.put('/api/v2/businesses/:id/request-settings',handle((req,res)=>{
    const mode=req.body?.mode as RequestMode;
    if(!REQUEST_MODES.includes(mode))throw new BusinessError('접수 방식을 확인해 주세요.');
    const key=owner(req);
    db.exec('BEGIN IMMEDIATE');
    try{
      const entry=ownerRow(db,req.params.id,key);
      if(!entry.publishedJson)throw new BusinessError('지도에 공개된 장소만 접수를 시작할 수 있어요.',409);
      const place=JSON.parse(entry.publishedJson) as BusinessSnapshot;
      if(mode==='book'&&(!place.details?.timezone||!canBookBusiness(place.kind)))throw new BusinessError('업종과 승인된 장소 시간대를 확인해 주세요.',409);
      db.prepare('INSERT INTO business_request_settings(businessId,mode) VALUES(?,?) ON CONFLICT(businessId) DO UPDATE SET mode=excluded.mode').run(entry.id,mode);
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    res.json({mode});
  }));
  app.get('/api/v2/admin/businesses',admin,handle((req,res)=>{const status=String(req.query.status||'pending');if(!['pending','approved','rejected','withdrawn'].includes(status))throw new BusinessError('상태를 확인해 주세요.');const rows=db.prepare('SELECT * FROM business_profiles WHERE status=? ORDER BY updatedAt DESC LIMIT 100').all(status) as Row[];res.json({businesses:rows.map(record)})}));
  function sendPhoto(id:string,key:string|undefined,res:Response){
    const stored=key?db.prepare('SELECT body FROM business_covers WHERE businessId=? AND photoKey=?').get(id,key):undefined;
    if(!stored)throw new BusinessError('사진을 찾지 못했어요.',404);
    res.set('X-Content-Type-Options','nosniff').type('jpeg').send(Buffer.from(stored.body as Uint8Array));
  }
  function sendCover(id:string,json:string|null|undefined,res:Response,version?:unknown){
    const coverKey=json?(JSON.parse(json) as BusinessSnapshot).coverKey:undefined;
    sendPhoto(id,!version||version===coverKey?coverKey:undefined,res);
  }
  function sendMedia(id:string,json:string|null|undefined,res:Response,key:string){
    const images=json?(JSON.parse(json) as BusinessSnapshot).media:undefined;
    sendPhoto(id,images?.find(item=>item.key===key)?.key,res);
  }
  app.get('/api/v2/businesses/:id/photo',handle((req,res)=>sendCover(req.params.id,row(db,req.params.id)?.publishedJson,res,req.query.v)));
  app.get('/api/v2/businesses/:id/draft-photo',handle((req,res)=>sendCover(req.params.id,ownerRow(db,req.params.id,owner(req)).draftJson,res)));
  app.get('/api/v2/admin/businesses/:id/draft-photo',admin,handle((req,res)=>sendCover(req.params.id,row(db,req.params.id)?.draftJson,res)));
  app.get('/api/v2/businesses/:id/media/:key',handle((req,res)=>sendMedia(req.params.id,row(db,req.params.id)?.publishedJson,res,req.params.key)));
  app.get('/api/v2/businesses/:id/draft-media/:key',handle((req,res)=>sendMedia(req.params.id,ownerRow(db,req.params.id,owner(req)).draftJson,res,req.params.key)));
  app.get('/api/v2/admin/businesses/:id/draft-media/:key',admin,handle((req,res)=>sendMedia(req.params.id,row(db,req.params.id)?.draftJson,res,req.params.key)));
  app.put('/api/v2/admin/businesses/:id/review',admin,handle((req,res)=>{res.json({business:reviewBusiness(db,String(req.params.id),req.body?.revision,req.body?.action,req.body?.note,req.body?.ownershipVerified===true)})}));
}
