import { apiFetch } from '../utils/api';
import { useEffect, useMemo, useState } from 'react';
import type { RoadCamera } from './types';
type Catalog = { cameras: RoadCamera[]; countries: {code:string;name:string;count:number}[]; regions: {code:string;name:string}[]; total:number; overview:boolean; notice?:string; sourceUrl?:string; viewerUrl?:string };
const cache = new Map<string,Catalog>();
export function useCameraCatalog(enabled: boolean) {
  const [country,setCountry] = useState(''), [region,setRegion] = useState('');
  const [data,setData] = useState<Catalog>({ cameras:[], countries:[],regions:[],total:0,overview:true });
  const [loadedKey,setLoadedKey] = useState('');
  const [error,setError] = useState(false), [loading,setLoading] = useState(false), [retry,setRetry] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController(), key = `${country}/${region}`;
    setError(false);setLoading(true);setData(old=>({...old,cameras:[]}));
    if (cache.has(key) && !retry) { setData(cache.get(key)!);setLoadedKey(key);setLoading(false);return; }
    apiFetch(`/api/v2/camera-catalog?country=${encodeURIComponent(country)}&region=${encodeURIComponent(region)}`,{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<Catalog>}).then(value=>{
      if(controller.signal.aborted)return;if(cache.size>=8)cache.delete(cache.keys().next().value!);cache.set(key,value);setData(value);setLoadedKey(key);
    }).catch(()=>{if(!controller.signal.aborted)setError(true)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    return()=>controller.abort();
  },[enabled,country,region,retry]);
  return useMemo(()=>({...data,cameras:loadedKey===`${country}/${region}`?data.cameras:[],country,region,error,loading,chooseCountry:(code:string)=>{setCountry(code);setRegion('');setRetry(0)},chooseRegion:setRegion,reload:()=>setRetry(n=>n+1)}),[data,country,region,error,loading,loadedKey]);
}
