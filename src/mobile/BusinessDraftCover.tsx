import {useEffect,useState} from 'react';
import {apiFetch} from '../utils/api';

export function BusinessDraftCover({path,traveler,admin,space,alt='등록한 대표 사진'}: {path:string;traveler?:string;admin?:string;space?:string|null;alt?:string}) {
  const [image,setImage]=useState(''),[failed,setFailed]=useState(false);
  useEffect(()=>{
    const abort=new AbortController();let url='';setImage('');setFailed(false);
    const headers=new Headers();
    if(admin)headers.set('Authorization',`Bearer ${admin}`);
    if(traveler)headers.set('X-Traveler-Key',traveler);
    apiFetch(path,{headers,signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])},space)
      .then(async response=>{
        if(!response.ok)throw Error();const blob=await response.blob();
        if(!abort.signal.aborted){url=URL.createObjectURL(blob);setImage(url);}
      }).catch(()=>{if(!abort.signal.aborted)setFailed(true);});
    return()=>{abort.abort();if(url)URL.revokeObjectURL(url);};
  },[path,traveler,admin,space]);
  return image?<img className="business-cover-image" src={image} alt={alt}/>:failed?<small role="status">사진을 불러오지 못했어요.</small>:<small role="status">사진을 불러오는 중…</small>;
}
