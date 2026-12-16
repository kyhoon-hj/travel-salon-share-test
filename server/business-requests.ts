import {createHash,randomBytes,randomUUID} from 'node:crypto';
import type {Express,Request,Response} from 'express';
import type {DatabaseSync} from 'node:sqlite';
import {isContentLanguage} from '../src/mobile/contentTranslation.ts';
import type {BusinessSnapshot} from '../src/mobile/businessTypes.ts';
import {REQUEST_ACTIONS,type BookingNotification,type BusinessRequest,type ExpiryReason,type RequestAction,type RequestEvent,type RequestSide,type RequestStatus,type ScheduleChange,type VisitRequest} from '../src/mobile/businessRequestTypes.ts';
import {requestBusiness} from './businesses.ts';
import {translateFields,TranslationBusy} from './content-translation.ts';
import {travelerKey} from './moderation.ts';

const ROOT='/api/v2/business-requests';
const PAGE=24;
const HOUR=3600000;
const RESPONSE_WINDOW=24*HOUR;
type Row={id:string;businessId:string;travelerKey:string;ownerKey:string;businessName:string;businessKind:BusinessRequest['businessKind'];timezone:string;
  kind:BusinessRequest['kind'];status:Exclude<RequestStatus,'expired'>;sourceLanguage:BusinessRequest['sourceLanguage']|null;message:string;reply:string;
  visitJson:string|null;offerJson:string|null;confirmedVisitJson:string|null;confirmedStartsAt:string|null;changeJson:string|null;expiresAt:string|null;expiryReason:ExpiryReason|null;
  reference:string|null;revision:number;createdAt:string;updatedAt:string;requestHash:string};
class RequestError extends Error {
  status:number;
  code:string;
  constructor(status:number,code:string){super(code);this.status=status;this.code=code;}
}
const invalid=(code='invalid')=>new RequestError(400,code);
const gone=()=>new RequestError(404,'notFound');
const changed=()=>new RequestError(409,'changed');
const parseVisit=(json:string|null):VisitRequest|null=>json?JSON.parse(json):null;
const activeVisit=(row:Row)=>row.reference?parseVisit(row.confirmedVisitJson??row.offerJson??row.visitJson):null;
const proposal=(row:Row):ScheduleChange|null=>row.changeJson?JSON.parse(row.changeJson):null;

