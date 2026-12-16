import {randomUUID} from 'node:crypto';
import type {Express, Request} from 'express';
import type {DatabaseSync} from 'node:sqlite';
import {DIARY_VISIT_LIMIT, MAX_DIARY_STOPS, isDiaryTopic, publicDiaryStops, type DiaryComment, type DiaryShareSelection, type DiaryStop, type DiarySummary, type DiaryVisit} from '../src/mobile/travelDiary.ts';
import {isRegisteredPlaceKind} from '../src/mobile/registeredPlaces.ts';
import {validCoord} from '../src/mobile/types.ts';
import {travelerKey} from './moderation.ts';
import {isContentLanguage} from '../src/mobile/contentTranslation.ts';
import {translateFields, translationLanguages, TranslationBusy} from './content-translation.ts';

const ROOT = '/api/v2/travel-diaries';
const PAGE = 12;
const MAX_IMAGE_BYTES = 600_000;
const ownerFor = (req:Request) => travelerKey(req.get('X-Traveler-Key'));
const isCountry = (value:unknown): value is string => typeof value==='string' && /^[A-Z]{2}$/.test(value);
const field = (value:unknown,max:number) => typeof value==='string' && value.length<=max ? value.trim() : null;
function isDay(value:unknown): value is string {
  if (typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value+'T00:00:00Z');
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}
function parseStop(value:unknown) {
  if (!value || typeof value!=='object') return null;
  const raw = value as Record<string,unknown>;
  const title = field(raw.title,80), memo = field(raw.memo,1000);
  const coords = raw.lat===null&&raw.lng===null || validCoord(raw.lat,raw.lng);
  if (!title || memo===null || !coords || !['여행','맛집','사진'].includes(String(raw.category))) return null;
  const takenAt = typeof raw.takenAt==='string'&&raw.takenAt.length<=35&&Number.isFinite(Date.parse(raw.takenAt)) ? new Date(raw.takenAt).toISOString() : null;
  const placeKind = isRegisteredPlaceKind(raw.placeKind) ? raw.placeKind : undefined;
  let image:Buffer|null=null;
  if (raw.image != null) {
    if (typeof raw.image!=='string'||raw.image.length>MAX_IMAGE_BYTES*4/3||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(raw.image)) return null;
    image=Buffer.from(raw.image.slice('data:image/jpeg;base64,'.length),'base64');
    if (image.length>MAX_IMAGE_BYTES || !image.subarray(0,3).equals(Buffer.from([255,216,255]))) return null;
  }
  return {title,memo,takenAt,placeKind,image,lat:raw.lat as number|null,lng:raw.lng as number|null,category:String(raw.category)};
}

type ShareCandidate = {position:number; hasImage:boolean; lat:number|null; lng:number|null};
function readShareSelection(value:unknown, stops:ShareCandidate[]):DiaryShareSelection|null {
  if (!value || typeof value!=='object') return null;
  const {photos,places}=value as Record<string,unknown>;
  const allowed=(positions:unknown, available:number[]):positions is number[] => Array.isArray(positions)
    && positions.length<=MAX_DIARY_STOPS && new Set(positions).size===positions.length
    && positions.every(position=>available.includes(position));
  if (!allowed(photos,stops.filter(stop=>stop.hasImage).map(stop=>stop.position))
    || !allowed(places,stops.filter(stop=>validCoord(stop.lat,stop.lng)).map(stop=>stop.position))) return null;
  return {photos,places};
}

function publicJpeg(image:Buffer):Buffer|null {
  // Preserve the compressed pixels and rendering markers, dropping metadata and any bytes after EOI.
  const chunks=[image.subarray(0,2)];
  let offset=2;
  while (offset<image.length && image[offset]===0xff) {
    const start=offset++;
    while (image[offset]===0xff) offset++;
    const marker=image[offset++];
    if (marker===0xd9) return Buffer.concat([...chunks,image.subarray(start,offset)]);
    if (offset+2>image.length) return null;
    const length=image.readUInt16BE(offset);
    if (length<2||offset+length>image.length) return null;
    offset+=length;
    if (marker===0xda) {
      while (offset<image.length) {
        const next=image.indexOf(0xff,offset);
        if (next<0) return null;
        let code=next+1;
        while (image[code]===0xff) code++;
        if (image[code]!==0 && !(image[code]>=0xd0&&image[code]<=0xd7)) {offset=next;break;}
        offset=code+1;
      }
    }
    const adobeRendering=marker===0xee&&length===14&&image.toString('ascii',offset-12,offset-7)==='Adobe';
    const metadata=(marker>=0xe0&&marker<=0xef&&!adobeRendering)||marker===0xfe;
    if (!metadata) chunks.push(image.subarray(start,offset));
  }
  return null;
}

