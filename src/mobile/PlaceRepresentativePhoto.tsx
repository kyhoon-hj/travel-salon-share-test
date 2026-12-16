import {useEffect,useState} from 'react';
import {ImageIcon,RefreshCw} from 'lucide-react';
import {apiAssetUrl,apiFetch} from '../utils/api';
import type {PlacePhotoResult} from './placePhotoTypes';

export function PlaceRepresentativePhoto({id,name,community=false,businessPhoto,dining=false,revision=0}:{id:string;name:string;community?:boolean;businessPhoto?:string;dining?:boolean;revision?:number}){
  const [failedBusinessPhoto,setFailedBusinessPhoto]=useState('');
  const [result,setResult]=useState<PlacePhotoResult|null>(null),[state,setState]=useState<'loading'|'ready'|'empty'|'error'>('loading'),[retry,setRetry]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();setResult(null);setState(community?'empty':'loading');if(community)return;
    apiFetch(`/api/v2/tourism/places/${encodeURIComponent(id)}/photo`,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(25000)])}).then(async r=>{if(!r.ok)throw Error();const data:PlacePhotoResult=await r.json();if(!abort.signal.aborted){setResult(data);setState(data.photo||data.communityPhotoUrl?'ready':'empty');}}).catch(()=>{if(!abort.signal.aborted)setState('error');});
    return()=>abort.abort();
  },[id,retry,community,revision]);
  if(businessPhoto&&failedBusinessPhoto!==businessPhoto)return <figure className="place-representative-photo"><img src={apiAssetUrl(businessPhoto)} alt={name} decoding="async" onError={()=>setFailedBusinessPhoto(businessPhoto)}/></figure>;
  if(state==='loading')return <div className="place-photo-placeholder" role="status"><ImageIcon size={26}/><span>장소 사진을 불러오고 있어요</span></div>;
  if(state==='empty')return <div className="place-photo-empty"><ImageIcon size={23}/><span>{dining?'가게 사진이 아직 없어요. 아래에서 방문 사진을 공유할 수 있어요.':community?'아래에서 이 장소의 첫 사진을 나눠 주세요.':'아직 확인된 대표 사진이 없어요.'}</span></div>;
  if(state==='ready'&&result?.communityPhotoUrl)return <figure className="place-representative-photo">
    <img src={apiAssetUrl(result.communityPhotoUrl)} alt={`${name} · 여행자가 공유한 사진`} decoding="async" onError={()=>setState('error')}/>
    <figcaption>여행자가 공유한 사진</figcaption>
  </figure>;
  const photo=result?.photo;
  if(state==='error'||!photo)return <div className="place-photo-empty" role="status"><span>장소 사진을 불러오지 못했어요.</span><button className="text-button" onClick={()=>setRetry(n=>n+1)}><RefreshCw size={16}/>다시 보기</button></div>;
  return <figure className="place-representative-photo"><img src={photo.url} alt={`${name} · ${photo.title}`} decoding="async" referrerPolicy="no-referrer" onError={()=>setState('error')}/><figcaption><a href={photo.sourceUrl} target="_blank" rel="noreferrer">사진: {photo.author}</a><a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a><small>화면 비율에 맞게 표시 · <a href={photo.sourceUrl} target="_blank" rel="noreferrer">원본·출처</a></small></figcaption></figure>;
}
