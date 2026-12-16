import {realPhotoSql} from './photo-provenance.ts';
import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {isContentLanguage} from '../src/mobile/contentTranslation.ts';
import {translateFields,TranslationBusy} from './content-translation.ts';
export function initializeRecommendations(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS photo_recommendations (
    photoId TEXT NOT NULL REFERENCES human_events(id) ON DELETE CASCADE,
    travelerKey TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    PRIMARY KEY(photoId,travelerKey)
  );
  CREATE INDEX IF NOT EXISTS public_place_photo_lookup ON human_events(placeId,createdAt DESC)
    WHERE visibility='PUBLIC' AND moderationStatus='visible'`);
}
export function listPlaceCoverPhotos(db:DatabaseSync,ids:string[]) {
  if(!ids.length)return new Map<string,string>();
  const rows=db.prepare(`SELECT placeId,photoUrl FROM (
    SELECT h.placeId,h.photoUrl,ROW_NUMBER() OVER (
      PARTITION BY h.placeId ORDER BY (SELECT COUNT(*) FROM photo_recommendations r WHERE r.photoId=h.id) DESC,h.createdAt DESC,h.id DESC
    ) AS position
    FROM human_events h WHERE h.placeId IN (${ids.map(()=>'?').join(',')})
      AND h.visibility='PUBLIC' AND h.moderationStatus='visible'
      AND h.photoUrl LIKE '/uploads/%' AND ${realPhotoSql('h')}
  ) WHERE position=1`).all(...ids) as {placeId:string;photoUrl:string}[];
  return new Map(rows.map(p=>[p.placeId,p.photoUrl]));
}
export function listPlacePhotos(db:DatabaseSync,placeId:string,viewerKey:string,sort:'recommended'|'recent',offset=0) {
  const total=(db.prepare(`SELECT COUNT(*) AS n FROM human_events WHERE placeId=? AND visibility='PUBLIC' AND moderationStatus='visible' AND ${realPhotoSql()}`).get(placeId) as {n:number}).n;
  const order=sort==='recent'?'h.createdAt DESC,h.id DESC':'recommendationCount DESC,h.createdAt DESC,h.id DESC';
  const rows=db.prepare(`SELECT h.id,h.title,h.memo,h.photoUrl,h.authorName,h.takenAt,h.createdAt,h.placeId,
    (SELECT COUNT(*) FROM photo_recommendations r WHERE r.photoId=h.id) AS recommendationCount,
    EXISTS(SELECT 1 FROM photo_recommendations mine WHERE mine.photoId=h.id AND mine.travelerKey=?) AS recommendedByMe
    FROM human_events h WHERE h.placeId=? AND h.visibility='PUBLIC' AND moderationStatus='visible' ORDER BY ${order} LIMIT 24 OFFSET ?`).all(viewerKey,placeId,offset) as (Record<string,unknown>&{id:string})[];
  return {photos:rows.map(p=>({...p,recommendedByMe:!!p.recommendedByMe})),total,hasMore:offset+rows.length<total,sort};
}
export function recommendPlacePhoto(db:DatabaseSync,placeId:string,photoId:string,travelerKey:string,recommended:boolean) {
  if(!db.prepare(`SELECT id FROM human_events WHERE id=? AND placeId=? AND visibility='PUBLIC' AND moderationStatus='visible' AND ${realPhotoSql()}`).get(photoId,placeId))return null;
  if(recommended)db.prepare('INSERT OR IGNORE INTO photo_recommendations(photoId,travelerKey,createdAt) VALUES(?,?,?)').run(photoId,travelerKey,new Date().toISOString());
  else db.prepare('DELETE FROM photo_recommendations WHERE photoId=? AND travelerKey=?').run(photoId,travelerKey);
  const count=(db.prepare('SELECT COUNT(*) AS n FROM photo_recommendations WHERE photoId=?').get(photoId) as {n:number}).n;
  return {photoId,recommendationCount:count,recommendedByMe:recommended};
}
export function mountPlaceRecommendations(app:Express,db:DatabaseSync,exists:(id:string)=>boolean) {
  initializeRecommendations(db);
  const key=(value:string|undefined)=>value&&/^[a-zA-Z0-9._:-]{8,160}$/.test(value)?value:'';
  app.get('/api/v2/places/:placeId/photos',(req,res)=>{
    const placeId=String(req.params.placeId);if(!exists(placeId)){res.status(404).json({error:'명소를 찾지 못했어요.'});return;}
    const offset=Math.max(0,Math.min(10000,Math.trunc(Number(req.query.offset)||0)));
    res.set('Cache-Control','private, no-store').json(listPlacePhotos(db,placeId,key(req.get('X-Traveler-Key')),req.query.sort==='recent'?'recent':'recommended',offset));
  });
  app.get('/api/v2/places/:placeId/photos/:photoId/translation',async(req,res)=>{
    const target=req.query.target;
    if(!isContentLanguage(target)){res.status(400).json({error:'Unsupported language'});return;}
    const post=db.prepare(`SELECT memo FROM human_events WHERE id=? AND placeId=? AND visibility='PUBLIC' AND moderationStatus='visible' AND ${realPhotoSql()}`)
      .get(req.params.photoId,req.params.placeId) as {memo:string}|undefined;
    if(!post){res.status(404).json({error:'Post not found'});return;}
    try {
      const translated=await translateFields([post.memo.replace(/^\[(여행|맛집|사진)\]\s*/,'').slice(0,1800)],target);
      res.set('Cache-Control','private, no-store').json({body:translated.fields[0],changed:translated.changed,models:translated.models});
    }catch(error){res.status(error instanceof TranslationBusy?429:503).json({error:'Translation unavailable'});}
  });
  app.put('/api/v2/places/:placeId/photos/:photoId/recommendation',(req,res)=>{
    const travelerKey=key(req.get('X-Traveler-Key'));
    if(!travelerKey||typeof req.body?.recommended!=='boolean'){res.status(400).json({error:'추천 상태를 확인하지 못했어요. 다시 시도해 주세요.'});return;}
    const placeId=String(req.params.placeId);if(!exists(placeId)){res.status(404).json({error:'명소를 찾지 못했어요.'});return;}
    const result=recommendPlacePhoto(db,placeId,String(req.params.photoId),travelerKey,req.body.recommended);
    if(!result){res.status(404).json({error:'공개된 사진을 찾지 못했어요.'});return;}
    res.set('Cache-Control','private, no-store').json(result);
  });
}
