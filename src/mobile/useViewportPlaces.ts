import {useEffect,useRef,useState} from 'react';
import {apiFetch} from '../utils/api';
import {viewportScope,viewportFilterKey,tourismParams,type MapBounds,type TourismScope} from './tourismTypes';
import type {StoryPlace} from './travelPlaces';
export type VisiblePlaces={markers:StoryPlace[];total:number;markerLimit:number;nearest?:StoryPlace};
export function useViewportPlaces(enabled:boolean,bounds:MapBounds|null,scope:TourismScope|null){
  const [response,setResponse]=useState<{filterKey:string;data:VisiblePlaces}|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(false),[retry,setRetry]=useState(0);
  const cache=useRef(new Map<string,VisiblePlaces>());
  const key=bounds?tourismParams(viewportScope(scope,bounds)).toString():'';
  const filterKey=viewportFilterKey(scope);
  const useCache=!scope?.bookable;
  useEffect(()=>{
    if(!enabled||!key){setLoading(false);return;}
    const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined,inFlight=false;
    const load=()=>{
      if(document.hidden||inFlight)return;
      const hit=useCache?cache.current.get(key):undefined;if(hit){setResponse({filterKey,data:hit});setError(false);setLoading(false);return;}
      setLoading(true);setError(false);
      timer=setTimeout(()=>{inFlight=true;void apiFetch('/api/v2/tourism/viewport?'+key,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])}).then(async r=>{
        if(!r.ok)throw Error();
        const next:VisiblePlaces=await r.json();
        if(controller.signal.aborted)return;
        if(useCache){
          if(cache.current.size>=18)cache.current.delete(cache.current.keys().next().value!);
          cache.current.set(key,next);
        }
        setResponse({filterKey,data:next});
      }).catch(()=>{if(!controller.signal.aborted)setError(true);}).finally(()=>{inFlight=false;if(!controller.signal.aborted)setLoading(false);});},450);
    };
    load();const visibility=()=>{if(!document.hidden){clearTimeout(timer);load();}};document.addEventListener('visibilitychange',visibility);
    return()=>{controller.abort();clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);};
  },[enabled,key,filterKey,retry,useCache]);
  // Keep the previous viewport during a pan/request/failure, but never cross a filter change.
  return{result:response?.filterKey===filterKey?response.data:null,loading,error,reload:()=>{cache.current.delete(key);setRetry(n=>n+1);}};
}
