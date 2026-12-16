import {EventParticipation} from './EventParticipation';
import { apiFetch } from '../utils/api';
import { useState } from 'react';
import { OBJECT_KINDS,STAR_THRESHOLDS,type CommunityObject } from './communityObjects';
import { getTravelerKey } from '../utils/traveler';
import type {MarkerGrowth} from './registeredPlaces';

function GrowthCard({growth,rank,category,mine,onVote}:{growth:MarkerGrowth;rank:string;category:string;mine:boolean;onVote:(recommended:boolean)=>Promise<void>}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const next=STAR_THRESHOLDS[growth.level];
  async function vote(){
    setBusy(true);setError('');
    try{await onVote(!growth.recommendedByMe)}
    catch(error){setError((error as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="object-growth"><div>
    <span className="object-stars" aria-label={`별 ${growth.level}개`}><span aria-hidden="true">{'★'.repeat(growth.level)}{'☆'.repeat(5-growth.level)}</span></span>
    <strong>{rank}</strong><small>{category} · 좋아요 {growth.votes.toLocaleString()}개</small>
  </div>{next?<><progress aria-label="다음 별까지 받은 좋아요" max={next} value={growth.votes}/><p>다음 별까지 좋아요 {(next-growth.votes).toLocaleString()}개</p></>:<p>여행자들의 좋아요로 별 다섯을 모았어요!</p>}
    <button className="primary full" aria-pressed={growth.recommendedByMe} disabled={busy||mine} onClick={()=>void vote()}>{mine?'내 장소 · 여행자의 좋아요를 기다려요':busy?'반영 중…':growth.recommendedByMe?'좋아요 취소':'이 장소 좋아요'}</button>
    {error&&<p role="alert">{error}</p>}
  </section>;
}
async function submitRecommendation<T>(path:string,recommended:boolean):Promise<T>{
  const response=await apiFetch(path,{method:'PUT',headers:{'Content-Type':'application/json','X-Traveler-Key':getTravelerKey()},body:JSON.stringify({recommended}),signal:AbortSignal.timeout(15000)});
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result)throw Error(result?.error||'좋아요를 반영하지 못했어요. 다시 시도해 주세요.');
  return result;
}
export function MarkerRecommendation({id,growth,category,mine,onChanged}:{id:string;growth:MarkerGrowth;category:string;mine:boolean;onChanged:(growth:MarkerGrowth)=>void}){
  return <GrowthCard growth={growth} rank={growth.level?`${growth.level}성 장소`:'새로 등록된 장소'} category={category} mine={mine} onVote={async recommended=>{
    onChanged(await submitRecommendation<MarkerGrowth>(`/api/v2/marker-shares/${encodeURIComponent(id)}/recommendation`,recommended));
  }}/>;
}
export default function ObjectGrowth({id,object,onChanged}:{id:string;object:CommunityObject;onChanged:()=>Promise<void>}){
  return <>{object.features?.length ? <p className="public-features">{object.features.join(' · ')}</p>:null}
    {object.offer && <EventParticipation key={id} id={id} mine={object.mine} offer={object.offer} onChanged={onChanged}/>}
    <GrowthCard growth={object} rank={object.rank} category={OBJECT_KINDS[object.kind].name} mine={object.mine}
      onVote={async recommended=>{await submitRecommendation(`/api/v2/objects/${encodeURIComponent(id)}/recommendation`,recommended);await onChanged()}}/>
  </>;
}
