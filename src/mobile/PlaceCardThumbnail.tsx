import {useEffect,useRef,useState} from 'react';
import {apiAssetUrl,apiFetch} from '../utils/api';
import {placeIconUrl} from './g1MapIcons';
import type {PlacePhotoResult} from './placePhotoTypes';
import type {StoryPlace} from './travelPlaces';

const requests:{signal:AbortSignal;run:()=>Promise<void>}[]=[];
let activeRequests=0;
function loadVisiblePhotos() {
  while(activeRequests<2&&requests.length){
    const request=requests.shift()!;
    if(request.signal.aborted)continue;
    activeRequests++;
    void request.run().catch(()=>{}).finally(()=>{activeRequests--;loadVisiblePhotos();});
  }
}

export function PlaceCardThumbnail({place,enabled,diningCoverRevision}:{place:StoryPlace;enabled:boolean;diningCoverRevision?:number}) {
  const node=useRef<HTMLSpanElement>(null);
  const [result,setResult]=useState<PlacePhotoResult|null>(null);
  const [invalid,setInvalid]=useState('');
  const [revealed,setRevealed]=useState(false);
  const uploaded=place.registeredMarker?.photoUrl||place.business?.coverPhotoUrl||place.coverPhotoUrl;
  const coverRevision=place.diningKind?diningCoverRevision:undefined;
  const useCatalog=!uploaded&&!place.registeredMarker&&!place.communityObject&&!place.business&&!place.visitorFacility
    &&(!place.diningKind||coverRevision!==undefined);
  useEffect(()=>{
    const element=node.current;
    if(!enabled||!element)return;
    setResult(null);
    const abort=new AbortController();
    const reveal=()=>{
      setRevealed(true);
      if(!useCatalog)return;
      const load=async()=>{
        const response=await apiFetch(`/api/v2/tourism/places/${encodeURIComponent(place.id)}/photo`,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(24000)])});
        if(!response.ok)return;
        const result:PlacePhotoResult=await response.json();
        if(!abort.signal.aborted)setResult(result);
      };
      if(coverRevision!==undefined){void load().catch(()=>{});return;}
      requests.push({signal:abort.signal,run:load});
      loadVisiblePhotos();
    };
    if(typeof IntersectionObserver==='undefined'){reveal();return()=>abort.abort();}
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      observer.disconnect();
      reveal();
    },{threshold:.3});
    observer.observe(element);
    return()=>{observer.disconnect();abort.abort();};
  },[enabled,place.id,useCatalog,coverRevision]);
  const photo=uploaded?null:result?.photo;
  const image=enabled&&revealed&&(uploaded||result?.communityPhotoUrl||photo?.url),shown=!!image&&invalid!==image;
  return <span className="place-card-thumb" ref={node} data-photo={shown} title={shown&&photo?`${photo.title} · ${photo.author} · ${photo.license}`:undefined}>
    <img alt="" draggable={false} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      src={shown?apiAssetUrl(image):placeIconUrl(place)} onError={shown?()=>setInvalid(image):undefined}/>
    {shown&&photo&&<small className="place-thumb-credit">{photo.author} · {photo.license}</small>}
  </span>;
}
