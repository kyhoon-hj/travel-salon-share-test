import {useEffect,useState} from 'react';
import {MapPin,Search} from 'lucide-react';
import {apiFetch} from '../utils/api';
import type {StoryPlace} from './travelPlaces';
import type {TourismResult} from './tourismTypes';

export function RoutePlaceSearch({label,domesticOnly,onPick,onMap}: {
  label:string;
  domesticOnly?:boolean;
  onPick:(place:StoryPlace)=>void;
  onMap:()=>void;
}) {
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<StoryPlace[]>([]);
  const [status,setStatus]=useState('');
  useEffect(()=>{
    const name=query.trim();
    setResults([]);
    setStatus(name?'검색 중…':'');
    if(!name)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const params=new URLSearchParams({area:domesticOnly?'domestic':'all',facility:'include',query:name});
        const response=await apiFetch('/api/v2/tourism/places?'+params,{
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]),
        });
        if(!response.ok)throw Error();
        const data:TourismResult=await response.json();
        if(controller.signal.aborted)return;
        setResults(data.items.slice(0,7));
        setStatus(data.items.length?'':'등록된 장소가 없어요. 지도에서 위치를 고를 수 있어요.');
      }catch{
        if(!controller.signal.aborted)setStatus('검색을 불러오지 못했어요. 검색어를 다시 입력해 주세요.');
      }
    },280);
    return()=>{clearTimeout(timer);controller.abort()};
  },[domesticOnly,query]);
  return <div className="route-place-search">
    <label><Search size={17}/><input type="search" aria-label={label+' 검색'} placeholder="등록된 장소 이름이나 주소"
      value={query} maxLength={100} onChange={event=>setQuery(event.target.value)}/></label>
    {!!results.length && <ul>{results.map(place=><li key={place.id}>
      <button type="button" onClick={()=>onPick(place)}><MapPin size={16}/><span><strong>{place.name}</strong>
        <small>{place.address || [place.cityName,place.country].filter(Boolean).join(' · ')}</small></span></button>
    </li>)}</ul>}
    {status&&<p role="status">{status}</p>}
    <button type="button" className="secondary full" onClick={onMap}><MapPin size={17}/>지도에서 위치 고르기</button>
  </div>;
}
