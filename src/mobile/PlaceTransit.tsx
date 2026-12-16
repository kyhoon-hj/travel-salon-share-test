import {useEffect,useId,useRef,useState} from 'react';
import {LocateFixed,MapPin,Route,Search} from 'lucide-react';
import {searchCatalogPlaces} from './catalogPlaceSearch';
import NearbyTransit from './NearbyTransit';
import type {TravelLanguage} from './travelPreferences';
import {validCoord,type Coord} from './types';

export type TransitPoint=Coord&{name:string;address?:string};
const previousStopCopy={ko:'직전 장소에서 출발',en:'Start at the previous stop',ja:'ひとつ前の場所から出発',
  'zh-Hans':'从上一站出发','zh-Hant':'從上一站出發'} satisfies Record<TravelLanguage,string>;
const messages={
  ko:{origin:'출발지',destination:'도착지',choose:'출발지를 선택해 주세요',here:'내 위치',search:'장소 검색',query:'출발지 이름 또는 주소',find:'검색',close:'검색 닫기',clear:'출발지 지우기',
    locating:'내 위치를 확인하고 있어요.',locationError:'내 위치를 확인할 수 없어요. 출발지를 검색해 주세요.',loading:'장소를 찾고 있어요.',error:'장소 검색에 실패했어요. 다시 시도해 주세요.',empty:'일치하는 장소가 없어요.',
    from:'출발지 주변 정류장·역',to:'도착지 주변 정류장·역',note:'정류장까지의 거리는 직선 기준이에요. 이동 경로와 환승 안내는 아직 제공되지 않아요.'},
  en:{origin:'From',destination:'To',choose:'Choose a starting point',here:'My location',search:'Find a place',query:'Starting place or address',find:'Search',close:'Close search',clear:'Clear starting point',
    locating:'Finding your location…',locationError:'Location is unavailable. Search for a starting point instead.',loading:'Finding places…',error:'Search failed. Try again.',empty:'No matching places.',
    from:'Stops and stations near departure',to:'Stops and stations near arrival',note:'Distances are straight-line estimates. Routes and transfers are currently unavailable.'},
  ja:{origin:'出発地',destination:'目的地',choose:'出発地を選択してください',here:'現在地',search:'場所を検索',query:'出発地の名前または住所',find:'検索',close:'検索を閉じる',clear:'出発地をクリア',
    locating:'現在地を確認しています…',locationError:'現在地を確認できません。出発地を検索してください。',loading:'場所を検索しています…',error:'検索できませんでした。もう一度お試しください。',empty:'該当する場所がありません。',
    from:'出発地周辺の停留所・駅',to:'目的地周辺の停留所・駅',note:'距離は直線距離です。経路や乗り換え案内は現在利用できません。'},
  'zh-Hans':{origin:'出发地',destination:'目的地',choose:'请选择出发地',here:'当前位置',search:'搜索地点',query:'出发地名称或地址',find:'搜索',close:'关闭搜索',clear:'清除出发地',
    locating:'正在定位…',locationError:'无法获取当前位置，请搜索出发地。',loading:'正在查找地点…',error:'搜索失败，请重试。',empty:'没有匹配的地点。',
    from:'出发地附近的站点',to:'目的地附近的站点',note:'距离为直线距离。暂不提供路线和换乘信息。'},
  'zh-Hant':{origin:'出發地',destination:'目的地',choose:'請選擇出發地',here:'目前位置',search:'搜尋地點',query:'出發地名稱或地址',find:'搜尋',close:'關閉搜尋',clear:'清除出發地',
    locating:'正在定位…',locationError:'無法取得目前位置，請搜尋出發地。',loading:'正在尋找地點…',error:'搜尋失敗，請重試。',empty:'找不到符合的地點。',
    from:'出發地附近的站點',to:'目的地附近的站點',note:'距離為直線距離。暫不提供路線和轉乘資訊。'},
} satisfies Record<TravelLanguage,Record<string,string>>;

