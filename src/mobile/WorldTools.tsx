import { useEffect, useRef, useState } from 'react';
import type { Map as TravelMap, MapMouseEvent, GeoJSONSource } from 'maplibre-gl';
import { CloudSun, Ship, BusFront, TriangleAlert, SunMoon, Route, X, ChevronLeft, ChevronDown, ChevronUp, LocateFixed, RefreshCw, Plus } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { createWorldLayers, pointLayer, windCanvas } from './worldLayers';
import { wrapLongitude, type Bounds, type CourseDirections, type Position, type RouteMode, type RouteOptions, type RoutePoint, type RouteResult, type WeatherGrid, type WorldConfig, type WorldItem, type WorldKind, type WorldResult } from './worldData';
import {RoutePlaceSearch} from './RoutePlaceSearch';
import {KoreaCloudView} from './KoreaCloudView';
import type {StoryPlace} from './travelPlaces';
import './worldTools.css';

const routePoint=(place:StoryPlace):RoutePoint=>({position:[place.lng,place.lat],label:place.name});
const pointLabel=(i:number,length:number)=>i===0?'출발지':i===length-1?'도착지':`경유지 ${i}`;

const menus=[{id:'weather',name:'날씨',sub:'구름 · 바람 · 강수',Icon:CloudSun},{id:'marine',name:'바다 여행',sub:'선박 · 해상 항로',Icon:Ship},{id:'transit',name:'대중교통',sub:'버스 · 지하철 · 열차',Icon:BusFront},{id:'hazards',name:'지구 소식',sub:'지진 · 산불 · 기상재해',Icon:TriangleAlert},{id:'daylight',name:'밤과 낮',sub:'지구의 시간 여행',Icon:SunMoon},{id:'directions',name:'길찾기',sub:'자동차 · 도보 · 자전거',Icon:Route}] as const;
const time=(value:string|number)=>new Date(value).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
async function request<T>(path:string,signal:AbortSignal,body?:unknown):Promise<T>{const r=await apiFetch('/api/v2/world/'+path,{signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const j=await r.json();if(!r.ok)throw Error(j.error||'다시 조회해 주세요.');return j;}
function viewBounds(map:TravelMap):Bounds{const b=map.getBounds();if(b.getEast()-b.getWest()>350||map.getZoom()<2)return[-180,-85,180,85];const west=wrapLongitude(b.getWest()),east=wrapLongitude(b.getEast());if(east<west)return[-180,Math.max(-85,b.getSouth()),180,Math.min(85,b.getNorth())];return[west,Math.max(-85,b.getSouth()),east,Math.min(85,b.getNorth())];}

export default function WorldTools({map,onClose,initialTool=null,destination,courseDirections,config,selectedCenter}:{map:TravelMap;onClose:()=>void;initialTool?:WorldKind|null;destination?:StoryPlace;courseDirections?:CourseDirections;config:WorldConfig|null;selectedCenter:Position}){
  const [tool,setTool]=useState<WorldKind|null>(initialTool),[collapsed,setCollapsed]=useState(false);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[data,setData]=useState<WorldResult|null>(null),[selected,setSelected]=useState<WorldItem|null>(null);
  const [weather,setWeather]=useState<WeatherGrid|null>(null),[hour,setHour]=useState(0),[weatherLayer,setWeatherLayer]=useState<'rain'|'cloud'>('rain'),[wind,setWind]=useState(true);
  const [weatherMode,setWeatherMode]=useState<'forecast'|'observed'>('forecast'),[cloudTimes,setCloudTimes]=useState<string[]>([]),[cloudIndex,setCloudIndex]=useState(0);
  const [cloudArea,setCloudArea]=useState<'world'|'korea'>('world');
  const [corridors,setCorridors]=useState(true),[region,setRegion]=useState('korea-bus-stops'),[busQuery,setBusQuery]=useState(''),[busRoute,setBusRoute]=useState(''),[busRoutes,setBusRoutes]=useState<{id:string;name:string;description:string}[]>([]);
  const [tagoCity,setTagoCity]=useState(''),[tagoCities,setTagoCities]=useState<{code:string;name:string}[]>([]);
  const [cityError,setCityError]=useState(''),[cityRetry,setCityRetry]=useState(0);
  const isTago=region==='tago-bus';
  const isBusStops=region==='korea-bus-stops';
  useEffect(()=>{
    if(tool!=='transit'||!isTago||!config?.tagoBus)return;
    const controller=new AbortController();
    setCityError('');
    void request<{cities:typeof tagoCities}>('transit/tago/cities',controller.signal).then(({cities})=>{
      if(!controller.signal.aborted)setTagoCities(cities);
    }).catch(()=>{
      if(!controller.signal.aborted)setCityError('도시 목록을 불러오지 못했어요.');
    });
    return ()=>controller.abort();
  },[tool,isTago,config?.tagoBus,cityRetry]);
  const [subwayLine,setSubwayLine]=useState('2호선'),[subwayLive,setSubwayLive]=useState(false);
  const [subwayLines,setSubwayLines]=useState<{name:string;live:boolean}[]>([{name:'2호선',live:false}]);
  const canViewTrains=!!config?.seoulSubway&&!!subwayLines.find(line=>line.name===subwayLine)?.live;
  useEffect(()=>{
    if(tool!=='transit'||region!=='seoul-subway')return;
    const controller=new AbortController();
    void request<{lines:typeof subwayLines}>('transit/subway-lines',controller.signal).then(({lines})=>{
      if(!controller.signal.aborted)setSubwayLines(lines);
    }).catch(()=>{});
    return ()=>controller.abort();
  },[tool,region]);
  const [hazard,setHazard]=useState('earthquake'),[night,setNight]=useState(true),[nightOffset,setNightOffset]=useState(0),[now,setNow]=useState(Date.now());
  const [points,setPoints]=useState<(RoutePoint|null)[]>(()=>[courseDirections?.origin??null,destination?routePoint(destination):null]);
  const [searching,setSearching]=useState<number|null>(null);
  const [picking,setPicking]=useState<number|null>(null),[mode,setMode]=useState<RouteMode>('auto'),[avoid,setAvoid]=useState<RouteOptions>({tolls:false,highways:false,ferries:false}),[route,setRoute]=useState<RouteResult|null>(null);
  const panel=useRef<HTMLElement>(null);
  const backToCourse=useRef<HTMLButtonElement>(null);
  useEffect(()=>{backToCourse.current?.focus({preventScroll:true});},[]);
  const routeSummary=useRef<HTMLDivElement>(null);
  const layer=useRef<ReturnType<typeof createWorldLayers>|null>(null),abort=useRef<AbortController|null>(null),rows=useRef<WorldItem[]>([]),query=useRef<{path:string;kind:WorldKind}|null>(null),generation=useRef(0);
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(()=>{
    layer.current=createWorldLayers(map);
    const click=async(e:MapMouseEvent)=>{
      if(!map.getLayer(pointLayer))return;
      const hit=map.queryRenderedFeatures(e.point,{layers:[pointLayer,'travel-world-clusters']})[0];if(!hit)return;
      if(hit.properties.cluster_id!==undefined){const z=await(map.getSource('travel-world-points') as GeoJSONSource).getClusterExpansionZoom(hit.properties.cluster_id);if(map.getCanvas().isConnected&&hit.geometry.type==='Point')map.easeTo({center:hit.geometry.coordinates as Position,zoom:z,duration:reduced()?0:350});return;}
      setSelected(rows.current.find(p=>p.id===hit.properties.id)||null);setCollapsed(false);
    };
    map.on('click',click);
    const error=(e:any)=>{if(e.sourceId==='travel-world-clouds')setMessage('위성 영상을 불러오지 못한 구역이 있어요. 잠시 뒤 다시 조회해 주세요.');};map.on('error',error);
    const visibility=()=>{if(document.hidden){abort.current?.abort();abort.current=null;setBusy(false);}};document.addEventListener('visibilitychange',visibility);
    return()=>{abort.current?.abort();map.off('click',click);map.off('error',error);document.removeEventListener('visibilitychange',visibility);layer.current?.destroy();layer.current=null;};
  },[map]);

  useEffect(()=>{layer.current?.items(data?.items||[]);rows.current=data?.items||[];},[data]);
  useEffect(()=>{layer.current?.corridors(tool==='marine'&&corridors);},[tool,corridors]);
  useEffect(()=>{layer.current?.weather(tool==='weather'&&weatherMode==='forecast'?weather:null,hour,weatherLayer);},[tool,weather,weatherMode,hour,weatherLayer]);
  useEffect(()=>{layer.current?.clouds(tool==='weather'&&weatherMode==='observed'&&cloudArea==='world'?cloudTimes[cloudIndex]||null:null);},[tool,weatherMode,cloudArea,cloudTimes,cloudIndex]);
  useEffect(()=>{if(tool==='weather'&&weatherMode==='forecast'&&weather&&wind)return windCanvas(map,weather,hour);},[map,tool,weather,weatherMode,wind,hour]);
  useEffect(()=>{layer.current?.night(tool==='daylight'&&night?now+nightOffset*3600000:null);},[tool,night,nightOffset,now]);
  useEffect(()=>{if(tool!=='daylight')return;const id=setInterval(()=>{if(!document.hidden)setNow(Date.now());},60000);return()=>clearInterval(id);},[tool]);
  useEffect(()=>{layer.current?.route(tool==='directions'?route?.coordinates||[]:[]);layer.current?.stops(tool==='directions'?points.map(p=>p?.position??null):[]);},[tool,route,points]);
  useEffect(()=>{
    if(route)routeSummary.current?.parentElement?.scrollTo({top:0});
  },[route]);
  useEffect(()=>{setRoute(null);if(tool==='directions'){generation.current++;abort.current?.abort();abort.current=null;setBusy(false);setMessage('');}},[points,mode,avoid]);
  useEffect(()=>{
    if((tool!=='marine'&&tool!=='transit')||(tool==='transit'&&(isBusStops||region==='seoul-subway'&&!subwayLive)))return;
    const id=setInterval(()=>{if(!document.hidden&&query.current?.kind===tool&&!abort.current)void loadPath(query.current.path,tool,true);},tool==='marine'||isTago?60000:region==='seoul-subway'?90000:30000);
    const visibility=()=>{if(document.hidden){abort.current?.abort();abort.current=null;setBusy(false);}};
    document.addEventListener('visibilitychange',visibility);return()=>{clearInterval(id);document.removeEventListener('visibilitychange',visibility);};
  },[tool,region,subwayLive,isTago,isBusStops]);

  function resetRequest(){generation.current++;abort.current?.abort();abort.current=null;query.current=null;setBusy(false);setMessage('');setData(null);setSelected(null);}
  function choose(next:WorldKind|null){resetRequest();setTool(next);setSearching(null);setPicking(null);setCollapsed(false);}
  async function loadPath(path:string,kind:WorldKind,poll=false){
    abort.current?.abort();const c=new AbortController();abort.current=c;const token=++generation.current;setBusy(true);if(!poll)setMessage('여행 정보를 가져오고 있어요…');
    try{const value=await request<WorldResult>(path,c.signal);if(c.signal.aborted||token!==generation.current)return;setData(value);setSelected(previous=>poll&&previous?value.items.find(item=>item.id===previous.id)??null:null);
      if(!poll&&kind==='transit'&&isTago&&value.items.length)showBuses(value.items);
      setMessage(value.items.length?`${value.items.length}곳 표시${value.truncated?' · 가까이 확대하면 더 볼 수 있어요.':''}`:value.message||'이 조회 범위에는 현재 제공된 정보가 없어요.');query.current={path,kind};}
    catch(e){if(!c.signal.aborted&&token===generation.current){setData(null);setMessage(e instanceof Error?e.message:'조회하지 못했어요.');}}
    finally{if(token===generation.current){abort.current=null;setBusy(false);}}
  }
  async function loadWeather(){
    abort.current?.abort();const c=new AbortController();abort.current=c;const token=++generation.current;setBusy(true);setMessage('날씨를 가져오고 있어요…');
    try{
      if(weatherMode==='observed'){const value=await request<{times:string[]}>('clouds',c.signal);if(c.signal.aborted||token!==generation.current)return;setCloudTimes(value.times);setCloudIndex(value.times.length-1);setMessage('적외선 위성 관측 · 약 1시간 간격. 관측 시각을 확인해 주세요.');}
      else{
        let bounds=viewBounds(map);
        if(bounds[2]-bounds[0]>12||bounds[3]-bounds[1]>12){
          if(map.getZoom()>2.5)throw Error('날씨는 도시나 지역이 보이도록 지도를 확대해 주세요.');
          const [lng,lat]=selectedCenter;
          fly(selectedCenter,9);
          bounds=[lng-.25,lat-.25,lng+.25,lat+.25];
        }
        const value=await request<WeatherGrid>('weather?bbox='+bounds.join(','),c.signal);
        if(c.signal.aborted||token!==generation.current)return;
        setWeather(value);
        const index=value.times.findIndex(t=>Date.parse(t)>=Date.now()-3600000);
        setHour(Math.max(0,index));setMessage(value.notice||'');
      }
    }catch(e){if(!c.signal.aborted&&token===generation.current){if(weatherMode==='observed')setCloudTimes([]);else setWeather(null);setMessage(e instanceof Error?e.message:'날씨를 불러오지 못했어요.');}}
    finally{if(token===generation.current){abort.current=null;setBusy(false);}}
  }
  function loadArea(){
    const bounds=viewBounds(map);
    const bbox=bounds.join(',');
    if(tool==='marine'){
      const baltic=bounds[0]<32&&bounds[2]>16&&bounds[1]<70&&bounds[3]>53&&bounds[2]-bounds[0]<=40&&bounds[3]-bounds[1]<=30;
      if(!config?.globalAis&&!baltic){
        fly([24.3,59.8],6);
        void loadPath('marine?bbox=16,53,32,70','marine');
      }else void loadPath('marine?bbox='+bbox,'marine');
    }
    if(tool==='hazards')void loadPath('hazards?kind='+hazard+'&bbox='+bbox,'hazards');
    if(tool==='transit'){
      if(isBusStops){
        const current=map.getCenter(), lngAtCenter=wrapLongitude(current.lng);
        const isDomestic=lngAtCenter>=124.5&&lngAtCenter<=132&&current.lat>=32.8&&current.lat<=38.7;
        if(!isDomestic&&map.getZoom()>=10){setMessage('국내 여행 지역으로 지도를 옮겨 주세요.');return;}
        const [lng,lat]=isDomestic?[lngAtCenter,current.lat]:selectedCenter;
        const nearBounds=[lng-.014,lat-.014,lng+.014,lat+.014];
        if(map.getZoom()<13)fly([lng,lat],13.5);
        void loadPath('transit?region=korea-bus-stops&bbox='+nearBounds.join(','),'transit');
        return;
      }
      const params=new URLSearchParams({region,route:region==='seoul-subway'?subwayLine:busRoute,
        live:subwayLive&&canViewTrains?'1':'0',bbox:isTago?'-180,-85,180,85':bbox});
      if(isTago)params.set('city',tagoCity);
      void loadPath('transit?'+params,'transit');
    }
  }
  function fly(center:Position,zoom:number){map.easeTo({center,zoom,pitch:0,bearing:0,duration:reduced()?0:600});}
  function showBuses(buses:WorldItem[]){
    const lats=buses.map(bus=>bus.lat),lngs=buses.map(bus=>bus.lng);
    map.fitBounds([[Math.min(...lngs),Math.min(...lats)],[Math.max(...lngs),Math.max(...lats)]],
      {padding:65,maxZoom:14,pitch:0,duration:reduced()?0:500});
  }
  function resetBusSearch(){setBusQuery('');setBusRoutes([]);setBusRoute('');}
  function changeRegion(value:string){
    resetRequest();
    if(value!==region)resetBusSearch();
    setRegion(value);
    if(value==='boston')fly([-71.08,42.35],10);
    if(value==='finland')fly([25,62],5.3);
    if(value==='seoul'||value==='seoul-subway')fly([126.98,37.56],11);
  }
  async function searchBus(){
    resetRequest();
    setBusRoutes([]);setBusRoute('');
    const controller=new AbortController();abort.current=controller;setBusy(true);
    const token=generation.current;
    try{
      const params=new URLSearchParams({q:busQuery.trim()});
      if(isTago)params.set('city',tagoCity);
      const result=await request<{routes:typeof busRoutes;truncated?:boolean}>(
        (isTago?'transit/tago/routes?':'transit/routes?')+params,controller.signal);
      if(controller.signal.aborted||token!==generation.current)return;
      setBusRoutes(result.routes);
      setMessage(result.truncated?'최대 30개 노선이에요. 번호를 더 자세히 입력해 보세요.':
        result.routes.length?'노선을 선택해 주세요.':'검색된 노선이 없어요.');
    }catch(error){
      if(!controller.signal.aborted&&token===generation.current)setMessage(error instanceof Error?error.message:'다시 검색해 주세요.');
    }finally{
      if(token===generation.current){abort.current=null;setBusy(false);}
    }
  }
  async function findRoute(){
    if(points.some(p=>!p)){setMessage('출발지와 도착지, 추가한 경유지를 골라 주세요.');return;}
    abort.current?.abort();const c=new AbortController();abort.current=c;const token=++generation.current;setBusy(true);setMessage('길을 찾고 있어요…');setRoute(null);
    try{const value=await request<RouteResult>('directions',c.signal,{points:points.map(p=>p?.position),mode,avoid});if(c.signal.aborted||token!==generation.current)return;setRoute(value);setMessage('');showRoute(value);}
    catch(e){if(!c.signal.aborted&&token===generation.current)setMessage(e instanceof Error?e.message:'경로를 찾지 못했어요.');}finally{if(token===generation.current){abort.current=null;setBusy(false);}}
  }
  function showRoute(value:RouteResult,wide=false){
    const [firstLng,firstLat]=value.coordinates[0];
    const b:Bounds=[firstLng,firstLat,firstLng,firstLat];
    const stops=points.flatMap(point=>point?[point.position]:[]);
    for(const positions of [value.coordinates,stops]){
      for(const [lng,lat] of positions){
        b[0]=Math.min(b[0],lng);b[1]=Math.min(b[1],lat);
        b[2]=Math.max(b[2],lng);b[3]=Math.max(b[3],lat);
      }
    }
    if(wide)setCollapsed(true);
    const viewport=map.getContainer().getBoundingClientRect();
    const sheet=panel.current?.getBoundingClientRect();
    const sidePanel=!wide&&sheet&&sheet.width<viewport.width*.6;
    const padding={
      top:60,right:35,
      left:sidePanel?Math.max(35,sheet.right-viewport.left+12):35,
      bottom:sidePanel?40:wide?110:Math.min(Math.max(110,viewport.bottom-(sheet?.top??viewport.bottom)+12),Math.max(110,viewport.height-115)),
    };
    map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding,pitch:0,maxZoom:16,duration:reduced()?0:550});
  }
  function choosePoint(index:number){setSearching(null);setPicking(index);setSelected(null);setCollapsed(true);const p=points[index];if(p)fly(p.position,Math.max(13,map.getZoom()));}
  function savePoint(){if(picking===null)return;const c=map.getCenter();if(Math.abs(c.lat)>85){setMessage('극지방을 벗어난 지점을 선택해 주세요.');return;}setPoints(old=>old.map((p,i)=>i===picking?{position:[wrapLongitude(c.lng),c.lat],label:'지도에서 선택한 위치'}:p));setPicking(null);setCollapsed(false);setMessage('');}
  function locate(){if(!navigator.geolocation){setMessage('이 기기에서는 현재 위치를 사용할 수 없어요.');return;}setMessage('현재 위치를 찾고 있어요…');navigator.geolocation.getCurrentPosition(p=>{const position:Position=[p.coords.longitude,p.coords.latitude];setPoints(old=>[{position,label:'내 위치'},...old.slice(1)]);setSearching(null);fly(position,15);},()=>setMessage('위치 권한을 확인하거나 지도를 움직여 선택해 주세요.'),{timeout:10000,maximumAge:60000});}
  useEffect(()=>{
    const back=(event:Event)=>{
      if(event.defaultPrevented || map.getContainer().parentElement?.querySelector('.map-view-options'))return;
      event.preventDefault();
      if(picking!==null){setPicking(null);setCollapsed(false);}
      else if(searching!==null)setSearching(null);
      else onClose();
    };
    window.addEventListener('oneworld-map-menu-back',back);
    return()=>window.removeEventListener('oneworld-map-menu-back',back);
  },[picking,searching,onClose,map]);
  const sample=weather?.cells[4], title=menus.find(m=>m.id===tool)?.name||'여행 도구';
  const temperature=sample?.temperature[hour], windSpeed=sample?.wind[hour], rainfall=sample?.rain[hour], rainChance=sample?.rainChance?.[hour];

  return <>
    {picking!==null&&<div className="world-crosshair" aria-hidden="true"><span>＋</span></div>}
    <section ref={panel} className={`world-panel${collapsed?' is-collapsed':''}`} aria-label="여행 도구">
      <header>{tool&&picking===null&&(courseDirections?<button ref={backToCourse} type="button" className="world-course-back" onClick={onClose}><ChevronLeft size={20}/>{courseDirections.backLabel}</button>
        :<button className="icon-button" aria-label={destination?'명소로 돌아가기':'여행 도구 목록'} onClick={destination?onClose:()=>choose(null)}><ChevronLeft/></button>)}<strong>{picking!==null?'지도를 움직여 위치를 골라요':title}</strong><button className="icon-button" aria-label={collapsed?'메뉴 펼치기':'지도 넓게 보기'} onClick={()=>{setPicking(null);setCollapsed(v=>!v)}}>{collapsed?<ChevronUp/>:<ChevronDown/>}</button>{(!destination||picking!==null)&&<button className="icon-button" aria-label="여행 도구 닫기" onClick={onClose}><X/></button>}</header>
      {picking!==null?<div className="world-pick-actions"><button className="secondary" onClick={()=>{setPicking(null);setCollapsed(false)}}>취소</button><button className="primary" onClick={savePoint}>지도 중심을 {picking===0?'출발지':picking===points.length-1?'도착지':'경유지'}로</button></div>:!collapsed&&<div className="world-body">
        {!tool&&<><p className="world-intro">여행할 곳을 움직여 보고, 궁금한 정보만 켜 보세요.</p><div className="world-menu-grid">{menus.filter(m=>m.id!=='directions'||config?.routingConfigured).map(m=><button key={m.id} onClick={()=>choose(m.id)}><m.Icon size={25}/><strong>{m.name}</strong><span>{m.sub}</span></button>)}</div></>}
        {tool==='weather'&&<>
          <div className="world-tabs">{([['observed','위성 구름'],['forecast','바람·강수 예보']] as const).map(([id,label])=><button key={id} aria-pressed={weatherMode===id} onClick={()=>{resetRequest();setWeatherMode(id)}}>{label}</button>)}</div>
          {weatherMode==='observed'&&<>
            {config?.kmaSatellite&&<div className="world-tabs" aria-label="위성 관측 지역">
              <button aria-pressed={cloudArea==='world'} onClick={()=>{resetRequest();setCloudArea('world')}}>전 세계</button>
              <button aria-pressed={cloudArea==='korea'} onClick={()=>{resetRequest();setCloudArea('korea')}}>한반도</button>
            </div>}
            {config?.kmaSatellite&&cloudArea==='korea'?<KoreaCloudView/>:<>
              <button className="primary full" disabled={busy} onClick={()=>void loadWeather()}><RefreshCw size={18}/>최신 위성 구름 보기</button>
              <button className="secondary full" onClick={()=>fly([wrapLongitude(map.getCenter().lng),map.getCenter().lat],3)}>구름 넓게 보기</button>
              {cloudTimes.length>0&&<label className="world-slider">{time(cloudTimes[cloudIndex])} 관측<input aria-label="위성 구름 관측 시간" type="range" min={0} max={cloudTimes.length-1} value={cloudIndex} onChange={e=>setCloudIndex(+e.target.value)}/><small>약 1시간 간격 · 위도 ±72.7° 이내</small></label>}
              <a className="world-credit" href="https://nowcoast.noaa.gov/" target="_blank" rel="noreferrer">NOAA 위성 자료</a>
            </>}
          </>}
          {weatherMode==='forecast'&&<>
            <button className="primary full" disabled={busy} onClick={()=>void loadWeather()}><RefreshCw size={18}/>이 지역 예보 보기</button>
            {weather&&<>
              <label className="world-slider">{time(weather.times[hour])} 예보<input aria-label="날씨 예보 시간" type="range" min={0} max={weather.times.length-1} value={hour} onChange={e=>setHour(+e.target.value)}/></label>
              <div className="world-weather-stats">
                <span>{temperature==null?'—':temperature+'°'}<small>기온</small></span>
                <span>{windSpeed==null?'—':windSpeed+'m/s'}<small>바람</small></span>
                <span>{sample?.rainText?.[hour]??(rainfall==null?'—':rainfall+'mm')}<small>시간당 강수{rainChance!=null&&' · 확률 '+rainChance+'%'}</small></span>
              </div>
              <div className="world-tabs">
                <button aria-pressed={weatherLayer==='rain'} onClick={()=>setWeatherLayer('rain')}>강수량</button>
                <button aria-pressed={weatherLayer==='cloud'} onClick={()=>setWeatherLayer('cloud')}>{weather.cloudUnit==='sky'?'하늘 상태':'구름량'}</button>
              </div>
              <label className="world-check"><input type="checkbox" checked={wind} onChange={e=>setWind(e.target.checked)}/>바람 입자 표시</label>
              <small>{weatherLayer==='rain'?'파랑이 진할수록 강수량이 많아요.':weather.cloudUnit==='sky'?'투명은 맑음, 옅은 흰색은 구름 많음, 진한 흰색은 흐림이에요.':'흰색이 진할수록 구름량이 많아요.'} 수치는 지도 중심 기준이에요.</small>
              <p className="world-credit"><a href={weather.sourceUrl} target="_blank" rel="noreferrer">{weather.source}</a>{weather.license&&weather.licenseUrl&&<> · <a href={weather.licenseUrl} target="_blank" rel="noreferrer">{weather.license}</a></>} · 격자 시각화<br/>{weather.issuedAt?time(weather.issuedAt)+' 발표':time(weather.at)+' 조회'}</p>
            </>}
          </>}
        </>}
        {tool==='marine'&&<>
          {config?.globalAis&&<button className="secondary full" onClick={()=>fly([24.3,59.8],6)}>핀란드·발트해로 이동</button>}
          <label className="world-check"><input type="checkbox" checked={corridors} onChange={e=>setCorridors(e.target.checked)}/>주요 해상 항로 표시</label>
          <small>점선은 여행 지도에 표시하는 참고용 항로예요.</small>
          <button className="primary full" disabled={busy} onClick={loadArea}><Ship size={18}/>{config?.globalAis?'이 해역 선박 보기':'핀란드·발트해 선박 보기'}</button>
          <small>화면을 보는 동안 60초마다 갱신</small>
        </>}
        {tool==='transit'&&<>
          <label>대중교통<select aria-label="대중교통 조회 지역" value={region} onChange={e=>changeRegion(e.target.value)}>
            <option value="korea-bus-stops">대한민국 · 버스 정류장</option>
            <option value="seoul-subway">대한민국 · 수도권 지하철</option>
            {config?.tagoBus&&<option value="tago-bus">대한민국 · 실시간 시내버스 (TAGO)</option>}
            {config?.seoulBus&&<option value="seoul">대한민국 · 서울 실시간 버스</option>}
            <option value="boston">미국 · 보스턴 버스·지하철</option>
            <option value="finland">핀란드 · 열차</option>
          </select></label>
          {region==='seoul-subway'&&<>
          <label>호선<select aria-label="수도권 지하철 호선" value={subwayLine} onChange={e=>{resetRequest();setSubwayLine(e.target.value);setSubwayLive(false)}}>
            {subwayLines.map(line=><option key={line.name}>{line.name}</option>)}
          </select></label>
          {canViewTrains&&<div className="world-tabs"><button aria-pressed={!subwayLive} onClick={()=>{resetRequest();setSubwayLive(false)}}>역 위치</button>
            <button aria-pressed={subwayLive} onClick={()=>{resetRequest();setSubwayLive(true)}}>열차 위치</button></div>}
        </>}
        {isTago&&config?.tagoBus&&<>
          <label>도시<select aria-label="TAGO 도시" value={tagoCity} onChange={event=>{
            resetRequest();resetBusSearch();setTagoCity(event.target.value);
          }}>
            <option value="">도시를 선택해 주세요</option>{tagoCities.map(city=><option key={city.code} value={city.code}>{city.name}</option>)}
          </select></label>
          {cityError&&<p className="world-info" role="alert">{cityError} <button className="text-button" onClick={()=>setCityRetry(n=>n+1)}>다시 조회</button></p>}
          
        </>}
        {(isTago&&config?.tagoBus||region==='seoul'&&config?.seoulBus)&&<>
          <form className="world-search" onSubmit={e=>{e.preventDefault();if(!busy&&busQuery.trim()&&(!isTago||tagoCity))void searchBus()}}>
            <input aria-label={isTago?'TAGO 버스 번호':'서울 버스 번호'} placeholder="버스 번호" maxLength={15} value={busQuery}
              disabled={busy||isTago&&!tagoCity} onChange={e=>{resetRequest();setBusRoute('');setBusRoutes([]);setBusQuery(e.target.value)}}/>
            <button className="secondary" type="submit" disabled={busy||!busQuery.trim()||isTago&&!tagoCity}>검색</button>
          </form>
          <select aria-label={isTago?'TAGO 버스 노선 선택':'서울 버스 노선 선택'} value={busRoute}
            onChange={e=>{resetRequest();setBusRoute(e.target.value)}}>
            <option value="">노선을 선택해 주세요</option>{busRoutes.map(r=><option key={r.id} value={r.id}>{r.name}{r.description?' · '+r.description:''}</option>)}
          </select>
        </>}
        {!isTago&&!isBusStops&&<button className="secondary full" onClick={()=>changeRegion(region)}>선택한 지역으로 이동</button>}
        <button className="primary full" disabled={busy||(region==='seoul'&&(!config?.seoulBus||!busRoute))||
          (isTago&&(!config?.tagoBus||!tagoCity||!busRoute))} onClick={loadArea}><BusFront size={18}/>
          {isBusStops?'주변 버스 정류장 보기':region==='seoul-subway'?(subwayLive?'이 호선 열차 보기':'이 호선 역 위치 보기'):isTago?'이 노선 버스 보기':'이 지역 교통 보기'}
        </button>
        {isBusStops&&<><small>지도를 움직인 뒤 다시 조회하면 해당 지역의 정류장이 나와요.</small></>}
        
        {isTago&&config?.tagoBus&&<small>화면을 보는 동안 60초마다 갱신 · TAGO 차량 GPS</small>}
        {region!=='seoul-subway'&&!isTago&&!isBusStops&&<small>화면을 보는 동안 30초마다 갱신 · 관측 위치 기준</small>}
          {region==='seoul-subway'&&subwayLive&&<small>화면을 보는 동안 90초마다 갱신 · 서울시가 보고한 기준 역</small>}</>}
        {tool==='hazards'&&<><div className="world-tabs">{[['earthquake','지진'],['fire','진행 중 산불'],['storm','기상재해']].map(([id,label])=><button key={id} aria-pressed={hazard===id} onClick={()=>{resetRequest();setHazard(id)}}>{label}</button>)}</div><button className="primary full" disabled={busy} onClick={loadArea}><RefreshCw size={18}/>지금 보는 지역 조회</button><button className="secondary full" onClick={()=>fly([0,20],1)}>전 세계 보기</button><p>여행 참고용 공개 보고예요. 비어 있는 지역도 안전을 뜻하지 않으며, 현지 안내를 함께 확인해 주세요.</p></>}
        {tool==='daylight'&&<><label className="world-check"><input type="checkbox" checked={night} onChange={e=>setNight(e.target.checked)}/>밤낮 표시</label><label className="world-slider">{time(now+nightOffset*3600000)} · 기기 시간대<input aria-label="밤낮 시간 조절" type="range" min={-12} max={24} step={.5} value={nightOffset} onChange={e=>setNightOffset(+e.target.value)}/></label><div className="world-tabs"><button onClick={()=>{setNightOffset(0);setNow(Date.now())}}>지금 시간</button><button onClick={()=>fly([wrapLongitude(map.getCenter().lng),20],1)}>지구본으로 보기</button></div><p>어두운 쪽이 밤이에요. 시간을 움직여 다른 나라의 아침과 저녁을 만나 보세요.</p><small>태양 위치 계산 · 구름이나 지형의 실제 밝기와는 달라요.</small></>}
        {tool==='directions'&&<>
          {route&&<><div ref={routeSummary} className="world-route-summary" role="status"><strong>{(route.distance/1000).toFixed(1)}km</strong><span>약 {Math.max(1,Math.round(route.duration/60))}분</span></div><button className="secondary full" onClick={()=>showRoute(route,true)}>전체 경로 한눈에 보기</button></>}
          {config?.routingDomesticOnly&&<small className="world-info">국내 도로 기준 · 자동차, 도보, 자전거 경로</small>}
          <div className="world-tabs">{([['auto','자동차'],['pedestrian','도보'],['bicycle','자전거']] as const).map(([id,label])=><button key={id} aria-pressed={mode===id} onClick={()=>setMode(id)}>{label}</button>)}</div>
          <div className="world-route-points">{points.map((point,i)=><div key={i}>
            <button type="button" aria-label={pointLabel(i,points.length)+' 선택'} aria-expanded={searching===i}
              onClick={()=>setSearching(searching===i?null:i)}>
              <b>{pointLabel(i,points.length)}</b><span>{point?.label||'장소 검색 또는 지도 선택'}</span>
            </button>
            {i>0&&i<points.length-1&&<button className="icon-button" aria-label={`경유지 ${i} 삭제`}
              onClick={()=>{setPoints(v=>v.filter((_,n)=>n!==i));setSearching(null)}}><X size={18}/></button>}
          </div>)}</div>
          {searching!==null && <RoutePlaceSearch key={searching} label={pointLabel(searching,points.length)} domesticOnly={config?.routingDomesticOnly}
            onPick={place=>{setPoints(old=>old.map((point,i)=>i===searching?routePoint(place):point));setSearching(null)}}
            onMap={()=>choosePoint(searching)}/>}
          <div className="world-tabs">
            <button disabled={points.length>=7} onClick={()=>{setSearching(null);setPoints(p=>[...p.slice(0,-1),null,p.at(-1)!])}}><Plus size={17}/>경유지 추가</button>
            <button onClick={locate}><LocateFixed size={17}/>내 위치에서</button>
          </div>
          <details className="world-options"><summary>경로 옵션</summary>{(['tolls','highways','ferries'] as const).filter(k=>mode==='auto'||k==='ferries').map(k=><label className="world-check" key={k}><input type="checkbox" checked={avoid[k]} onChange={e=>setAvoid(v=>({...v,[k]:e.target.checked}))}/>{k==='tolls'?'유료 도로':k==='highways'?'고속도로':'페리'} 가급적 피하기</label>)}</details>
          <button className="primary full" disabled={busy||config?.directions===false||points.some(p=>!p)} onClick={()=>void findRoute()}><Route size={18}/>경로 찾기</button>
          {route&&<>{route.warnings.map(w=><p key={w} className="world-info">{w}</p>)}<details><summary>이동 순서 {route.steps.length}개</summary><ol className="world-route-steps">{route.steps.map((s,i)=><li key={i}><button onClick={()=>fly(s.location,16)}>{s.text}<small>{s.distance>=1000?`${(s.distance/1000).toFixed(1)}km`:`${Math.round(s.distance)}m`}</small></button></li>)}</ol></details><p className="world-credit"><a href="https://valhalla.github.io/valhalla/" target="_blank" rel="noreferrer">Valhalla</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p></>}
        </>}
        {message&&<p className="world-status" role="status">{busy?'조회 중 · ':''}{message}</p>}
        {data&&<><p className="world-info">{data.message}</p><p className="world-credit"><a href={data.sourceUrl} target="_blank" rel="noreferrer">{data.source}</a>{data.license&&<> · <a href={data.licenseUrl||'https://creativecommons.org/licenses/by/4.0/'} target="_blank" rel="noreferrer">{data.license}</a></>} · {time(data.at)} 조회</p>{!!data.items.length&&<label>지도에서 위치 선택<select value={selected?.id||''} onChange={e=>{const p=data.items.find(v=>v.id===e.target.value);setSelected(p||null);if(p)fly([p.lng,p.lat],Math.max(map.getZoom(),9))}}><option value="">{data.items.length}곳 · 이름으로 고르기</option>{data.items.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}</>}
        {selected&&<article className="world-item"><strong>{selected.name}</strong><p>{selected.detail}</p><small>{selected.kind==='station'||selected.kind==='bus-stop'?'좌표 자료 기준 '+selected.at.slice(0,10):time(selected.at)+(selected.timeKind==='retrieved'?' 조회':' 관측·보고')}</small></article>}
      </div>}
    </section>
  </>;
}
