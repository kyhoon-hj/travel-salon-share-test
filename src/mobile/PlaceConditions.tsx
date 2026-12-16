import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {BusFront,CalendarDays,ChevronLeft,CloudSun,X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import {courseNearbyCopy} from './coursePlaybackCopy';
import {FestivalInfo} from './FestivalCards';
import NearbyEvents,{hasKoreanSchedules} from './NearbyEvents';
import type {WeatherPlace} from './NearbyWeather';
import type {TransitPoint} from './PlaceTransit';
import {nearbyDataCopy} from './nearbyDataCopy';
import {copy,searchCopy,type TravelLanguage} from './travelPreferences';
import type {DiscoverData,TravelEvent} from './types';
import './map-sheet.css';
import './place-conditions.css';

export type ConditionsPlace=WeatherPlace&{plannedDay?:string;plannedArrival?:string;suggestedOrigin?:TransitPoint};
const ForecastCard=lazy(()=>import('./NearbyWeather').then(module=>({default:module.ForecastCard})));
const PlaceTransit=lazy(()=>import('./PlaceTransit'));
const views=[{key:'weather',Icon:CloudSun},{key:'traffic',Icon:BusFront},{key:'events',Icon:CalendarDays}] as const;
type View=typeof views[number]['key'];
const backToEvents={ko:'행사 목록',en:'Event list',ja:'イベント一覧','zh-Hans':'活动列表','zh-Hant':'活動列表'};

export default function PlaceConditions({place,language,onClose}:{
  place:ConditionsPlace;language:TravelLanguage;onClose:()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const close=useRef<HTMLButtonElement>(null);
  const [view,setView]=useState<View>('weather');
  const [opened,setOpened]=useState<View[]>(['weather']);
  const [festival,setFestival]=useState<TravelEvent|null>(null);
  const [schedule,setSchedule]=useState<{data:DiscoverData|null;status:'loading'|'ready'|'error'}>({data:null,status:'loading'});
  const [attempt,retry]=useState(0);
  const eventTrigger=useRef<HTMLElement|null>(null);
  const back=useRef<HTMLButtonElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const needsEvents=opened.includes('events')&&hasKoreanSchedules(place);
  const {lat,lng}=place;

  useLayoutEffect(()=>{
    const node=dialog.current;
    const trigger=document.activeElement;
    node?.showModal();
    close.current?.focus({preventScroll:true});
    return ()=>{
      node?.close();
      if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});
    };
  },[]);
  useEffect(()=>{
    if(!needsEvents)return;
    const request=new AbortController();
    setSchedule(previous=>({...previous,status:'loading'}));
    const params=new URLSearchParams({region:'map',lat:lat.toFixed(6),lng:lng.toFixed(6),eventsOnly:'1'});
    void apiFetch('/api/v2/discover?'+params,{signal:AbortSignal.any([request.signal,AbortSignal.timeout(40000)])})
      .then(async response=>{
        if(!response.ok)throw Error();
        const data:DiscoverData=await response.json();
        if(!request.signal.aborted)setSchedule({data,status:'ready'});
      }).catch(()=>{if(!request.signal.aborted)setSchedule({data:null,status:'error'});});
    return ()=>request.abort();
  },[needsEvents,lat,lng,attempt]);
  useLayoutEffect(()=>{
    if(festival)back.current?.focus({preventScroll:true});
  },[festival,view]);

  function changeView(next:View) {
    setView(next);
    if(!opened.includes(next))setOpened([...opened,next]);
    if(body.current)body.current.scrollTop=0;
  }
  function openEvent(event:TravelEvent) {
    eventTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setFestival(event);
    if(body.current)body.current.scrollTop=0;
  }
  function closeEvent() {
    setFestival(null);
    requestAnimationFrame(()=>eventTrigger.current?.focus());
  }
  const labels=copy[language];
  return <dialog ref={dialog} className="map-sheet place-conditions" lang={language} aria-labelledby="place-conditions-title"
    onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="map-sheet-inner">
      <header className="sheet-header">
        <h2 id="place-conditions-title">{place.name}</h2>
        <button ref={close} className="icon-button" type="button" aria-label={searchCopy[language].close} onClick={onClose}><X size={20}/></button>
      </header>
      <div className="place-conditions-tabs" role="group" aria-label={courseNearbyCopy[language].open}>
        {views.map(({key,Icon})=><button type="button" key={key} aria-pressed={view===key} onClick={()=>changeView(key)}><Icon size={18} aria-hidden="true"/>{labels[key]}</button>)}
      </div>
      <div className="place-conditions-body" ref={body}>
        <div hidden={view!=='weather'}><Suspense fallback={<p role="status">{labels.weather}…</p>}>
          <ForecastCard place={place} language={language} plannedDay={place.plannedDay} plannedArrival={place.plannedArrival} showTitle={false}/>
        </Suspense></div>
        {opened.includes('traffic')&&<div hidden={view!=='traffic'}><Suspense fallback={<p role="status">{nearbyDataCopy[language].transitLoading}</p>}>
          <PlaceTransit language={language} destination={place} suggestedOrigin={place.suggestedOrigin}/>
        </Suspense></div>}
        {opened.includes('events')&&<div hidden={view!=='events'}>
          <div hidden={!!festival}>
            <NearbyEvents point={place} language={language} plannedDay={place.plannedDay} discover={schedule.data}
              loading={needsEvents&&schedule.status==='loading'} error={schedule.status==='error'} onRefresh={()=>retry(n=>n+1)} onOpen={openEvent}/>
          </div>
          {festival&&<article className="festival-detail place-conditions-festival">
            <button ref={back} type="button" className="text-button" onClick={closeEvent}><ChevronLeft size={18}/>{backToEvents[language]}</button>
            <h3 lang="ko">{festival.title}</h3>
            <FestivalInfo event={festival} language={language} receivedAt={schedule.data?.scheduleSnapshotAt} stale={schedule.data?.eventStatus==='stale'}/>
          </article>}
        </div>}
      </div>
    </div>
  </dialog>;
}