export default function PlaceTransit({destination,suggestedOrigin,language}:{destination:TransitPoint;suggestedOrigin?:TransitPoint;language:TravelLanguage}) {
  const labels=messages[language];
  const searchId=useId();
  const [origin,setOrigin]=useState<TransitPoint|null>(null);
  const [searchOpen,setSearchOpen]=useState(false);
  const [query,setQuery]=useState('');
  const [state,setState]=useState<{status:'idle'|'loading'|'ready'|'error';places:TransitPoint[]}>({status:'idle',places:[]});
  const [location,setLocation]=useState<'idle'|'loading'|'error'>('idle');
  const search=useRef<AbortController|null>(null);
  const geolocationVersion=useRef(0);
  const searchToggle=useRef<HTMLButtonElement>(null);
  useEffect(()=>()=>{search.current?.abort();geolocationVersion.current+=1;},[]);

  function closeSearch() {
    search.current?.abort();
    setSearchOpen(false);
    setQuery('');
    setState({status:'idle',places:[]});
  }
  function selectOrigin(point:TransitPoint|null) {
    geolocationVersion.current+=1;
    setLocation('idle');
    setOrigin(point);
    closeSearch();
  }
  function locate() {
    const version=++geolocationVersion.current;
    if(!navigator.geolocation){setLocation('error');return;}
    setLocation('loading');
    const fail=()=>{if(geolocationVersion.current===version)setLocation('error');};
    navigator.geolocation.getCurrentPosition(({coords:{latitude:lat,longitude:lng}})=>{
      if(version!==geolocationVersion.current)return;
      if(validCoord(lat,lng))selectOrigin({lat,lng,name:labels.here});
      else fail();
    },fail,{timeout:10000,maximumAge:300000});
  }
  async function findPlaces() {
    const term=query.trim();
    if(!term)return;
    search.current?.abort();
    const request=new AbortController();
    search.current=request;
    setState({status:'loading',places:[]});
    try {
      const items=await searchCatalogPlaces(term,AbortSignal.any([request.signal,AbortSignal.timeout(10000)]));
      if(!request.signal.aborted)setState({status:'ready',places:items.map(p=>({name:p.name,address:p.address||p.cityName,lat:p.lat,lng:p.lng}))});
    } catch {
      if(!request.signal.aborted)setState({status:'error',places:[]});
    }
  }
  return <div className="place-transit">
    <dl className="transit-endpoints">
      <div><dt>{labels.origin}</dt><dd aria-live="polite">{origin?.name??labels.choose}</dd></div>
      <div><dt>{labels.destination}</dt><dd>{destination.name}</dd></div>
    </dl>
    {suggestedOrigin&&<button type="button" className="secondary transit-suggested-origin" aria-pressed={origin===suggestedOrigin}
      onClick={()=>selectOrigin(suggestedOrigin)}>
      <Route size={18} aria-hidden="true"/><span>{previousStopCopy[language]} <strong>{suggestedOrigin.name}</strong></span>
    </button>}
    <div className="transit-origin-actions">
      <button type="button" className="secondary" disabled={location==='loading'} onClick={locate}><LocateFixed size={17}/>{labels.here}</button>
      <button ref={searchToggle} type="button" className="secondary" aria-expanded={searchOpen} onClick={()=>{
        if(searchOpen){closeSearch();return;}
        geolocationVersion.current+=1;
        setLocation('idle');
        setSearchOpen(true);
      }}><Search size={17}/>{searchOpen?labels.close:labels.search}</button>
      {origin&&<button type="button" className="text-button" onClick={()=>{selectOrigin(null);searchToggle.current?.focus();}}>{labels.clear}</button>}
    </div>
    {location!=='idle'&&<p className="muted" role="status">{location==='loading'?labels.locating:labels.locationError}</p>}
    {searchOpen&&<div className="transit-origin-search">
      <form onSubmit={event=>{event.preventDefault();void findPlaces();}}>
        <label htmlFor={searchId}>{labels.query}</label>
        <input id={searchId} type="search" autoFocus maxLength={80} value={query} onChange={event=>{search.current?.abort();setQuery(event.target.value);setState({status:'idle',places:[]});}}/>
        <button type="submit" className="secondary" disabled={!query.trim()||state.status==='loading'}>{labels.find}</button>
      </form>
      {state.status==='loading'&&<p role="status">{labels.loading}</p>}
      {state.status==='error'&&<p role="status">{labels.error}</p>}
      {state.status==='ready'&&!state.places.length&&<p role="status">{labels.empty}</p>}
      {!!state.places.length&&<ul>{state.places.map((p,index)=><li key={index}><button type="button" onClick={()=>{selectOrigin(p);searchToggle.current?.focus();}}>
        <MapPin size={16}/><span><strong>{p.name}</strong>{p.address&&<small>{p.address}</small>}</span>
      </button></li>)}</ul>}
    </div>}
    <p className="muted transit-scope-note">{labels.note}</p>
    {origin&&<NearbyTransit key={`${origin.lat},${origin.lng}`} point={origin} language={language} heading={labels.from}/>}
    <NearbyTransit point={destination} language={language} heading={labels.to}/>
  </div>;
}