export function mountTravelDiaries(app:Express,db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS travel_diary_posts (
    id TEXT PRIMARY KEY REFERENCES human_events(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('diary','board')), country TEXT NOT NULL, topic TEXT NOT NULL, day TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS travel_diary_stops (
    postId TEXT NOT NULL REFERENCES travel_diary_posts(id) ON DELETE CASCADE, position INTEGER NOT NULL,
    title TEXT NOT NULL, memo TEXT NOT NULL, takenAt TEXT, lat REAL, lng REAL, category TEXT NOT NULL, placeKind TEXT, image BLOB,
    publicPhoto INTEGER NOT NULL DEFAULT 1, publicPlace INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY(postId,position)
  );
  CREATE TABLE IF NOT EXISTS travel_diary_comments (
    id TEXT PRIMARY KEY REFERENCES human_events(id) ON DELETE CASCADE,
    postId TEXT NOT NULL REFERENCES travel_diary_posts(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS travel_diary_visits (
    commentId TEXT PRIMARY KEY REFERENCES travel_diary_comments(id) ON DELETE CASCADE,
    visitDay TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS travel_diary_filter_idx ON travel_diary_posts(kind,country,topic);
  CREATE INDEX IF NOT EXISTS travel_diary_comment_idx ON travel_diary_comments(postId);`);
  const columns=db.prepare('PRAGMA table_info(travel_diary_stops)').all().map(column=>column.name);
  if (!columns.includes('publicPhoto')) db.exec('ALTER TABLE travel_diary_stops ADD COLUMN publicPhoto INTEGER NOT NULL DEFAULT 1');
  if (!columns.includes('publicPlace')) db.exec('ALTER TABLE travel_diary_stops ADD COLUMN publicPlace INTEGER NOT NULL DEFAULT 1');
  // Use the existing content review workflow for posts and replies. Keep them out of photo-only feeds.
  const eligible = `h.moderationStatus='visible' AND NOT EXISTS(SELECT 1 FROM member_restrictions restriction WHERE restriction.ownerKey=h.ownerKey AND restriction.blocked=1)`;
  const canReadPublic = `h.visibility='PUBLIC' AND ${eligible}`;
  const readable = `((${canReadPublic}) OR h.ownerKey=?)`;
  const publicPlace = `s.publicPlace=1 AND s.lat IS NOT NULL AND s.lng IS NOT NULL`;
  const publicImage = `s.publicPhoto=1 AND s.image IS NOT NULL`;
  const hasRoute = `EXISTS(SELECT 1 FROM travel_diary_stops s WHERE s.postId=p.id AND ${publicPlace})`;
  const readCoursePlaces=db.prepare(`SELECT s.title FROM travel_diary_stops s WHERE s.postId=? AND ${publicPlace} ORDER BY s.position`);
  const visitRows = `FROM travel_diary_comments c JOIN travel_diary_visits v ON v.commentId=c.id JOIN human_events h ON h.id=c.id`;
  const visibleVisit = `h.visibility='PUBLIC' AND ${eligible}`;
  const readVisits=db.prepare(`SELECT c.id,h.memo AS body,h.authorName AS author,h.createdAt,h.ownerKey=? AS own,v.visitDay
    ${visitRows} WHERE c.postId=? AND ${visibleVisit} AND (?=0 OR h.ownerKey=?)
    ORDER BY v.visitDay DESC,h.createdAt DESC,c.id DESC LIMIT ? OFFSET ?`);
  function visitList(id:string,owner:string,mine:boolean,size:number,offset:number):DiaryVisit[] {
    const rows=readVisits.all(owner,id,Number(mine),owner,size,offset) as (Omit<DiaryVisit,'own'> & {own:number})[];
    return rows.map(visit=>({...visit,own:Boolean(visit.own)}));
  }
  const selection = `SELECT p.*, h.title,h.memo AS body,h.visibility,h.createdAt,h.authorName AS author,h.ownerKey,h.moderationStatus,
    (SELECT COUNT(*) FROM travel_diary_stops s WHERE s.postId=p.id) AS stopCount,
    (SELECT COUNT(*) FROM travel_diary_stops s WHERE s.postId=p.id AND ((${publicPlace}) OR (${publicImage}))) AS publicStopCount,
    (SELECT COUNT(*) FROM travel_diary_comments c JOIN human_events h ON h.id=c.id WHERE c.postId=p.id AND ${eligible}
      AND NOT EXISTS(SELECT 1 FROM travel_diary_visits v WHERE v.commentId=c.id)) AS commentCount,
    (SELECT MAX(v.visitDay) ${visitRows} WHERE c.postId=p.id AND ${visibleVisit}) AS lastVisitDay,
    (SELECT s.position FROM travel_diary_stops s WHERE s.postId=p.id AND s.image IS NOT NULL ORDER BY s.position LIMIT 1) AS coverIndex,
    (SELECT s.position FROM travel_diary_stops s WHERE s.postId=p.id AND ${publicImage} ORDER BY s.position LIMIT 1) AS publicCoverIndex
    FROM travel_diary_posts p JOIN human_events h ON h.id=p.id`;
  type Row = Omit<DiarySummary,'own'|'cover'|'lastVisitDay'> & {ownerKey:string;coverIndex:number|null;publicCoverIndex:number|null;publicStopCount:number;moderationStatus:string;lastVisitDay:string|null};
  const summary = ({ownerKey,coverIndex,publicCoverIndex,stopCount,publicStopCount,moderationStatus,lastVisitDay,...row}:Row, owner:string, full:boolean):DiarySummary => ({...row, own:ownerKey===owner,
    stopCount:full?stopCount:publicStopCount,
    ...(lastVisitDay&&row.visibility==='PUBLIC'&&moderationStatus==='visible' ? {lastVisitDay} : {}),
    ...(ownerKey===owner && moderationStatus!=='visible' ? {underReview:true} : {}),
    ...((full?coverIndex:publicCoverIndex)!==null ? {cover:`${ROOT}/${row.id}/images/${full?coverIndex:publicCoverIndex}`} : {})});
  const insertEvent = db.prepare(`INSERT INTO human_events(id,title,memo,lat,lng,regionName,sourceType,privacyScope,visibility,authorName,ownerKey,photoUrl,createdAt,updatedAt)
    VALUES(?,?,?,0,0,'','MAP_PINNED',?,?,?,?,?,?,?)`);
  const insertStop = db.prepare('INSERT INTO travel_diary_stops(postId,position,title,memo,takenAt,lat,lng,category,placeKind,image,publicPhoto,publicPlace) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
  const updateStopShare = db.prepare('UPDATE travel_diary_stops SET publicPhoto=?,publicPlace=? WHERE postId=? AND position=?');
  const readStops = db.prepare('SELECT position,title,memo,takenAt,lat,lng,category,placeKind,publicPhoto,publicPlace,image IS NOT NULL AS hasImage FROM travel_diary_stops WHERE postId=? ORDER BY position');
  const blocked = (owner:string) => !!db.prepare('SELECT 1 FROM member_restrictions WHERE ownerKey=? AND blocked=1').get(owner);
  const rowFor = (id:string, owner:string, publicView=false) => db.prepare(`${selection} WHERE p.id=? AND ${publicView?canReadPublic:readable}`)
    .get(id,...(publicView?[]:[owner])) as Row|undefined;
  const imageUrl=(id:string,position:number)=>`${ROOT}/${id}/images/${position}`;
  function diaryStops(id:string, full:boolean) {
    const rows=readStops.all(id) as (Omit<DiaryStop,'imageUrl'|'publicPhoto'|'publicPlace'>&{hasImage:number;publicPhoto:number;publicPlace:number})[];
    const stops=rows.map(({hasImage,publicPhoto,publicPlace,...stop})=>({...stop,publicPhoto:!!publicPhoto,publicPlace:!!publicPlace,
      ...(hasImage?{imageUrl:imageUrl(id,stop.position)}:{})}));
    return full?stops:publicDiaryStops(stops);
  }

  app.use(ROOT,(_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  app.get(ROOT,(req,res)=>{
    const owner = ownerFor(req), mine = req.query.mine==='true';
    if (mine&&!owner) return res.status(401).json({error:'여행 계정을 확인해 주세요.'});
    const kind = mine&&req.query.kind==='all' ? '' : req.query.kind==='board' ? 'board':'diary';
    const country = isCountry(req.query.country)?req.query.country:'';
    const topic = isDiaryTopic(req.query.topic)?req.query.topic:'';
    const courses=!mine&&kind==='diary'&&req.query.courses==='true';
    const recentVisits=courses&&req.query.sort!=='newest';
    const query=courses&&typeof req.query.query==='string'?req.query.query.trim().slice(0,80):'';
    const matchCourse=`AND (instr(replace(lower(h.title),' ',''),replace(lower(?),' ',''))>0 OR EXISTS (
      SELECT 1 FROM travel_diary_stops s WHERE s.postId=p.id AND ${publicPlace}
      AND instr(replace(lower(s.title),' ',''),replace(lower(?),' ',''))>0))`;
    const offset = Math.max(0,Math.min(courses?Number.MAX_SAFE_INTEGER-PAGE:5000,Math.trunc(Number(req.query.offset)||0)));
    const rows = db.prepare(`${selection} WHERE (?='' OR p.kind=?) AND (?='' OR p.country=?) AND (?='' OR p.topic=?) AND
      ${mine?'h.ownerKey=?':`h.visibility='PUBLIC' AND ${eligible}`} ${courses?`AND ${hasRoute}`:''} ${query?matchCourse:''}
      ORDER BY ${recentVisits?'lastVisitDay DESC,':''}h.createdAt DESC,p.id DESC LIMIT ? OFFSET ?`)
      .all(kind,kind,country,country,topic,topic,...(mine?[owner]:[]),...(query?[query,query]:[]),PAGE+1,offset) as unknown as Row[];
    const items=rows.slice(0,PAGE).map(row=>{
      const item=summary(row,owner,mine);
      if (!courses) return item;
      const places=readCoursePlaces.all(row.id) as {title:string}[];
      const course={...item,coursePreview:{places:places.slice(0,2).map(place=>place.title),count:places.length}};
      if (!item.lastVisitDay) return course;
      const latest=visitList(row.id,owner,false,1,0)[0];
      if (!latest) return course;
      const characters=Array.from(latest.body.replace(/\s+/g,' ').trim());
      return {...course,latestVisitExcerpt:characters.length>120?characters.slice(0,120).join('')+'…':characters.join('')};
    });
    res.json({items,next:rows.length>PAGE?offset+PAGE:null});
  });
  app.post(ROOT,(req,res)=>{
    const owner = ownerFor(req);
    if (!owner||blocked(owner)) return res.status(403).json({error:'게시할 수 있는 여행 계정을 확인해 주세요.'});
    const {requestId,kind,country,topic,day,visibility,stops}=req.body??{};
    const title=field(req.body?.title,80), body=field(req.body?.body,3000);
    if (typeof requestId!=='string'||!(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requestId)) || !title || body===null
      || (kind!=='diary'&&kind!=='board') || !isCountry(country) || !isDiaryTopic(topic) || !isDay(day)
      || (visibility!=='PRIVATE'&&visibility!=='PUBLIC') || !Array.isArray(stops) || stops.length>MAX_DIARY_STOPS
      || (kind==='board'&&(!body||visibility!=='PUBLIC'||stops.length>0)) || (!body&&stops.length===0)) {
      return res.status(400).json({error:'제목, 국가, 주제와 글 또는 방문 기록을 확인해 주세요.'});
    }
    const parsed = (stops as unknown[]).map(parseStop).filter(stop=>stop!==null);
    if (parsed.length!==stops.length || parsed.reduce((sum,stop)=>sum+(stop.image?.length??0),0)>3_800_000) {
      return res.status(400).json({error:'사진 용량과 장소 정보를 확인해 주세요.'});
    }
    const id = 'diary-'+requestId.toLowerCase(), existing=rowFor(id,owner);
    if (existing?.ownerKey===owner) return res.json({id});
    if (db.prepare('SELECT 1 FROM human_events WHERE id=?').get(id)) return res.status(409).json({error:'새 일기로 다시 작성해 주세요.'});
    const share=visibility==='PUBLIC'&&parsed.length
      ?readShareSelection(req.body?.shareSelection,parsed.map((stop,position)=>({...stop,position,hasImage:!!stop.image})))
      :{photos:[],places:[]};
    if (!share||(!body&&visibility==='PUBLIC'&&!share.photos.length&&!share.places.length)) {
      return res.status(400).json({error:'공개할 사진이나 장소를 고르거나 글을 써 주세요.'});
    }
    const time=new Date().toISOString(), coverIndex=parsed.findIndex((stop,index)=>!!stop.image&&(visibility==='PRIVATE'||share.photos.includes(index)));
    db.exec('BEGIN IMMEDIATE');
    try {
      insertEvent.run(id,title,body,visibility,visibility,'여행자',owner,coverIndex<0?'':imageUrl(id,coverIndex),time,time);
      db.prepare('INSERT INTO travel_diary_posts VALUES(?,?,?,?,?)').run(id,kind,country,topic,day);
      parsed.forEach((stop,index)=>insertStop.run(id,index,stop.title,stop.memo,stop.takenAt,stop.lat,stop.lng,stop.category,stop.placeKind??null,stop.image,
        Number(share.photos.includes(index)),Number(share.places.includes(index))));
      db.exec('COMMIT');
    } catch(error) {db.exec('ROLLBACK');throw error;}
    res.status(201).json({id});
  });
  app.get(`${ROOT}/:id`,(req,res)=>{
    const owner=ownerFor(req), publicView=req.query.view==='public', row=rowFor(req.params.id,owner,publicView);
    if (!row) return res.sendStatus(404);
    const full=!publicView&&row.ownerKey===owner;
    const stops=diaryStops(row.id,full);
    const comments = db.prepare(`SELECT c.id,h.memo AS body,h.authorName AS author,h.createdAt,h.ownerKey=? AS own FROM travel_diary_comments c
      JOIN human_events h ON h.id=c.id WHERE c.postId=? AND ${eligible} AND NOT EXISTS(SELECT 1 FROM travel_diary_visits v WHERE v.commentId=c.id)
      ORDER BY h.createdAt DESC,c.id DESC LIMIT 100`).all(owner,row.id) as (Omit<DiaryComment,'own'> & {own:number})[];
    const visits=row.visibility==='PUBLIC'&&row.moderationStatus==='visible'&&!blocked(row.ownerKey)?visitList(row.id,owner,false,30,0):[];
    res.json({...summary(row,owner,full),stops,
      comments:comments.reverse().map(comment=>({...comment,own:Boolean(comment.own)})),visits,translationLanguages:translationLanguages()});
  });
  app.get(`${ROOT}/:id/visits`,(req,res)=>{
    const owner=ownerFor(req), mine=req.query.mine==='true';
    const row=rowFor(req.params.id,owner,true);
    if (!row||row.kind!=='diary'||!db.prepare(`SELECT 1 FROM travel_diary_posts p WHERE p.id=? AND ${hasRoute}`).get(row.id)) return res.sendStatus(404);
    if (mine&&!owner) return res.status(401).json({error:'travel_account_required'});
    const offset=Number(req.query.offset??0), size=6;
    if (!Number.isSafeInteger(offset)||offset<0||offset>Number.MAX_SAFE_INTEGER-size) return res.status(400).json({error:'invalid_offset'});
    const visits=visitList(row.id,owner,mine,size+1,offset);
    res.json({items:visits.slice(0,size),next:visits.length>size?offset+size:null});
  });
  app.get(`${ROOT}/:id/translation`,async (req,res)=>{
    const owner=ownerFor(req), id=req.params.id;
    const publicView=req.query.view==='public', row=rowFor(id,owner,publicView);
    if(!row)return res.sendStatus(404);
    const {target,source,comment:commentId}=req.query;
    if(!isContentLanguage(target)||(source!==undefined&&!isContentLanguage(source))||(commentId!==undefined&&typeof commentId!=='string')) {
      return res.status(400).json({error:'unsupported_language'});
    }
    const readComment=(id:string)=>db.prepare(`SELECT h.memo FROM travel_diary_comments c JOIN human_events h ON h.id=c.id
      WHERE c.postId=? AND c.id=? AND ${eligible}`).get(row.id,id)?.memo;
    try {
      if(typeof commentId==='string') {
        const original=readComment(commentId);
        if(typeof original!=='string'||row.visibility!=='PUBLIC'||row.moderationStatus!=='visible')return res.sendStatus(404);
        const translated=await translateFields([original],target,source);
        const latest=rowFor(id,owner,publicView);
        if(latest?.visibility!=='PUBLIC'||latest.moderationStatus!=='visible'||readComment(commentId)!==original)return res.sendStatus(404);
        return res.json({body:translated.fields[0],changed:translated.changed,models:translated.models});
      }
      const full=!publicView&&row.ownerKey===owner;
      const stops=diaryStops(row.id,full);
      const translated=await translateFields([row.title,row.body,...stops.flatMap(stop=>[stop.title,stop.memo])],target,source);
      if(!rowFor(id,owner,publicView)||JSON.stringify(diaryStops(row.id,full))!==JSON.stringify(stops)) return res.sendStatus(404);
      return res.json({title:translated.fields[0],body:translated.fields[1],changed:translated.changed,models:translated.models,
        stops:stops.map(({position},index)=>({position,title:translated.fields[2+index*2],memo:translated.fields[3+index*2]}))});
    } catch(error) {
      const busy=error instanceof TranslationBusy;
      return res.status(busy?429:503).json({error:busy?'translation_busy':'translation_unavailable'});
    }
  });
  app.get(`${ROOT}/:id/images/:position`,(req,res)=>{
    const owner=ownerFor(req), row=rowFor(req.params.id,owner);
    if (!row) return res.sendStatus(404);
    const full=row.ownerKey===owner;
    const image=db.prepare(`SELECT image FROM travel_diary_stops WHERE postId=? AND position=? ${full?'':'AND publicPhoto=1'}`)
      .get(row.id,Number(req.params.position))?.image;
    if (!(image instanceof Uint8Array)) return res.sendStatus(404);
    const bytes=full?Buffer.from(image):publicJpeg(Buffer.from(image));
    if (!bytes) return res.sendStatus(404);
    res.set('X-Content-Type-Options','nosniff').type('jpeg').send(bytes);
  });
  app.patch(`${ROOT}/:id`,(req,res)=>{
    const owner=ownerFor(req), row=rowFor(req.params.id,owner);
    if (!row||row.ownerKey!==owner) return res.sendStatus(404);
    const visibility=req.body?.visibility;
    if ((visibility!=='PUBLIC'&&visibility!=='PRIVATE') || (visibility==='PUBLIC'&&(blocked(owner)||row.moderationStatus!=='visible'))) {
      return res.status(400).json({error:'공개 상태를 변경할 수 없어요.'});
    }
    const stops=diaryStops(row.id,true);
    const editing=visibility==='PUBLIC'&&(req.body?.shareSelection!==undefined||row.visibility!=='PUBLIC'&&stops.length>0);
    const share=editing?readShareSelection(req.body?.shareSelection,stops.map(stop=>({...stop,hasImage:!!stop.imageUrl}))):null;
    if (editing&&(!share||!row.body&&!share.photos.length&&!share.places.length)) {
      return res.status(400).json({error:'공개할 사진이나 장소를 고르거나 글을 써 주세요.'});
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      if (share) for (const {position} of stops) updateStopShare.run(Number(share.photos.includes(position)),Number(share.places.includes(position)),row.id,position);
      const cover=visibility==='PRIVATE'?row.coverIndex:share?stops.find(stop=>share.photos.includes(stop.position))?.position:row.publicCoverIndex;
      db.prepare('UPDATE human_events SET visibility=?,privacyScope=?,photoUrl=?,updatedAt=? WHERE id=?')
        .run(visibility,visibility,cover==null?'':imageUrl(row.id,cover),new Date().toISOString(),row.id);
      db.exec('COMMIT');
    } catch(error) {db.exec('ROLLBACK');throw error;}
    res.json({ok:true});
  });
  app.post(`${ROOT}/:id/comments`,(req,res)=>{
    const visitDay=req.body?.visitDay;
    const isVisit=visitDay!==undefined;
    const owner=ownerFor(req), body=field(req.body?.body,isVisit?DIARY_VISIT_LIMIT:500);
    const row=rowFor(req.params.id,owner);
    if (!owner||blocked(owner)||!body) return res.status(400).json({error:'댓글을 500자 이내로 써 주세요.'});
    if (!row||row.visibility!=='PUBLIC'||row.moderationStatus!=='visible') return res.sendStatus(404);
    if (isVisit) {
      const latestDay=new Date(Date.now()+14*60*60*1000).toISOString().slice(0,10);
      if (!isDay(visitDay)||visitDay>latestDay||visitDay.startsWith('0000')) return res.status(400).json({error:'invalid_visit_day'});
      if (row.kind!=='diary'||blocked(row.ownerKey)||!db.prepare(`SELECT 1 FROM travel_diary_posts p WHERE p.id=? AND ${hasRoute}`).get(row.id)) return res.sendStatus(404);
    }
    const id='diary-comment-'+randomUUID(), time=new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      if(isVisit) {
        const saved=db.prepare(`SELECT c.id,h.memo,h.moderationStatus ${visitRows} WHERE c.postId=? AND h.ownerKey=? AND v.visitDay=?`).get(row.id,owner,visitDay);
        if(saved) {
          db.exec('ROLLBACK');
          if(saved.memo===body&&saved.moderationStatus==='visible') return res.json({id:saved.id});
          return res.status(409).json({error:'visit_exists'});
        }
      }
      insertEvent.run(id,`${isVisit?'방문 후기':'댓글'} · ${row.title}`,body,'PUBLIC','PUBLIC','여행자',owner,'',time,time);
      db.prepare('INSERT INTO travel_diary_comments(id,postId) VALUES(?,?)').run(id,row.id);
      if(isVisit) db.prepare('INSERT INTO travel_diary_visits(commentId,visitDay) VALUES(?,?)').run(id,visitDay);
      db.exec('COMMIT');
    } catch(error) {db.exec('ROLLBACK');throw error;}
    res.status(201).json({id});
  });
  app.patch(`${ROOT}/:id/visits/:visitId`,(req,res)=>{
    const owner=ownerFor(req);
    const row=rowFor(req.params.id,owner,true);
    if (!owner||!row||blocked(owner)||row.kind!=='diary'||!db.prepare(`SELECT 1 FROM travel_diary_posts p WHERE p.id=? AND ${hasRoute}`).get(row.id)) return res.sendStatus(404);
    const body=field(req.body?.body,DIARY_VISIT_LIMIT);
    if (!body) return res.status(400).json({error:'invalid_visit_body'});
    const result=db.prepare(`UPDATE human_events SET memo=?,updatedAt=?
      WHERE id=? AND ownerKey=? AND visibility='PUBLIC' AND moderationStatus='visible'
      AND id IN (SELECT c.id FROM travel_diary_comments c JOIN travel_diary_visits v ON v.commentId=c.id WHERE c.postId=?)`)
      .run(body,new Date().toISOString(),req.params.visitId,owner,row.id);
    if (!result.changes) return res.sendStatus(404);
    res.json({ok:true});
  });
  app.delete(`${ROOT}/:id/comments/:commentId`,(req,res)=>{
    const owner=ownerFor(req);
    const result=db.prepare('DELETE FROM human_events WHERE ownerKey=? AND id IN(SELECT id FROM travel_diary_comments WHERE id=? AND postId=?)')
      .run(owner,req.params.commentId,req.params.id);
    if (!result.changes) return res.sendStatus(404);
    res.json({ok:true});
  });
}