function record(row:Row,history?:RequestEvent[]):BusinessRequest {
  const {id,businessId,businessName,businessKind,timezone,kind,status,sourceLanguage,message,reply,visitJson,offerJson,reference,revision,createdAt,updatedAt,expiresAt,expiryReason}=row;
  return {id,businessId,businessName,businessKind,timezone,kind,status:expiryReason?'expired':status,sourceLanguage:sourceLanguage??undefined,message,reply,
    visit:parseVisit(visitJson),offer:parseVisit(offerJson),confirmedVisit:activeVisit(row),confirmedStartsAt:row.confirmedStartsAt,change:proposal(row),expiresAt,expiryReason,reference,revision,createdAt,updatedAt,history};
}
function body(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();
  return value as Record<string,unknown>;
}
function messageText(value:unknown,required=false){
  if(typeof value!=='string'||value.length>800||required&&!value.trim())throw invalid('message');
  return value.trim();
}
function dateText(value:unknown,day:boolean){
  const pattern=day?/^\d{4}-\d{2}-\d{2}$/:/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  if(typeof value!=='string'||!pattern.test(value))throw invalid('date');
  const check=new Date(value+(day?'T00:00:00Z':':00Z'));
  if(!Number.isFinite(check.getTime())||check.toISOString().slice(0,day?10:16)!==value)throw invalid('date');
  return value;
}
function venueNow(timezone:string,instant:number){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(instant).map(part=>[part.type,part.value]));
  return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute;
}
function visitStart(visit:VisitRequest,timezone:string,checkIn?:string):number{
  const local=visit.departure?visit.arrival+'T'+(checkIn||'15:00'):visit.arrival;
  const wall=Date.parse(local+':00Z');
  if(!Number.isFinite(wall))throw invalid('date');
  // Try offsets on both sides of a local clock transition. Use the earlier matching instant.
  const offsets=[wall-36*HOUR,wall,wall+36*HOUR].map(sample=>Date.parse(venueNow(timezone,sample)+':00Z')-sample);
  const matches=offsets.map(offset=>wall-offset).filter(value=>venueNow(timezone,value)===local);
  if(!matches.length)throw invalid('date');
  return Math.min(...matches);
}
function normalizeVisit(input:unknown,lodging:boolean):VisitRequest{
  const entry=body(input),arrival=dateText(entry.arrival,lodging),departure=lodging?dateText(entry.departure,true):undefined;
  if(departure&&departure<=arrival)throw invalid('date');
  if(typeof entry.party!=='number'||!Number.isInteger(entry.party)||entry.party<1||entry.party>1000)throw invalid('party');
  if(entry.option!==undefined&&(typeof entry.option!=='string'||entry.option.length>60||!entry.option.trim()))throw invalid('option');
  return {arrival,departure,party:entry.party,option:typeof entry.option==='string'?entry.option.trim():undefined};
}
function verifyVisit(visit:VisitRequest,place:BusinessSnapshot,timezone:string,now:number){
  const start=visitStart(visit,timezone,place.details?.checkIn);
  if(start<=now)throw invalid('date');
  if(place.kind==='행사'&&(!place.details?.eventStart||!place.details.eventEnd||visit.arrival<place.details.eventStart||visit.arrival>=place.details.eventEnd))throw invalid('eventDate');
  if(visit.option){
    const choices=place.details?.items.filter(item=>item.name===visit.option)??[];
    if(!choices.length)throw invalid('option');
    if(choices.every(item=>item.capacity!==undefined&&item.capacity<visit.party))throw invalid('party');
  }
  return start;
}
const clockIso=(time:number)=>new Date(time).toISOString();
const deadline=(now:number,...starts:number[])=>clockIso(Math.min(now+RESPONSE_WINDOW,...starts));
function actor(req:Request){
  const key=travelerKey(req.get('X-Traveler-Key'));
  if(!key)throw new RequestError(401,'login');
  return key;
}
function transact<T>(db:DatabaseSync,fn:()=>T):T{
  db.exec('BEGIN IMMEDIATE');
  try{const result=fn();db.exec('COMMIT');return result;}
  catch(error){db.exec('ROLLBACK');throw error;}
}
function storeEvent(db:DatabaseSync,id:string,event:RequestEvent){
  db.prepare('INSERT INTO business_request_events(requestId,revision,eventJson) VALUES(?,?,?)').run(id,event.revision,JSON.stringify(event));
  db.prepare(`INSERT INTO business_request_notifications(recipientKey,role,requestId,revision,action,createdAt)
    SELECT travelerKey,'traveler',id,?,?,? FROM business_requests WHERE id=?
    UNION ALL SELECT ownerKey,'owner',id,?,?,? FROM business_requests WHERE id=?`)
    .run(event.revision,event.action,event.at,id,event.revision,event.action,event.at,id);
}
function initialize(db:DatabaseSync){
  transact(db,()=>{
    db.exec(`CREATE TABLE IF NOT EXISTS business_requests(
      id TEXT PRIMARY KEY,businessId TEXT NOT NULL REFERENCES business_profiles(id),travelerKey TEXT NOT NULL,ownerKey TEXT NOT NULL,
      businessName TEXT NOT NULL,businessKind TEXT NOT NULL,timezone TEXT NOT NULL,requestId TEXT NOT NULL,requestHash TEXT NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('question','booking')),status TEXT NOT NULL CHECK(status IN ('pending','answered','offered','confirmed','declined','cancelled')),
      sourceLanguage TEXT,message TEXT NOT NULL,reply TEXT NOT NULL DEFAULT '',visitJson TEXT,offerJson TEXT,
      reference TEXT UNIQUE,revision INTEGER NOT NULL DEFAULT 1,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL,UNIQUE(travelerKey,requestId)
    );
    CREATE INDEX IF NOT EXISTS business_requests_mine ON business_requests(travelerKey,createdAt DESC,id DESC);
    CREATE INDEX IF NOT EXISTS business_requests_inbox ON business_requests(ownerKey,createdAt DESC,id DESC);
    CREATE INDEX IF NOT EXISTS business_requests_capacity ON business_requests(businessId,status);
    CREATE TABLE IF NOT EXISTS business_request_events(
      requestId TEXT NOT NULL REFERENCES business_requests(id),revision INTEGER NOT NULL,eventJson TEXT NOT NULL,
      PRIMARY KEY(requestId,revision)
    );
    CREATE TABLE IF NOT EXISTS business_request_notifications(
      id INTEGER PRIMARY KEY AUTOINCREMENT, recipientKey TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('owner','traveler')),
      requestId TEXT NOT NULL,revision INTEGER NOT NULL,action TEXT NOT NULL,createdAt TEXT NOT NULL,readAt TEXT,
      UNIQUE(recipientKey,requestId,revision),FOREIGN KEY(requestId,revision) REFERENCES business_request_events(requestId,revision)
    );
    CREATE INDEX IF NOT EXISTS request_notifications_recipient ON business_request_notifications(recipientKey,id DESC);
    CREATE INDEX IF NOT EXISTS request_notifications_unread ON business_request_notifications(recipientKey) WHERE readAt IS NULL;`);
    const columns=new Set(db.prepare('PRAGMA table_info(business_requests)').all().map(col=>col.name));
    for(const name of ['confirmedVisitJson','confirmedStartsAt','changeJson','expiresAt','expiryReason']){
      if(!columns.has(name))db.exec('ALTER TABLE business_requests ADD COLUMN '+name+' TEXT');
    }
    db.exec('CREATE INDEX IF NOT EXISTS business_requests_due ON business_requests(expiresAt) WHERE expiresAt IS NOT NULL');
    const update=db.prepare('UPDATE business_requests SET expiresAt=? WHERE id=?');
    const open=db.prepare("SELECT * FROM business_requests WHERE status IN ('pending','offered') AND expiresAt IS NULL AND expiryReason IS NULL").all() as Row[];
    for(const row of open){
      const opened=Date.parse(row.status==='offered'?row.updatedAt:row.createdAt);
      const visit=parseVisit(row.status==='offered'?row.offerJson:row.visitJson);
      let starts:number[]=[];
      if(visit){
        try{starts=[visitStart(visit,row.timezone,requestBusiness(db,row.businessId)?.published?.details?.checkIn)];}catch{/* Preserve legacy rows with incomplete wall-clock data. */}
      }
      update.run(deadline(opened,...starts),row.id);
    }
  });
}

