import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { OBJECT_KINDS,objectLevel,objectRank,type ObjectKind } from '../src/mobile/communityObjects.ts';
import { travelerKey } from './moderation.ts';

import {eventAction, initializeOffers, ledger, purchaseOptions, type Settings} from './event-offers.ts';
import type {PlaceOptions} from '../src/mobile/placeOptions.ts';

export function initializeObjects(db:DatabaseSync){db.exec(`
  CREATE TABLE IF NOT EXISTS point_ledger(id TEXT PRIMARY KEY,ownerKey TEXT NOT NULL,delta INTEGER NOT NULL,kind TEXT NOT NULL,reference TEXT NOT NULL UNIQUE,createdAt TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS point_owner_idx ON point_ledger(ownerKey);
  CREATE TABLE IF NOT EXISTS community_objects(placeId TEXT PRIMARY KEY REFERENCES places(id),ownerKey TEXT NOT NULL,kind TEXT NOT NULL,price INTEGER NOT NULL,requestId TEXT NOT NULL,createdAt TEXT NOT NULL,UNIQUE(ownerKey,requestId));
  CREATE TABLE IF NOT EXISTS object_votes(placeId TEXT NOT NULL REFERENCES community_objects(placeId),travelerKey TEXT NOT NULL,createdAt TEXT NOT NULL,PRIMARY KEY(placeId,travelerKey));
  CREATE TABLE IF NOT EXISTS ad_rewards(transactionId TEXT PRIMARY KEY,ownerKey TEXT NOT NULL,rewardDay TEXT NOT NULL,points INTEGER NOT NULL,createdAt TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS ad_day_idx ON ad_rewards(ownerKey,rewardDay);
`);initializeOffers(db);}
export function pointBalance(db:DatabaseSync,owner:string){
  return Number((db.prepare('SELECT COALESCE(SUM(pointsEarned),0) AS n FROM spot_stamps WHERE ownerKey=?').get(owner) as {n:number}).n)+Number((db.prepare('SELECT COALESCE(SUM(delta),0) AS n FROM point_ledger WHERE ownerKey=?').get(owner) as {n:number}).n);
}
export const rewardDay=(now:Date)=>new Date(now.getTime()+9*3600000).toISOString().slice(0,10);
export function adPolicy(){const integer=(v:string|undefined,d:number,max:number)=>{const n=Number(v);return Number.isInteger(n)&&n>0&&n<=max?n:d};return {dailyLimit:integer(process.env.AD_DAILY_LIMIT,3,20),points:integer(process.env.AD_REWARD_POINTS,100,10000)};}
// Internal integration boundary. A provider adapter MUST verify its completion/SSV signature,
// stable authenticated user and unique transaction before calling this; no public credit endpoint.
export function grantVerifiedAdReward(db:DatabaseSync,owner:string,transactionId:string,now=new Date()){
  const policy=adPolicy(),day=rewardDay(now);db.exec('BEGIN IMMEDIATE');
  try{
    const old=db.prepare('SELECT ownerKey,points FROM ad_rewards WHERE transactionId=?').get(transactionId) as {ownerKey:string;points:number}|undefined;
    if(old){if(old.ownerKey!==owner)throw Error('광고 보상 거래가 일치하지 않아요.');db.exec('COMMIT');return {duplicate:true,points:old.points};}
    const count=(db.prepare('SELECT COUNT(*) AS n FROM ad_rewards WHERE ownerKey=? AND rewardDay=?').get(owner,day) as {n:number}).n;
    if(count>=policy.dailyLimit)throw Error('오늘 받을 수 있는 광고 보상을 모두 받았어요.');
    db.prepare('INSERT INTO ad_rewards VALUES(?,?,?,?,?)').run(transactionId,owner,day,policy.points,now.toISOString());
    db.prepare('INSERT INTO point_ledger VALUES(?,?,?,?,?,?)').run(randomUUID(),owner,policy.points,'ad','ad:'+transactionId,now.toISOString());
    db.exec('COMMIT');return {duplicate:false,points:policy.points};
  }catch(e){db.exec('ROLLBACK');throw e;}
}
export type Purchase=PlaceOptions & {kind:ObjectKind;name:string;description:string;lat:number;lng:number;authorName:string;requestId:string};
export class PurchaseConflict extends Error {}
export function purchaseReceipt(db:DatabaseSync,owner:string,requestId:string){
  const row=db.prepare('SELECT placeId FROM community_objects WHERE ownerKey=? AND requestId=?').get(owner,requestId) as {placeId:string}|undefined;
  return row?{placeId:row.placeId,balance:pointBalance(db,owner),place:listObjects(db,owner,undefined,false,row.placeId)[0]}:null;
}
export function pointHistory(db:DatabaseSync,owner:string,offset=0){
  const rows=db.prepare(`SELECT id,delta,kind,createdAt,label FROM (
    SELECT 'activity:'||s.id AS id,s.pointsEarned AS delta,s.stampType AS kind,s.createdAt,COALESCE(p.name,'여행 활동') AS label FROM spot_stamps s LEFT JOIN places p ON p.id=s.placeId WHERE s.ownerKey=?
    UNION ALL
    SELECT 'ledger:'||l.id,l.delta,l.kind,l.createdAt,CASE WHEN l.kind='purchase' THEN COALESCE(p.name,'건물 구매') WHEN l.kind='event_budget' THEN '이벤트 선물 예치' WHEN l.kind='event_refund' THEN '남은 선물 반환' WHEN l.kind='event_gift' THEN '이벤트 참여 선물' WHEN l.kind='ad' THEN '광고 시청 보상' WHEN l.kind='marker_share' THEN '지도 마커 공유' ELSE '포인트 조정' END FROM point_ledger l LEFT JOIN places p ON l.reference='purchase:'||p.id WHERE l.ownerKey=?
  ) ORDER BY createdAt DESC,id DESC LIMIT 21 OFFSET ?`).all(owner,owner,offset);
  return {items:rows.slice(0,20),hasMore:rows.length>20,nextOffset:offset+Math.min(rows.length,20)};
}
export function buyObject(db:DatabaseSync,owner:string,input:Purchase){
  if(!input||typeof input!=='object'||!Object.hasOwn(OBJECT_KINDS,input.kind)||typeof input.name!=='string'||!input.name.trim()||input.name.length>60||typeof input.description!=='string'||input.description.length>500||!Number.isFinite(input.lat)||Math.abs(input.lat)>85||!Number.isFinite(input.lng)||Math.abs(input.lng)>180||!travelerKey(input.requestId)||typeof input.authorName!=='string'||input.authorName.length>30)throw Error('이름·설명·지도 위치를 확인해 주세요.');
  const spec=OBJECT_KINDS[input.kind];
  const settings=purchaseOptions(input.kind,input);
  const budget=settings.offer?settings.offer.points*settings.offer.slots:0;
  const optionsJson=JSON.stringify(settings);
  db.exec('BEGIN IMMEDIATE');
  try{
    const existing=db.prepare('SELECT c.placeId,c.kind,p.name,p.description,p.lat,p.lng,p.createdBy FROM community_objects c JOIN places p ON p.id=c.placeId WHERE c.ownerKey=? AND c.requestId=?').get(owner,input.requestId) as Record<string,unknown>|undefined;
    if(existing){
      const previous=db.prepare('SELECT settings FROM object_options WHERE placeId=?').get(String(existing.placeId));
      if((previous?.settings??JSON.stringify({features:[],offer:null}))!==optionsJson) throw new PurchaseConflict('다른 등록 내용으로 이미 처리된 요청이에요.');
      if(existing.kind!==input.kind||existing.name!==input.name.trim()||existing.description!==input.description.trim()||existing.lat!==input.lat||existing.lng!==input.lng||existing.createdBy!==(input.authorName.trim()||'여행자'))throw new PurchaseConflict('이 구매는 다른 내용으로 이미 처리됐어요. 구매 내역을 확인해 주세요.');
      db.exec('COMMIT');return {...purchaseReceipt(db,owner,input.requestId)!,duplicate:true};
    }
    if(pointBalance(db,owner)<spec.price+budget)throw Error('여행 포인트가 부족해요. 사진 공유와 여행 활동으로 포인트를 모아 주세요.');
    const id='object-'+randomUUID(),now=new Date().toISOString();
    const type={landmark:'landmark',food:'promo',special:'landmark',event:'festival'}[input.kind];
    db.prepare(`INSERT INTO places(id,cityId,cityName,province,country,name,category,spotType,lat,lng,specialtyMaterial,description,originStory,isFeatured,isUserCreated,createdBy,createdAt)
      VALUES(?,'community','여행자가 만든 장소','사용자 지정','사용자 지정',?,?,?,?,?,'여행자가 함께 키우는 장소',?,'',0,1,?,?)`).run(id,input.name.trim(),spec.name,type,input.lat,input.lng,input.description.trim(),input.authorName.trim()||'여행자',now);
    db.prepare('INSERT INTO community_objects VALUES(?,?,?,?,?,?)').run(id,owner,input.kind,spec.price,input.requestId,now);
    db.prepare('INSERT INTO point_ledger VALUES(?,?,?,?,?,?)').run(randomUUID(),owner,-spec.price,'purchase','purchase:'+id,now);
    if(settings.features.length || settings.offer) db.prepare('INSERT INTO object_options(placeId,settings) VALUES(?,?)').run(id,optionsJson);
    if(budget) ledger(db,owner,-budget,'event_budget','event-budget:'+id);
    db.exec('COMMIT');return {...purchaseReceipt(db,owner,input.requestId)!,duplicate:false};
  }catch(e){db.exec('ROLLBACK');throw e;}
}
export function listObjects(db:DatabaseSync,viewer:string,bounds?:number[],mine=false,id?:string,limit=200){
  const params:(string|number)[]=[viewer,viewer,viewer];let where='';
  if(id){where='WHERE c.placeId=?';params.push(id)}
  else if(mine){where='WHERE c.ownerKey=?';params.push(viewer)}
  else if(bounds){where='WHERE p.lat BETWEEN ? AND ? AND '+(bounds[0]<=bounds[2]?'p.lng BETWEEN ? AND ?':'(p.lng>=? OR p.lng<=?)');params.push(bounds[1],bounds[3],bounds[0],bounds[2]);}
  return (db.prepare(`SELECT p.*,c.kind,c.ownerKey=? AS mine,
    (SELECT COUNT(*) FROM object_votes v WHERE v.placeId=p.id) AS votes,
    EXISTS(SELECT 1 FROM object_votes v WHERE v.placeId=p.id AND v.travelerKey=?) AS recommendedByMe,
    o.settings,o.closed,(SELECT COUNT(*) FROM event_entries e WHERE e.placeId=c.placeId) AS used,
    EXISTS(SELECT 1 FROM event_entries e WHERE e.placeId=c.placeId AND e.traveler=?) AS joined
    FROM community_objects c JOIN places p ON p.id=c.placeId LEFT JOIN object_options o ON o.placeId=c.placeId ${where} ORDER BY votes DESC,p.createdAt DESC LIMIT ?`).all(...params,limit) as (Record<string,unknown>&{id:string})[]).map(({kind,mine,votes,recommendedByMe,settings,closed,used,joined,...p})=>{
      const options:Settings=settings?JSON.parse(String(settings)):{features:[],offer:null};
      const offer=options.offer;
      return {...p,isUserCreated:true,communityObject:{kind,level:objectLevel(Number(votes)),votes:Number(votes),rank:objectRank(kind as ObjectKind,Number(votes)),mine:!!mine,recommendedByMe:!!recommendedByMe,features:options.features,
        offer:offer?{question:offer.question,points:offer.points,slots:offer.slots,closed:!!closed,used:Number(used),joined:!!joined}:undefined}};
    });
}
export function voteObject(db:DatabaseSync,id:string,key:string,recommended:boolean){
  const item=db.prepare('SELECT ownerKey FROM community_objects WHERE placeId=?').get(id) as {ownerKey:string}|undefined;
  if(!item)throw Error('장소를 찾지 못했어요.');if(item.ownerKey===key)throw Error('내가 설치한 장소는 다른 여행자의 추천으로 성장해요.');
  if(recommended)db.prepare('INSERT OR IGNORE INTO object_votes VALUES(?,?,?)').run(id,key,new Date().toISOString());else db.prepare('DELETE FROM object_votes WHERE placeId=? AND travelerKey=?').run(id,key);
}
export function mountObjects(app:Express,db:DatabaseSync){
  initializeObjects(db);
  app.get('/api/v2/purchases/:requestId',(req,res)=>{
    const key=travelerKey(req.get('X-Traveler-Key'));if(!key){res.sendStatus(400);return;}
    const receipt=purchaseReceipt(db,key,String(req.params.requestId));
    res.set('Cache-Control','no-store').status(receipt?200:404).json(receipt||{error:'처리된 구매 내역이 없어요.'});
  });
  app.get('/api/v2/objects',(req,res)=>{
    const bounds=req.query.bbox?String(req.query.bbox).split(',').map(Number):undefined;
    if(bounds&&(bounds.length!==4||bounds.some(n=>!Number.isFinite(n))||Math.abs(bounds[0])>180||Math.abs(bounds[2])>180||bounds[1]<-90||bounds[3]>90||bounds[1]>bounds[3])){res.status(400).json({error:'지도 범위를 확인해 주세요.'});return;}
    res.set('Cache-Control','no-store').json({places:listObjects(db,travelerKey(req.get('X-Traveler-Key')),bounds,req.query.mine==='true')});
  });
  app.get('/api/v2/objects/:id',(req,res)=>{const place=listObjects(db,travelerKey(req.get('X-Traveler-Key')),undefined,false,String(req.params.id))[0];if(!place){res.sendStatus(404);return;}res.set('Cache-Control','no-store').json({place});});
  app.get('/api/v2/wallet',(req,res)=>{
    const key=travelerKey(req.get('X-Traveler-Key'));if(!key){res.sendStatus(400);return;}
    const used=(db.prepare('SELECT COUNT(*) AS n FROM ad_rewards WHERE ownerKey=? AND rewardDay=?').get(key,rewardDay(new Date())) as {n:number}).n;
    const offset=Math.max(0,Math.min(1000000,Math.floor(Number(req.query.offset)||0)));
    const history=pointHistory(db,key,offset);
    res.set('Cache-Control','no-store').json({balance:pointBalance(db,key),catalog:OBJECT_KINDS,ads:{...adPolicy(),used,available:false},history:history.items,historyHasMore:history.hasMore,historyNextOffset:history.nextOffset});
  });
  app.post('/api/v2/objects',(req,res)=>{
    const key=travelerKey(req.get('X-Traveler-Key'));if(!key){res.sendStatus(400);return;}
    try{const result=buyObject(db,key,req.body);res.status(result.duplicate?200:201).json(result);}catch(e){res.status(e instanceof PurchaseConflict?409:400).json({error:(e as Error).message});}
  });
  for(const action of ['join','close'] as const){
    app.post('/api/v2/objects/:id/event/'+action,(req,res)=>{
      const key=travelerKey(req.get('X-Traveler-Key'));
      if(!key){res.sendStatus(401);return}
      try{eventAction(db,String(req.params.id),key,action,req.body?.answer);res.json({ok:true})}
      catch(e){res.status(400).json({error:(e as Error).message})}
    });
  }
  app.put('/api/v2/objects/:id/recommendation',(req,res)=>{
    const key=travelerKey(req.get('X-Traveler-Key'));if(!key||typeof req.body?.recommended!=='boolean'){res.sendStatus(400);return;}
    try{voteObject(db,String(req.params.id),key,req.body.recommended);res.json({ok:true})}catch(e){res.status(400).json({error:(e as Error).message});}
  });
}
