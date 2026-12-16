import { apiFetch } from '../utils/api';
import { useEffect, useRef, useState } from 'react';
import { X, Building2, MapPin, Search, LocateFixed, CalendarDays } from 'lucide-react';
import { PLACE_FILTERS, placeCategory, type StoryPlace } from './travelPlaces';
import { DEFAULT_TOURISM_SCOPE, facilityDefaultScope, tourismParams, type MapBounds, type TourismScope, type TourismResult, type TourismRegions, type RegionOption } from './tourismTypes';
import {copy, countryLabel, destinations, searchCopy, type Destination, type TravelLanguage} from './travelPreferences';
import {FACILITY_KINDS, facilityCopy, hasInternationalFacilities, isFacilityKind, isTravelSafetyFacility, visitorHelpCopy, type FacilityKind} from './visitorFacilities';
import {DiplomaticHelp,facilityLabel,TravelSafetyHelp} from './VisitorFacilityPanel';
import {PLACE_THEMES,placeQueryTerms,themeAreaBounds,type PlaceThemeId} from './placeThemes';
import {placeOrigin,placeStars,type PlaceOrigin} from './g1MapStyle';
import {getTravelerKey} from '../utils/traveler';
import {PlaceCardThumbnail} from './PlaceCardThumbnail';
import {interpretMapSearch,mapSearchCriteria,useDefaultSearchArea} from './mapSearch';
import {bookingDiscoveryCopy,mapSearchCopy,placeActionCopy,searchConditionCopy,searchConditionLabel,themeLabel} from './mapSearchCopy';
export type TourismSelection = { scope:TourismScope; result:TourismResult };
type Props = { selection:TourismSelection|null; initialScope?:TourismScope; initialFacility?:FacilityKind; themeRegion?:string; naturalEntry?:{label:string;bounds:MapBounds}; language?:TravelLanguage; bounds:MapBounds|null; visible:boolean; covered:boolean; setVisible:(v:boolean)=>void; onClose:()=>void; onClear:()=>void; onSelect:(p:StoryPlace,selection:TourismSelection)=>void; onApply:(selection:TourismSelection)=>void };
export default function PlaceBrowser({selection,initialScope=DEFAULT_TOURISM_SCOPE,initialFacility,themeRegion,naturalEntry,language='ko',bounds,visible,covered,setVisible,onClose,onClear,onSelect,onApply}:Props) {
  const labels=searchCopy[language];
  const text=mapSearchCopy[language];
  const booking=bookingDiscoveryCopy[language];
  const conditionText=searchConditionCopy[language];
  const find=copy[language].find;
  const facilityLabels=facilityCopy[language];
  const [scope,setScope]=useState<TourismScope>(selection?.scope||(initialFacility?facilityDefaultScope(initialFacility):initialScope));
  const facility=scope.facility&&isFacilityKind(scope.facility)?scope.facility:undefined;
  const [advanced,setAdvanced]=useState(!!initialFacility);
  const freeSearch=!!naturalEntry&&!advanced&&!facility;
  const exploring=freeSearch||!!themeRegion;
  const international=facility&&hasInternationalFacilities(facility);
  const [query,setQuery]=useState(scope.query),[result,setResult]=useState<TourismResult|null>(selection?.result||null);
  const [themeArea,setThemeArea]=useState<'home'|'map'|'all'>('home');
  const [regions,setRegions]=useState<TourismRegions|null>(null),[loading,setLoading]=useState(false),[moreBusy,setMoreBusy]=useState(false),[error,setError]=useState(''),[regionError,setRegionError]=useState('');
  const [retry,setRetry]=useState(0),pageAbort=useRef<AbortController|null>(null);
  const [locationLabel,setLocationLabel]=useState(''),[locating,setLocating]=useState(false);
  const locationRequest=useRef(0);
  useEffect(()=>()=>{locationRequest.current++;},[]);
  const lastPicked = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!covered && lastPicked.current) {
      lastPicked.current.focus({preventScroll: true});
      lastPicked.current = null;
    }
  }, [covered]);
  const key=JSON.stringify(scope),regionKey=JSON.stringify([scope.area,scope.country,scope.province,scope.district,scope.facility]);
  useEffect(()=>{
    if(themeRegion||freeSearch)return;
    const abort=new AbortController();setRegions(null);setRegionError('');
    apiFetch(`/api/v2/tourism/regions?${tourismParams(scope)}`,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(15000)]),cache:'no-cache'}).then(async r=>{if(!r.ok)throw Error();const data=await r.json();if(!abort.signal.aborted)setRegions(data);}).catch(()=>{if(!abort.signal.aborted)setRegionError('지역 목록을 불러오지 못했어요. 다시 시도해 주세요.');});
    return()=>abort.abort();
  },[regionKey,retry,themeRegion,freeSearch]);
  useEffect(()=>{
    if(freeSearch&&!scope.query&&!scope.origin&&!scope.bookable){setResult(null);setLoading(false);setMoreBusy(false);setError('');return;}
    const abort=new AbortController();pageAbort.current?.abort();setLoading(true);setMoreBusy(false);setError('');setResult(null);
    apiFetch(`/api/v2/tourism/places?${tourismParams(scope)}&thumbnails=1`,{headers:{'X-Traveler-Key':getTravelerKey()},signal:AbortSignal.any([abort.signal,AbortSignal.timeout(15000)]),cache:'no-cache'}).then(async r=>{if(!r.ok)throw Error();const data=await r.json();if(!abort.signal.aborted)setResult(data);}).catch(()=>{if(!abort.signal.aborted)setError(text.error);}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});
    return()=>{abort.abort();pageAbort.current?.abort();};
  },[key,retry,freeSearch]);
  const choose=(change:Partial<TourismScope>)=>setScope(s=>({...s,query,bbox:undefined,...change}));
  function chooseFacility(value:string){
    if(isFacilityKind(value)){
      const defaults=facilityDefaultScope(value);
      setScope(s=>({...defaults,province:s.country===defaults.country?s.province:'',district:s.country===defaults.country?s.district:'',query:query.trim()}));
    }else setScope({...initialScope,facility:undefined,query:query.trim()});
  }
  async function more() {
    if(!result||moreBusy)return;
    const abort=new AbortController();pageAbort.current=abort;setMoreBusy(true);setError('');
    try {const params=tourismParams(scope);params.set('offset',String(result.offset+60));const response=await apiFetch(`/api/v2/tourism/places?${params}&thumbnails=1`,{headers:{'X-Traveler-Key':getTravelerKey()},signal:AbortSignal.any([abort.signal,AbortSignal.timeout(15000)]),cache:'no-cache'});if(!response.ok)throw Error();const next:TourismResult=await response.json();if(!abort.signal.aborted)setResult({...next,searchEvidence:{...result.searchEvidence,...next.searchEvidence},items:[...new Map([...result.items,...next.items].map(p=>[p.id,p])).values()]});}
    catch{if(!abort.signal.aborted)setError(text.error);}
    finally{if(!abort.signal.aborted)setMoreBusy(false);}
  }
  const displayCountry=(name:string)=>{
    const key=(Object.keys(destinations) as Destination[]).find(code=>destinations[code].country===name);
    return key&&(language!=='ko'||key==='TW')?countryLabel(language,key):name;
  };
  const select=(label:string,value:string,items:RegionOption[]|undefined,disabled:boolean,onChange:(v:string)=>void)=><label className="tourism-select"><span>{label}</span><select aria-label={label} value={value} disabled={disabled||!regions} onChange={e=>onChange(e.target.value)}><option value="">{labels.all}</option>{items?.map(o=><option key={o.name} value={o.name}>{label===labels.country?displayCountry(o.name):o.name}</option>)}</select></label>;
  const currentLabel=scope.bbox?(themeRegion&&themeArea==='home'?text.around(themeRegion):text.current):[scope.country&&displayCountry(scope.country),scope.province,scope.district,scope.neighborhood].filter(Boolean).join(' · ')||(scope.area==='overseas'?labels.overseas:labels.all);
  const title=freeSearch?text.title:themeRegion?text.theme:facility?facilityLabels[facility]:find;
  const intent=scope.natural&&scope.query?interpretMapSearch(scope.query):null;
  const criteria=intent&&language==='ko'?[scope.bbox&&(locationLabel||currentLabel),...mapSearchCriteria(intent)].filter(Boolean):[];
  const hasCriteria=!freeSearch||!!scope.query||!!scope.origin||!!scope.bookable;
  const draft=freeSearch?interpretMapSearch(query):null;
  const canFreeSearch=!!draft&&(!!placeQueryTerms(draft.keyword).length||!!(draft.nearby||draft.theme||draft.family||draft.preferences.length));
  function submit(value=query) {
    const raw=value.trim();
    setQuery(raw);
    const parsed=interpretMapSearch(raw);
    if(themeRegion){
      if(parsed.region&&themeArea==='home')setThemeArea('all');
      setScope(s=>({...s,query:raw,natural:raw?'1':undefined,theme:parsed.theme??s.theme,evidenceOnly:raw===s.query?s.evidenceOnly:undefined,
        bbox:themeArea==='home'?(parsed.region?undefined:initialScope.bbox):s.bbox}));
      return;
    }
    if(!freeSearch||!naturalEntry){
      setScope(s=>({...s,query:raw,bbox:undefined,explore:!facility&&raw?'1':undefined,natural:undefined}));
      return;
    }
    if(!placeQueryTerms(parsed.keyword).length&&!(parsed.nearby||parsed.theme||parsed.family||parsed.preferences.length))return;
    const request=++locationRequest.current;
    const commit=(bbox?:MapBounds,label='')=>{
      if(request!==locationRequest.current)return;
      setLocating(false);
      setLocationLabel(label);
      setScope(s=>({...DEFAULT_TOURISM_SCOPE,area:'all',country:'',explore:'1',natural:'1',query:raw,bbox,origin:s.origin,bookable:s.bookable,evidenceOnly:raw===s.query?s.evidenceOnly:undefined}));
    };
    if(parsed.nearby==='home'&&!parsed.region&&navigator.geolocation){
      setLocating(true);
      navigator.geolocation.getCurrentPosition(({coords})=>commit(themeAreaBounds({lat:coords.latitude,lng:coords.longitude}),text.nearby),
        ()=>commit(naturalEntry.bounds,text.around(naturalEntry.label)),{timeout:5000,maximumAge:60000});
      return;
    }
    const area=!parsed.region&&useDefaultSearchArea(parsed);
    const useViewport=parsed.nearby==='map'&&bounds;
    commit(area?(useViewport||naturalEntry.bounds):undefined,area?(useViewport?text.current:text.around(naturalEntry.label)):'');
  }
  function toggleSearchMode() {
    locationRequest.current++;
    setLocating(false);
    setAdvanced(freeSearch);
    if(freeSearch)setScope({...initialScope,bookable:scope.bookable,query:query.trim(),explore:query.trim()?'1':undefined});
    else setScope({...initialScope,query:''});
  }
  function selectThemeArea(next:typeof themeArea) {
    setThemeArea(next);
    setScope(s=>({...s,bbox:next==='home'?initialScope.bbox:next==='map'?bounds??undefined:undefined}));
  }
  function changeSearchFilters(change: Pick<Partial<TourismScope>,'origin'|'bookable'|'evidenceOnly'>) {
    pageAbort.current?.abort();
    setResult(null);
    setScope(s=>freeSearch&&!s.query&&naturalEntry
      ?{...s,area:'all',country:'',explore:'1',natural:'1',bbox:bounds??naturalEntry.bounds,...change}
      :{...s,...change});
  }
  return <div className="sheet-backdrop" inert={covered} style={covered ? {visibility: 'hidden'} : undefined}><section className={`sheet place-browser tourism-browser${themeRegion?' theme-browser':''}${freeSearch?' natural-place-search':''}`} role="dialog" aria-modal="true" aria-label={freeSearch||themeRegion?title:language==='ko'?'여행 명소 찾기':find}>
    <header className="sheet-header"><div><h2 lang={language}>{title}</h2>{!exploring&&<small lang={language}>{facility?(international?visitorHelpCopy[language].coverage:facilityLabels.area):language!=='ko'?labels.saved:regions?`국내 ${regions.domestic.toLocaleString()}곳 · 해외 ${regions.overseas.toLocaleString()}곳`:'여행 장소를 찾고 있어요'}</small>}</div><button className="icon-button" aria-label={labels.close} onClick={onClose}><X/></button></header>
    <div className="tourism-scroll">
      <form className="tourism-search" lang={language} onSubmit={e=>{e.preventDefault();submit();}}><input type="search" autoFocus={freeSearch} aria-label={exploring?text.input:labels.input} placeholder={exploring?text.input:labels.input} value={query} onChange={e=>{locationRequest.current++;setLocating(false);setQuery(e.target.value)}} maxLength={100}/><button aria-label={language==='ko'?'명소 검색':find} type="submit" disabled={locating||freeSearch&&!canFreeSearch}><Search size={18}/></button></form>
      {exploring&&<div className="map-search-sources" role="group" aria-label={text.source}>
        <button type="button" aria-pressed={!scope.origin} onClick={()=>{if(scope.origin)changeSearchFilters({origin:undefined});}}>{text.all}</button>
        {(['salon','traveler'] as const).map(origin=><button key={origin} type="button" aria-pressed={scope.origin===origin} onClick={()=>{if(scope.origin!==origin)changeSearchFilters({origin});}}>{text[origin]}</button>)}
      </div>}
      {!facility&&<div className="booking-search-filter">
        <button type="button" aria-pressed={!!scope.bookable} onClick={()=>changeSearchFilters({bookable:scope.bookable?undefined:'1'})}><CalendarDays size={16}/>{booking.badge}</button>
      </div>}
      {naturalEntry&&<button type="button" className="text-button map-search-mode" onClick={toggleSearchMode}>{freeSearch?text.conditions:text.sentence}</button>}
      {freeSearch?<>{!hasCriteria&&<div className="map-search-examples" role="group" aria-label={text.sentence}>
        {text.examples.map(example=><button type="button" key={example} onClick={()=>submit(example)}>{example}</button>)}
      </div>}{locating&&<p role="status">{text.location}</p>}</>:themeRegion?<><div className="theme-search-area" role="group" aria-label={labels.region}>
        <button type="button" aria-pressed={themeArea==='home'} onClick={()=>selectThemeArea('home')}>{text.around(themeRegion)}</button>
        <button type="button" disabled={!bounds} aria-pressed={themeArea==='map'} onClick={()=>selectThemeArea('map')}>{text.current}</button>
        <button type="button" aria-pressed={themeArea==='all'} onClick={()=>selectThemeArea('all')}>{language==='ko'?'전체 지역':labels.all}</button>
      </div><div className="theme-picker" role="group" aria-label={text.theme}>
        {(Object.entries(PLACE_THEMES) as [PlaceThemeId,(typeof PLACE_THEMES)[PlaceThemeId]][]).map(([id,theme])=><button type="button" key={id} aria-pressed={scope.theme===id} onClick={()=>setScope(s=>({...s,theme:s.theme===id?undefined:id}))}>
          <span aria-hidden="true">{theme.icon}</span><strong>{themeLabel(id,language)}</strong>
        </button>)}
      </div></>:<>
      <div className="tourism-modes" role="group" aria-label={facilityLabels.searchKind} lang={language}>
        <button type="button" aria-pressed={!facility} onClick={()=>{if(facility)chooseFacility('');}}><MapPin size={17}/>{facilityLabels.sights}</button>
        <button type="button" aria-pressed={!!facility} onClick={()=>{if(!facility)chooseFacility('airport');}}><Building2 size={17}/>{facilityLabels.heading}</button>
      </div>
      {facility&&<label className="tourism-select tourism-type" lang={language}><span>{facilityLabels.searchKind}</span><select value={facility} onChange={e=>chooseFacility(e.target.value)}>
        {FACILITY_KINDS.map(kind=><option key={kind} value={kind}>{facilityLabels[kind]}</option>)}
      </select></label>}
      {(!facility||international)&&<div className="chips place-areas" lang={language}>{(['domestic','overseas','all'] as const).map(area=><button key={area} aria-pressed={scope.area===area} className={scope.area===area?'active':''} onClick={()=>choose({area,country:area==='domestic'?'대한민국':'',province:'',district:'',neighborhood:''})}>{labels[area]}</button>)}</div>}
      <div className="tourism-region-grid">
        {scope.area!=='domestic'&&select(labels.country,scope.country,regions?.countries,false,v=>choose({country:v,province:'',district:'',neighborhood:''}))}
        {(scope.area==='domestic'||scope.country==='대한민국')&&select('시·도',scope.province,regions?.provinces,false,v=>choose({province:v,district:'',neighborhood:''}))}
        {(!isTravelSafetyFacility(facility)||scope.area==='domestic'||scope.country==='대한민국')&&select(language==='ko'&&(scope.area==='domestic'||scope.country==='대한민국')?'시·군·구':labels.region,scope.district,regions?.districts,scope.area==='domestic'?!scope.province:!scope.country,v=>choose({district:v,neighborhood:''}))}
        {!facility&&(scope.area==='domestic'||scope.country==='대한민국')&&select('읍·면·동',scope.neighborhood,regions?.neighborhoods,!scope.district,v=>choose({neighborhood:v}))}
      </div>
      {!facility&&<><p className="tourism-hint">{scope.area==='domestic'||scope.country==='대한민국'?'읍·면·동은 자료에 적힌 주소 기준이에요. 명소가 등록된 지역만 나와요.':'세계유산부터 박물관·성·사찰·공원·대학까지 한글로 찾아보세요.'}</p>
      <div className="place-filter-chips">{PLACE_FILTERS.map(f=><button className={scope.category===f?'active':''} aria-pressed={scope.category===f} key={f} onClick={()=>setScope(s=>({...s,category:f,query}))}>{f}</button>)}</div></>}
      <button className="secondary full tourism-current" disabled={!bounds||loading} onClick={()=>{setScope(s=>({...s,query:query.trim(),bbox:bounds!}));}}><LocateFixed size={17}/>현재 지도에서 찾기</button>
      </>}
      {isTravelSafetyFacility(facility)&&<TravelSafetyHelp language={language} kind={facility} country={scope.country}/>}
      {hasCriteria&&<div className="tourism-result-title" aria-live="polite"><strong>{loading?text.searching:text.results((result?.total||0).toLocaleString(language))}</strong><span>{freeSearch?(criteria.join(' · ')||scope.query||currentLabel):[currentLabel,scope.query,scope.theme&&themeLabel(scope.theme,language),facility?facilityLabels[facility]:scope.category!=='전체'&&scope.category].filter(Boolean).join(' · ')}</span>
        {result?.conditionMatches!==undefined&&<span className="map-search-evidence-note">{conditionText.summary(result.conditionMatches.toLocaleString(language))}</span>}
        {result?.exactFacility&&<span className="map-search-evidence-note">{conditionText.facility}</span>}</div>}
      {!!intent?.preferences.length&&<div className="booking-search-filter search-evidence-filter"><button type="button" aria-pressed={scope.evidenceOnly==='1'}
        onClick={()=>changeSearchFilters({evidenceOnly:scope.evidenceOnly?undefined:'1'})}>{conditionText.only}</button></div>}
      {!freeSearch&&<button className="text-button" onClick={()=>{setQuery('');setScope(themeRegion?{...initialScope,theme:undefined}:facility?{...facilityDefaultScope(facility),bbox:scope.bbox}:{...DEFAULT_TOURISM_SCOPE,area:'all',country:'',bbox:scope.bbox});if(themeRegion)setThemeArea('home');}}>{placeActionCopy[language].clear}</button>}
      {(error||regionError)&&<div className="inline-error" role="alert">{error||regionError}<button className="text-button" onClick={()=>setRetry(n=>n+1)}>{text.retry}</button></div>}
      {!loading&&result?.total===0&&<><p className="tourism-empty">{scope.evidenceOnly?conditionText.empty:scope.bookable?booking.empty:text.empty}</p>
        {themeRegion&&themeArea!=='all'&&<button type="button" className="secondary full" onClick={()=>selectThemeArea('all')}>{language==='ko'?'전체 지역에서 찾기':labels.all}</button>}
      </>}
      <div className="camera-list tourism-results" aria-busy={loading}>{result?.items.map(p=>{
        const confirmed=result.searchEvidence?.[p.id]??[];
        const unknown=intent?.preferences.filter(condition=>!confirmed.includes(condition))??[];
        const showConditions=(conditions:string[])=>conditions.map(condition=>searchConditionLabel(condition,language)).join(' · ');
        return <button key={p.id} onClick={event=>{lastPicked.current=event.currentTarget;onSelect(p,{scope,result})}}>
        <PlaceCardThumbnail place={p} enabled={!covered}/><span className="tourism-result-copy"><strong>{p.name}</strong>
        {scope.explore&&<span className="place-origin-tag" data-origin={placeOrigin(p)}>{text[placeOrigin(p)]}{placeStars(p)>0?` · ★ ${placeStars(p)}`:''}</span>}
        {p.business?.requestMode==='book'&&<span className="place-booking-tag">{booking.badge}</span>}
        {!!confirmed.length&&<small className="map-search-evidence">{conditionText.matched} · {showConditions(confirmed)}</small>}
        {!!unknown.length&&<small className="map-search-evidence-unknown">{conditionText.unknown} · {showConditions(unknown)}</small>}
        <small>{[p.visitorFacility?facilityLabel(p.visitorFacility,language):p.communityObject||p.registeredMarker?p.category:placeCategory(p),p.address||[p.country,p.cityName].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')}</small></span></button>;
      })}</div>
      {result?.hasMore&&<button className="secondary full" disabled={moreBusy} onClick={()=>void more()}>{moreBusy?text.searching:`${text.more} · ${result.items.length.toLocaleString(language)} / ${result.total.toLocaleString(language)}`}</button>}
      {facility==='diplomatic'&&<DiplomaticHelp language={language}/>}
      {!themeRegion&&!freeSearch&&<p className="tourism-hint tourism-sources">{facility?'시설별 출처와 기준일은 상세 화면에서 확인해요.':<>공공데이터포털 · Wikidata · 기존 여행 자료<br/>{regions?`${regions.importedAt.slice(0,10)} 자료 수집 · `:''}장소별 출처와 기준일은 상세 화면에서 확인해요.</>}</p>}
    </div>
    {hasCriteria&&<footer className="tourism-footer">{!exploring&&<><label className="layer-toggle"><input type="checkbox" checked={visible} onChange={e=>setVisible(e.target.checked)}/>{facility?'지도에 시설 표시':'지도에 명소 표시'}</label>{!facility&&!scope.explore&&<small>지도를 확대하면 그 지역의 명소가 더 나타나요.</small>}</>}{selection&&!freeSearch&&<button className="text-button" onClick={onClear}>{facility?'조건 해제 · 지도 따라 시설 보기':'조건 해제 · 지도 따라 명소 보기'}</button>}<button className="primary full" disabled={!result||loading||locating||!!error||!result.total||query!==scope.query} onClick={()=>{if(result)onApply({scope,result});}}>{result?.total?text.map(result.total.toLocaleString(language)):labels.input}</button></footer>}
  </section></div>;
}