type Scope={field:'id'|'ownerKey'|'travelerKey';value:string};
function expireDue(db:DatabaseSync,now:number,scope?:Scope){
  const at=clockIso(now);
  const filter=" FROM business_requests WHERE expiresAt IS NOT NULL AND (expiresAt<=? OR NOT EXISTS(SELECT 1 FROM business_profiles AS place WHERE place.id=businessId AND place.publishedJson IS NOT NULL))"+
    (scope?' AND '+scope.field+'=?':'');
  const args=scope?[at,scope.value]:[at];
  if(!db.prepare('SELECT 1'+filter+' LIMIT 1').get(...args))return;
  transact(db,()=>{
    const update=db.prepare('UPDATE business_requests SET expiresAt=NULL,expiryReason=?,changeJson=NULL,revision=revision+1,updatedAt=? WHERE id=?');
    const select=db.prepare('SELECT *'+filter+' ORDER BY expiresAt LIMIT 100');
    while(true){
      const rows=select.all(...args) as Row[];
      if(!rows.length)break;
      for(const row of rows){
        const reason:ExpiryReason=row.expiresAt!<=at?'deadline':'venueClosed';
        const keepBooking=row.status==='confirmed';
        update.run(keepBooking?null:reason,at,row.id);
        storeEvent(db,row.id,{revision:row.revision+1,by:'system',action:keepBooking?'change-expired':'expired',at,reason,visit:proposal(row)?.visit??undefined});
      }
    }
  });
}

function canAct(row:Row,side:RequestSide,action:RequestAction){
  const owner=side==='owner';
  const hasChange=proposal(row);
  if(row.expiryReason)return false;
  switch(action){
    case 'reply': return owner&&row.kind==='question'&&row.status==='pending';
    case 'confirm': case 'offer': return owner&&row.kind==='booking'&&row.status==='pending';
    case 'decline': return owner&&(row.status==='pending'||row.status==='offered');
    case 'accept': return !owner&&row.status==='offered';
    case 'cancel': return row.status==='confirmed'||!owner&&(row.status==='pending'||row.status==='offered');
    case 'request-change': return row.status==='confirmed'&&!hasChange;
    case 'approve-change': case 'reject-change': return row.status==='confirmed'&&!!hasChange&&hasChange.by!==side;
    case 'withdraw-change': return row.status==='confirmed'&&hasChange?.by===side;
  }
}

