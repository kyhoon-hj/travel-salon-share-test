import type {Express, RequestHandler} from 'express';
import type {DatabaseSync} from 'node:sqlite';
import {realPhotoSql} from './photo-provenance.ts';
import {recomputePlaceProgress} from './db.ts';
import {travelerKey} from './moderation.ts';
import {validCoord} from '../src/mobile/types.ts';

export function mountMyShares(app:Express,db:DatabaseSync) {
  db.exec('CREATE TABLE IF NOT EXISTS withdrawn_shares(photoId TEXT PRIMARY KEY REFERENCES human_events(id) ON DELETE CASCADE)');
  db.exec('CREATE INDEX IF NOT EXISTS human_events_owner ON human_events(ownerKey)');
  const previouslyShared="(visibility='PUBLIC' OR id IN (SELECT photoId FROM withdrawn_shares) OR EXISTS(SELECT 1 FROM world_events w WHERE w.aggregateId=human_events.id AND w.eventType IN ('PHOTO_RECORDED','PHOTO_SHARED')))";
  const ownerOnly:RequestHandler=(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(!travelerKey(req.get('X-Traveler-Key'))){res.sendStatus(401);return;}
    next();
  };
  app.get('/api/v2/my-shares',ownerOnly,(req,res)=>{
    const cursor=Number(req.query.before ?? Number.MAX_SAFE_INTEGER);
    if(!Number.isSafeInteger(cursor)||cursor<1){res.sendStatus(400);return;}
    const rows=db.prepare(`SELECT rowid AS cursor,id,title,lat,lng,visibility,moderationStatus,createdAt
      FROM human_events WHERE ownerKey=? AND rowid<? AND ${previouslyShared} AND ${realPhotoSql()} ORDER BY rowid DESC LIMIT 31`)
      .all(req.get('X-Traveler-Key')!,cursor);
    res.json({items:rows.slice(0,30),next:rows.length>30?rows[29].cursor:null});
  });
  app.patch('/api/v2/my-shares/:id',ownerOnly,(req,res)=>{
    const owner=req.get('X-Traveler-Key')!,id=String(req.params.id);
    const row=db.prepare(`SELECT placeId,visibility,moderationStatus FROM human_events WHERE id=? AND ownerKey=? AND ${previouslyShared} AND ${realPhotoSql()}`).get(id,owner);
    if(!row){res.sendStatus(404);return;}
    const {action,lat,lng}=req.body??{};
    const now=new Date().toISOString();
    if(action!=='withdraw' && row.moderationStatus!=='visible'){
      res.status(409).json({error:'검토 중이거나 차단된 사진이에요.'});return;
    }
    if(!['withdraw','publish','location'].includes(action) || (action==='location' && (!validCoord(lat,lng)||row.visibility!=='PUBLIC'))){
      res.status(400).json({error:'공개 상태와 위치를 확인해 주세요.'});return;
    }
    db.exec('BEGIN IMMEDIATE');
    try{
      if(action==='withdraw'){
        db.prepare('INSERT OR IGNORE INTO withdrawn_shares(photoId) VALUES(?)').run(id);
        db.prepare("UPDATE human_events SET visibility='PRIVATE',privacyScope='PRIVATE',updatedAt=? WHERE id=?").run(now,id);
      }else if(action==='publish'){
        db.prepare("UPDATE human_events SET visibility='PUBLIC',privacyScope='PUBLIC',updatedAt=? WHERE id=?").run(now,id);
      }else{
        db.prepare("UPDATE human_events SET lat=?,lng=?,hasExifGps=0,sourceType='MAP_PINNED',regionName='지도에서 고른 장소',updatedAt=? WHERE id=?").run(lat,lng,now,id);
        db.prepare("UPDATE world_events SET payloadJson=json_set(payloadJson,'$.regionName','지도에서 고른 장소') WHERE aggregateId=? AND json_valid(payloadJson)").run(id);
      }
      if(row.placeId)recomputePlaceProgress(db,String(row.placeId));
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e}
    res.json({ok:true});
  });
}
