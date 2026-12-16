import type {Express} from 'express';
import type {DatabaseSync} from 'node:sqlite';
import {travelerKey} from './moderation.ts';
import {markerGrowth} from '../src/mobile/registeredPlaces.ts';

export function initializeMarkerRecommendations(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS marker_votes (
    markerId TEXT NOT NULL REFERENCES human_events(id) ON DELETE CASCADE,
    travelerKey TEXT NOT NULL,
    PRIMARY KEY(markerId, travelerKey)
  )`);
}

export function mountMarkerRecommendations(app:Express,db:DatabaseSync) {
  app.put('/api/v2/marker-shares/:id/recommendation',(req,res)=>{
    const viewer=travelerKey(req.get('X-Traveler-Key'));
    const recommended=req.body?.recommended;
    if(!viewer || typeof recommended!=='boolean') return res.status(400).json({error:'좋아요 상태를 확인해 주세요.'});
    const marker=db.prepare(`SELECT id,ownerKey FROM human_events WHERE id=?
      AND visibility='PUBLIC' AND moderationStatus='visible'
      AND registeredPlaceKind IN ('sight','food','event','festival','other')`).get(String(req.params.id));
    if(!marker) return res.status(404).json({error:'공개 장소를 찾지 못했어요.'});
    if(marker.ownerKey===viewer) return res.status(403).json({error:'내 장소는 다른 여행자의 좋아요로 자라요.'});
    if(recommended) db.prepare('INSERT OR IGNORE INTO marker_votes VALUES (?,?)').run(marker.id,viewer);
    else db.prepare('DELETE FROM marker_votes WHERE markerId=? AND travelerKey=?').run(marker.id,viewer);
    const count=db.prepare('SELECT COUNT(*) AS total FROM marker_votes WHERE markerId=?').get(marker.id);
    return res.set('Cache-Control','no-store').json(markerGrowth(Number(count?.total),recommended));
  });
}
