import type {DatabaseSync} from 'node:sqlite';
import {createHash, randomUUID} from 'node:crypto';
import {featureTags, type PlaceOptions} from '../src/mobile/placeOptions.ts';

export function initializeOffers(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS object_options(
    placeId TEXT PRIMARY KEY REFERENCES community_objects(placeId), settings TEXT NOT NULL, closed INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS event_entries(
    placeId TEXT NOT NULL REFERENCES object_options(placeId), traveler TEXT NOT NULL, createdAt TEXT NOT NULL,
    PRIMARY KEY(placeId,traveler));`);
}
const answerHash = (s:string) => createHash('sha256').update(s.normalize('NFKC').trim().toLowerCase()).digest('hex');
export function purchaseOptions(kind:string,input:PlaceOptions) {
  const features=featureTags(input.features);
  if(features.length && kind!=='food') throw Error('맛집에 등록할 특징을 확인해 주세요.');
  const offer=input.offer;
  if(offer===undefined) return {features,offer:null};
  if(kind!=='event' || !offer || typeof offer.question!=='string' || typeof offer.answer!=='string' ||
    offer.question.length>160 || offer.answer.length>60 || !!offer.question.trim()!==!!offer.answer.trim() ||
    !Number.isSafeInteger(offer.points) || offer.points<0 || offer.points>10000 ||
    !Number.isSafeInteger(offer.slots) || offer.slots<0 || offer.slots>100 ||
    !!offer.points!==!!offer.slots || (!offer.points && !offer.question.trim())) throw Error('미션 질문·정답 또는 선물 포인트와 인원을 확인해 주세요.');
  return {features,offer:{question:offer.question.trim(),answerHash:offer.question.trim()?answerHash(offer.answer):'',points:offer.points,slots:offer.slots}};
}
export type Settings=ReturnType<typeof purchaseOptions>;
export function ledger(db:DatabaseSync,owner:string,delta:number,kind:string,reference:string) {
  db.prepare('INSERT INTO point_ledger VALUES(?,?,?,?,?,?)').run(randomUUID(),owner,delta,kind,reference,new Date().toISOString());
}
export function eventAction(db:DatabaseSync,id:string,key:string,action:'join'|'close',answer:unknown) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=db.prepare(`SELECT o.settings,o.closed,c.ownerKey,
      (SELECT COUNT(*) FROM event_entries WHERE placeId=o.placeId) AS used
      FROM object_options o JOIN community_objects c USING(placeId) WHERE o.placeId=?`).get(id);
    const offer=row && (JSON.parse(String(row.settings)) as Settings).offer;
    if(!row || !offer) throw Error('참여할 이벤트를 찾지 못했어요.');
    if(action==='close'){
      if(row.ownerKey!==key) throw Error('이벤트를 만든 여행자만 종료할 수 있어요.');
      if(!row.closed){
        const refund=offer.points*(offer.slots-Number(row.used));
        if(refund>0) ledger(db,key,refund,'event_refund','event-refund:'+id);
        db.prepare('UPDATE object_options SET closed=1 WHERE placeId=?').run(id);
      }
    } else if(!db.prepare('SELECT 1 FROM event_entries WHERE placeId=? AND traveler=?').get(id,key)){
      if(row.ownerKey===key) throw Error('다른 여행자가 참여할 수 있어요.');
      if(row.closed || (offer.points && Number(row.used)>=offer.slots)) throw Error('마감된 이벤트예요.');
      if(offer.answerHash && (typeof answer!=='string'||answer.length>60||answerHash(answer)!==offer.answerHash)) throw Error('정답을 다시 확인해 주세요.');
      db.prepare('INSERT INTO event_entries VALUES(?,?,?)').run(id,key,new Date().toISOString());
      if(offer.points) ledger(db,key,offer.points,'event_gift','event-gift:'+id+':'+key);
    }
    db.exec('COMMIT');
  } catch(error){db.exec('ROLLBACK');throw error}
}