export function mountBusinessRequests(app:Express,db:DatabaseSync,{now=Date.now,schedule=false}:{now?:()=>number;schedule?:boolean}={}){
  initialize(db);
  expireDue(db,now());
  const sweep=schedule?setInterval(()=>{
    try{expireDue(db,now());}catch(error){console.warn('Reservation expiry retry pending:',error instanceof Error?error.name:'database error');}
  },30000):undefined;
  sweep?.unref();
  const overlay=(fn:(req:Request,res:Response)=>void|Promise<void>)=>async(req:Request,res:Response)=>{
    res.set('Cache-Control','private, no-store');
    try{await fn(req,res);}
    catch(error){res.status(error instanceof RequestError?error.status:error instanceof TranslationBusy?429:500).json({code:error instanceof RequestError?error.code:'unavailable'});}
  };
  const find=(id:string)=>db.prepare('SELECT * FROM business_requests WHERE id=?').get(id) as Row|undefined;
  function accessible(id:string,key:string){const entry=find(id);if(!entry||entry.ownerKey!==key&&entry.travelerKey!==key)throw gone();return entry;}
  function details(row:Row){
    const logs=db.prepare('SELECT eventJson FROM business_request_events WHERE requestId=? ORDER BY revision DESC LIMIT 40').all(row.id);
    return record(row,logs.map(log=>JSON.parse(String(log.eventJson))));
  }

  const noticeFields=`SELECT n.id,n.requestId,n.revision,n.role,n.action,n.createdAt,n.readAt,r.businessName,r.kind
    FROM business_request_notifications n JOIN business_requests r ON r.id=n.requestId WHERE n.recipientKey=?`;
  function unread(key:string){return Number(db.prepare('SELECT COUNT(*) AS count FROM business_request_notifications WHERE recipientKey=? AND readAt IS NULL').get(key)?.count??0);}
  app.get(ROOT+'/notifications',overlay((req,res)=>{
    const key=actor(req),instant=now(),before=req.query.before===undefined?Number.MAX_SAFE_INTEGER:Number(req.query.before);
    if(!Number.isSafeInteger(before)||before<1)throw invalid();
    expireDue(db,instant,{field:'ownerKey',value:key});
    expireDue(db,instant,{field:'travelerKey',value:key});
    const rows=db.prepare(noticeFields+' AND n.id<? ORDER BY n.id DESC LIMIT ?').all(key,before,PAGE+1) as BookingNotification[];
    res.json({notifications:rows.slice(0,PAGE),unread:unread(key),nextBefore:rows.length>PAGE?rows[PAGE-1].id:null});
  }));
  app.put(ROOT+'/notifications/:noticeId/read',overlay((req,res)=>{
    const key=actor(req),id=Number(req.params.noticeId);
    if(!Number.isSafeInteger(id)||id<1)throw gone();
    const result=transact(db,()=>{
      const notice=db.prepare(noticeFields+' AND n.id=?').get(key,id) as BookingNotification|undefined;
      if(!notice)throw gone();
      accessible(notice.requestId,key);
      const readAt=notice.readAt??clockIso(now());
      if(!notice.readAt)db.prepare('UPDATE business_request_notifications SET readAt=? WHERE id=? AND recipientKey=?').run(readAt,id,key);
      return {notification:{...notice,readAt},unread:unread(key)};
    });
    res.json(result);
  }));

  app.get(ROOT,overlay((req,res)=>{
    const key=actor(req),field=req.query.role==='owner'?'ownerKey':'travelerKey';
    expireDue(db,now(),{field,value:key});
    const offset=Math.max(0,Math.min(10000,Math.trunc(Number(req.query.offset)||0)));
    const limit=Math.max(PAGE,Math.min(120,Math.trunc(Number(req.query.limit)||PAGE)));
    const rows=db.prepare('SELECT * FROM business_requests WHERE '+field+'=? ORDER BY updatedAt DESC,id DESC LIMIT ? OFFSET ?').all(key,limit+1,offset) as Row[];
    res.json({requests:rows.slice(0,limit).map(row=>record(row)),hasMore:rows.length>limit});
  }));
  app.get(ROOT+'/:id',overlay((req,res)=>{
    const key=actor(req),entry=accessible(req.params.id,key);
    expireDue(db,now(),{field:'id',value:entry.id});
    res.json({request:details(find(entry.id)!)});
  }));
  app.post(ROOT,overlay((req,res)=>{
    const key=actor(req),data=body(req.body);
    const kind=data.kind,requestId=data.requestId,businessId=data.businessId;
    if(kind!=='question'&&kind!=='booking'||typeof businessId!=='string'||!/^business-[a-f\d-]{36}$/.test(businessId)||typeof requestId!=='string'||!travelerKey(requestId))throw invalid();
    const message=messageText(data.message,kind==='question'),source=isContentLanguage(data.sourceLanguage)?data.sourceLanguage:null;
    const visitInput=kind==='booking'?body(data.visit):null;
    const timing=visitInput?[visitInput.arrival,visitInput.departure||null,visitInput.party,visitInput.option??null]:null;
    const fingerprint=createHash('sha256').update(JSON.stringify([businessId,kind,message,source,timing])).digest('hex');
    const instant=now();
    expireDue(db,instant,{field:'travelerKey',value:key});
    const result=transact(db,()=>{
      const existing=db.prepare('SELECT * FROM business_requests WHERE travelerKey=? AND requestId=?').get(key,requestId) as Row|undefined;
      if(existing){if(existing.requestHash!==fingerprint)throw changed();return {request:details(existing),existing:true};}
      const business=requestBusiness(db,businessId);
      if(!business?.published||business.mode==='off'||kind==='booking'&&business.mode!=='book')throw new RequestError(409,'closed');
      if(business.ownerKey===key)throw new RequestError(403,'ownPlace');
      const place=business.published,timezone=place.details?.timezone??'UTC';
      const visit=visitInput?normalizeVisit(visitInput,place.kind==='숙소'):null;
      const until=visit?deadline(instant,verifyVisit(visit,place,timezone,instant)):deadline(instant);
      const since=clockIso(instant-RESPONSE_WINDOW);
      if(Number(db.prepare('SELECT COUNT(*) AS count FROM business_requests WHERE travelerKey=? AND createdAt>=?').get(key,since)?.count)>=20)throw new RequestError(429,'limit');
      const id=randomUUID(),time=clockIso(instant);
      db.prepare(`INSERT INTO business_requests(id,businessId,travelerKey,ownerKey,businessName,businessKind,timezone,requestId,requestHash,kind,status,sourceLanguage,message,visitJson,createdAt,updatedAt,expiresAt)
        VALUES(?,?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,?,?)`).run(id,businessId,key,business.ownerKey,place.name,place.kind,timezone,requestId,fingerprint,kind,source,message,visit?JSON.stringify(visit):null,time,time,until);
      storeEvent(db,id,{revision:1,by:'traveler',action:'created',at:time,visit:visit??undefined});
      return {request:details(find(id)!),existing:false};
    });
    res.status(result.existing?200:201).json({request:result.request});
  }));
  app.get(ROOT+'/:id/translation',overlay(async(req,res)=>{
    const key=actor(req),entry=accessible(req.params.id,key),target=req.query.target;
    if(!isContentLanguage(target))throw invalid();
    const original=entry.ownerKey===key?entry.message:entry.reply;
    if(!original)throw gone();
    try{
      const translated=await translateFields([original],target);
      res.json({body:translated.fields[0],changed:translated.changed,models:translated.models});
    }catch(error){if(error instanceof TranslationBusy)throw error;throw new RequestError(503,'unavailable');}
  }));
  app.patch(ROOT+'/:id',overlay((req,res)=>{
    const key=actor(req),data=body(req.body),action=data.action as RequestAction;
    if(!REQUEST_ACTIONS.includes(action)||typeof data.revision!=='number'||!Number.isInteger(data.revision))throw invalid();
    const instant=now(),id=accessible(req.params.id,key).id;
    expireDue(db,instant,{field:'id',value:id});
    const result=transact(db,()=>{
      const entry=accessible(id,key),side=entry.ownerKey===key?'owner':'traveler';
      if(side==='traveler'&&(['reply','confirm','decline','offer'] as RequestAction[]).includes(action)||side==='owner'&&action==='accept')throw gone();
      if(entry.revision!==data.revision||!canAct(entry,side,action))throw changed();
      const at=clockIso(instant);
      let {status,reply,offerJson,reference,confirmedVisitJson,confirmedStartsAt}=entry;
      let changeJson:string|null=null,expiresAt:string|null=null,visit:VisitRequest|null=null;
      const note=messageText(data.note??'',false);
      let eventNote=note;
      const place=requestBusiness(db,entry.businessId)?.published;
      const previouslyConfirmed=activeVisit(entry);
      const confirmedStart=confirmedStartsAt?Date.parse(confirmedStartsAt):previouslyConfirmed?visitStart(previouslyConfirmed,entry.timezone,place?.details?.checkIn):undefined;
      if((action==='cancel'||action==='request-change'||action==='approve-change')&&confirmedStart!==undefined&&confirmedStart<=instant)throw invalid('date');
      function openPlace(){
        if(!place||place.kind!==entry.businessKind||place.details?.timezone!==entry.timezone)throw new RequestError(409,'closed');
        return place;
      }
      switch(action){
        case 'reply':
          status='answered';reply=messageText(data.reply,true);eventNote=reply;
          break;
        case 'decline':
          status='declined';reply=messageText(data.reply??'');eventNote=reply;
          break;
        case 'cancel':
          status='cancelled';visit=previouslyConfirmed;
          break;
        case 'offer': {
          const initial=parseVisit(entry.visitJson)!;
          visit=normalizeVisit({...body(data.visit),party:initial.party,option:initial.option},entry.businessKind==='숙소');
          if(visit.arrival===initial.arrival&&visit.departure===initial.departure)throw invalid('date');
          expiresAt=deadline(instant,verifyVisit(visit,openPlace(),entry.timezone,instant));
          status='offered';offerJson=JSON.stringify(visit);reply=messageText(data.reply??'');eventNote=reply;
          break;
        }
        case 'confirm': case 'accept':
          visit=parseVisit(action==='accept'?entry.offerJson:entry.visitJson)!;
          confirmedStartsAt=clockIso(verifyVisit(visit,openPlace(),entry.timezone,instant));
          status='confirmed';confirmedVisitJson=JSON.stringify(visit);reference='TS-'+randomBytes(6).toString('hex').toUpperCase();
          if(side==='owner'){reply=messageText(data.reply??'');eventNote=reply;}
          break;
        case 'request-change':
          visit=normalizeVisit({...body(data.visit),option:previouslyConfirmed!.option},entry.businessKind==='숙소');
          if(visit.arrival===previouslyConfirmed!.arrival&&visit.departure===previouslyConfirmed!.departure&&visit.party===previouslyConfirmed!.party)throw invalid('date');
          expiresAt=deadline(instant,confirmedStart!,verifyVisit(visit,openPlace(),entry.timezone,instant));
          changeJson=JSON.stringify({by:side,visit});
          break;
        case 'approve-change':
          visit=proposal(entry)!.visit;
          confirmedStartsAt=clockIso(verifyVisit(visit,openPlace(),entry.timezone,instant));
          confirmedVisitJson=JSON.stringify(visit);
          break;
        case 'reject-change': case 'withdraw-change':
          visit=proposal(entry)!.visit;
          break;
      }
      db.prepare(`UPDATE business_requests SET status=?,reply=?,offerJson=?,reference=?,confirmedVisitJson=?,confirmedStartsAt=?,changeJson=?,expiresAt=?,revision=revision+1,updatedAt=? WHERE id=?`)
        .run(status,reply,offerJson,reference,confirmedVisitJson,confirmedStartsAt,changeJson,expiresAt,at,id);
      storeEvent(db,id,{revision:entry.revision+1,by:side,action,at,visit:visit??undefined,note:eventNote||undefined});
      return details(find(id)!);
    });
    res.json({request:result});
  }));
  return ()=>clearInterval(sweep);
}
