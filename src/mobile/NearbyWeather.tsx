import {useEffect, useMemo, useState} from 'react';
import {CalendarDays, Clock3, CloudSun, LocateFixed, Plus, Search, X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import {destinations, regionLabel, type TravelLanguage} from './travelPreferences';
import {REGIONS, validCoord, type Coord, type DiscoverData} from './types';
import type {PointWeatherHour} from './pointWeatherTypes';
import type {TourismResult} from './tourismTypes';
import {forecastCountryTimeZone,forecastTimeZone,nearbyDataCopy,travelDataTime,weatherSky} from './nearbyDataCopy';
import {photoDay} from './timeline';
import {courseStopPlanCopy} from './courseStopPlanCopy';
import './nearby-weather.css';

export type WeatherPlace = Coord & {name:string; timeZone:string; area?:string};
const messages = {
  ko:{title:'여행 날씨',current:'내 위치 날씨',add:'여행지 추가',search:'도시·장소 이름',find:'검색',day:'날짜·요일',time:'시간',remove:'삭제',retry:'다시 불러오기',loading:'예보를 불러오는 중이에요.',missing:'이 지역의 예보를 불러오지 못했어요.',empty:'일치하는 장소가 없어요.',searchError:'장소를 검색하지 못했어요.',locationError:'위치 권한을 확인해 주세요.',rain:'강수 확률',amount:'누적 강수',wind:'바람'},
  en:{title:'Travel weather',current:'Weather here',add:'Add destination',search:'City or place',find:'Search',day:'Day',time:'Time',remove:'Remove',retry:'Retry',loading:'Loading forecast…',missing:'Forecast unavailable for this place.',empty:'No places found.',searchError:'Place search unavailable.',locationError:'Check your location permission.',rain:'Rain chance',amount:'Precipitation',wind:'Wind'},
  ja:{title:'旅の天気',current:'現在地の天気',add:'旅行先を追加',search:'都市・場所名',find:'検索',day:'日付・曜日',time:'時刻',remove:'削除',retry:'再読み込み',loading:'予報を取得中…',missing:'この場所の予報を取得できません。',empty:'該当する場所がありません。',searchError:'場所を検索できませんでした。',locationError:'位置情報の権限を確認してください。',rain:'降水確率',amount:'積算降水量',wind:'風'},
  'zh-Hans':{title:'旅行天气',current:'当前位置天气',add:'添加目的地',search:'城市或地点',find:'搜索',day:'日期和星期',time:'时间',remove:'移除',retry:'重试',loading:'正在获取天气预报…',missing:'无法获取该地点的天气预报。',empty:'未找到地点。',searchError:'无法搜索地点。',locationError:'请检查定位权限。',rain:'降水概率',amount:'累计降水量',wind:'风速'},
  'zh-Hant':{title:'旅行天氣',current:'目前位置天氣',add:'新增目的地',search:'城市或地點',find:'搜尋',day:'日期和星期',time:'時間',remove:'移除',retry:'重試',loading:'正在取得天氣預報…',missing:'無法取得該地點的天氣預報。',empty:'找不到地點。',searchError:'無法搜尋地點。',locationError:'請檢查定位權限。',rain:'降水機率',amount:'累計降水量',wind:'風速'},
};
type Labels = typeof messages.ko;
const plannedWeatherCopy = {
  ko:{date:'여행 예정일',unavailable:'이 날짜의 예보가 없어요. 조회 가능한 다른 날짜를 선택할 수 있어요.',hourUnavailable:'도착 예정 시간과 가까운 예보가 없어요. 다른 예보 시간을 선택할 수 있어요.',pickTime:'예보 시간 선택'},
  en:{date:'Planned travel date',unavailable:'There’s no forecast for this date. You can choose another available day.',hourUnavailable:'No forecast is available close to your arrival time. You can pick another time.',pickTime:'Choose forecast time'},
  ja:{date:'旅行予定日',unavailable:'この日の予報はありません。予報がある日を選べます。',hourUnavailable:'到着予定時刻に近い予報がありません。別の時刻を選べます。',pickTime:'予報時刻を選択'},
  'zh-Hans':{date:'计划出行日期',unavailable:'暂无这一天的天气预报。你可以选择有预报的其他日期。',hourUnavailable:'预计到达时间附近暂无预报。你可以选择其他时间。',pickTime:'选择预报时间'},
  'zh-Hant':{date:'預計出遊日期',unavailable:'目前沒有這一天的天氣預報。你可以選擇有預報的其他日期。',hourUnavailable:'預計抵達時間附近暫無預報。你可以選擇其他時間。',pickTime:'選擇預報時間'},
} satisfies Record<TravelLanguage,Record<string,string>>;
const placeKey = ({lat,lng}:Coord) => `${lat.toFixed(2)},${lng.toFixed(2)}`;

const minutesOfDay=(clock:string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3,5));
const forecastWindowMinutes=60;

function nearestForecast(hours:PointWeatherHour[],arrival:string,clock:Intl.DateTimeFormat) {
  const target=minutesOfDay(arrival);
  let best:PointWeatherHour|undefined;
  let difference=forecastWindowMinutes+1;
  for(const entry of hours) {
    const distance=Math.abs(minutesOfDay(clock.format(new Date(entry.time)))-target);
    if(distance<difference||(best&&distance===difference&&entry.time<best.time)) {
      best=entry;
      difference=distance;
    }
  }
  return best;
}

export function ForecastCard({place, language, fallback, plannedDay, plannedArrival, remove, showTitle = true}: {place:WeatherPlace; language:TravelLanguage; fallback?:DiscoverData['weather']; plannedDay?:string; plannedArrival?:string; remove?:()=>void; showTitle?:boolean}) {
  const text: Labels = messages[language];
  const planText=plannedWeatherCopy[language];
  const dataText=nearbyDataCopy[language];
  const [hours,setHours] = useState<PointWeatherHour[]>([]);
  const [status,setStatus] = useState<'loading'|'ready'|'error'>('loading');
  const [attempt,retry] = useState(0);
  const [selection,select] = useState<{day:string;time:string}|null>(null);
  const [lat,lng] = placeKey(place).split(',');
  useEffect(()=>{
    const controller = new AbortController();
    setStatus('loading');
    const params = new URLSearchParams({lat,lng});
    void apiFetch('/api/v2/weather/forecast?'+params,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(18000)])})
      .then(async response=>{
        if (!response.ok) throw Error();
        const {hours}: {hours:PointWeatherHour[]} = await response.json();
        if (!controller.signal.aborted) {setHours(hours);setStatus('ready');}
      }).catch(()=>{if (!controller.signal.aborted) setStatus('error');});
    return ()=>controller.abort();
  },[lat,lng,attempt]);

  const groups = useMemo(()=>{
    const days = new Map<string,PointWeatherHour[]>();
    for (const hour of hours) {
      const day = photoDay(hour.time,place.timeZone);
      if(!day) continue;
      if (!days.has(day)) days.set(day,[]);
      days.get(day)!.push(hour);
    }
    return days;
  },[hours,place.timeZone]);
  // A date key already represents the place's local calendar day.
  const dayFormat = new Intl.DateTimeFormat(language,{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'});
  const timeFormat = new Intl.DateTimeFormat(language,{hour:'2-digit',minute:'2-digit',timeZone:place.timeZone,timeZoneName:'short'});
  const clock = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:place.timeZone});
  const selectedDay = selection && (groups.has(selection.day)||selection.day===plannedDay) ? selection.day : undefined;
  const day = selectedDay ?? plannedDay ?? groups.keys().next().value;
  const slots = day ? groups.get(day) ?? [] : [];
  const matchArrival=!!plannedDay&&day===plannedDay&&plannedArrival;
  const active = slots.find(hour=>hour.time===selection?.time) ?? (matchArrival?nearestForecast(slots,matchArrival,clock):slots[0]);
  const shown = active ?? (plannedDay ? null : fallback);
  const dayOptions = [...groups.keys()];
  if (plannedDay&&!groups.has(plannedDay)) dayOptions.push(plannedDay);
  dayOptions.sort();
  const dayLabel=(value:string)=>dayFormat.format(new Date(`${value}T00:00:00Z`));
  function chooseDay(value:string) {
    if(value===plannedDay&&plannedArrival){select(null);return;}
    const entries = groups.get(value) ?? [];
    const match = active && entries.find(hour=>clock.format(new Date(hour.time))===clock.format(new Date(active.time)));
    select({day:value,time:match?.time ?? entries[0]?.time ?? ''});
  }
  return <article className="forecast-stop" aria-label={place.name} aria-busy={status==='loading'}>
    {showTitle&&<div className="forecast-stop-title"><h3>{place.name}</h3>{remove && <button type="button" className="icon-button" aria-label={`${place.name} ${text.remove}`} onClick={remove}><X size={17}/></button>}</div>}
    {plannedDay&&<p className="forecast-planned-day"><CalendarDays size={16} aria-hidden="true"/>{planText.date} <time dateTime={plannedDay}>{dayLabel(plannedDay)}</time></p>}
    {plannedDay&&plannedArrival&&<p className="forecast-planned-day forecast-planned-arrival"><Clock3 size={16} aria-hidden="true"/>
      {courseStopPlanCopy[language].arrival} <time dateTime={plannedArrival}>{plannedArrival}</time>
    </p>}
    {groups.size>0&&day&&<div className="forecast-stop-controls">
      <label>{text.day}<select value={day} onChange={event=>chooseDay(event.target.value)}>{dayOptions.map(key=><option key={key} value={key}>{dayLabel(key)}</option>)}</select></label>
      {!!slots.length&&<label>{text.time}<select value={active?.time??''} onChange={event=>select({day,time:event.target.value})}>
        {!active&&<option value="" disabled>{planText.pickTime}</option>}
        {slots.map(hour=><option key={hour.time} value={hour.time}>{timeFormat.format(new Date(hour.time))}</option>)}
      </select></label>}
    </div>}
    {status==='ready'&&plannedDay&&day===plannedDay&&!active&&<p className="forecast-plan-unavailable" role="status">
      {matchArrival&&slots.length?planText.hourUnavailable:planText.unavailable}
    </p>}
    {shown && <div className="forecast-stop-result" aria-live="polite">
      <CloudSun size={24}/><strong>{Math.round(shown.temperature)}°</strong>
      <span>{weatherSky(shown.sky,language)}{shown.rainChance!==null && ` · ${text.rain} ${shown.rainChance}%`}</span>
      <small>{[active?.wind != null && `${text.wind} ${active.wind} m/s`,active?.rain != null && `${text.amount} ${active.rain} mm / ${active.rainHours} h`].filter(Boolean).join(' · ')}</small>
      <small>{dataText.forecastFor} <time dateTime={shown.time}>{travelDataTime(shown.time,language,place.timeZone)}</time></small>
      {shown.updatedAt&&<small>{dataText.forecastUpdated} <time dateTime={shown.updatedAt}>{travelDataTime(shown.updatedAt,language,place.timeZone)}</time></small>}
      {shown.sourceUrl&&<small>{dataText.source} <a href={shown.sourceUrl} target="_blank" rel="noreferrer">{shown.source}</a></small>}
    </div>}
    {status==='loading' && !shown && <p role="status">{text.loading}</p>}
    {status==='error' && <p role="status">{text.missing} <button type="button" className="text-button" onClick={()=>retry(n=>n+1)}>{text.retry}</button></p>}
  </article>;
}

export default function NearbyWeather({language, base, fallback, stops, onStops}: {
  language:TravelLanguage; base:WeatherPlace; fallback:DiscoverData['weather'];
  stops:WeatherPlace[]; onStops:(places:WeatherPlace[])=>void;
}) {
  const text: Labels = messages[language];
  const [local,setLocal] = useState<WeatherPlace|null>(null);
  const [locating,setLocating] = useState(false);
  const [locationError,setLocationError] = useState(false);
  const [adding,setAdding] = useState(false);
  const [query,setQuery] = useState('');
  const [submitted,search] = useState('');
  const [found,setFound] = useState<WeatherPlace[]>([]);
  const [searchStatus,setSearchStatus] = useState<'loading'|'ready'|'error'>('ready');
  const primary = local ?? base;
  const cities = [
    ...REGIONS.map(region=>({...region,name:regionLabel(region,language),timeZone:'Asia/Seoul'})),
    ...[destinations.JP,destinations.TW].map(city=>({lat:city.lat,lng:city.lng,name:city.city[language],timeZone:city.timeZone})),
  ];

  useEffect(()=>{
    if (!navigator.permissions?.query || !navigator.geolocation) return;
    let active = true;
    void navigator.permissions.query({name:'geolocation'}).then(permission=>{
      if (!active || permission.state!=='granted') return;
      navigator.geolocation.getCurrentPosition(({coords})=>{
        if (active && validCoord(coords.latitude,coords.longitude)) {
          const point = {lat:coords.latitude,lng:coords.longitude};
          setLocal({...point,name:text.current,timeZone:forecastTimeZone(point,Intl.DateTimeFormat().resolvedOptions().timeZone)});
        }
      },()=>{}, {timeout:7000,maximumAge:300000});
    }).catch(()=>{});
    return ()=>{active=false;};
  },[text.current]);

  function locate() {
    setLocationError(false);
    if (!navigator.geolocation) {setLocationError(true);return;}
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({coords})=>{
      setLocating(false);
      const point = {lat:coords.latitude,lng:coords.longitude};
      if (!validCoord(point.lat,point.lng)) {setLocationError(true);return;}
      setLocal({...point,name:text.current,timeZone:forecastTimeZone(point,Intl.DateTimeFormat().resolvedOptions().timeZone)});
    },()=>{setLocating(false);setLocationError(true);},{timeout:10000,maximumAge:300000});
  }

  useEffect(()=>{
    if (!adding || !submitted) return;
    const controller = new AbortController();
    setSearchStatus('loading');
    const params = new URLSearchParams({area:'all',query:submitted});
    void apiFetch('/api/v2/tourism/places?'+params,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])})
      .then(async response=>{
        if (!response.ok) throw Error();
        const {items}:TourismResult = await response.json();
        if (controller.signal.aborted) return;
        setFound(items.filter(p=>validCoord(p.lat,p.lng)).slice(0,8).map(place=>({lat:place.lat,lng:place.lng,name:place.name,area:place.cityName,
          timeZone:forecastCountryTimeZone(place.country) ?? 'UTC'})));
        setSearchStatus('ready');
      }).catch(()=>{if (!controller.signal.aborted) setSearchStatus('error');});
    return ()=>controller.abort();
  },[submitted,adding]);

  const busy = submitted && searchStatus==='loading';
  const candidates = submitted ? searchStatus==='ready' ? found : [] : cities;
  function add(place: WeatherPlace) {
    onStops([...stops,place]);setAdding(false);setQuery('');search('');setFound([]);setSearchStatus('ready');
  }
  return <section className="weather-card travel-weather" aria-label={text.title} lang={language}>
    <header><h2><CloudSun size={22}/>{text.title}</h2><button type="button" className="text-button" disabled={locating} onClick={locate}><LocateFixed size={17}/>{text.current}</button></header>
    {locationError && <p role="status">{text.locationError}</p>}
    <ForecastCard key={`${local?'current':'base'}-${placeKey(primary)}`} place={primary} language={language} fallback={local?null:fallback}/>
    {stops.map(stop=><ForecastCard key={placeKey(stop)} place={stop} language={language} remove={()=>onStops(stops.filter(item=>placeKey(item)!==placeKey(stop)))}/>)}
    {stops.length<3 && <button className="secondary" type="button" aria-expanded={adding} onClick={()=>setAdding(value=>!value)}><Plus size={18}/>{text.add}</button>}
    {adding && stops.length<3 && <div className="forecast-stop-search">
      <form onSubmit={event=>{
        event.preventDefault();
        if (query.trim()===submitted) return;
        setFound([]);setSearchStatus(query.trim()?'loading':'ready');search(query.trim());
      }}>
        <input type="search" aria-label={text.search} placeholder={text.search} maxLength={80} value={query} onChange={event=>setQuery(event.target.value)}/>
        <button type="submit" className="secondary" aria-label={text.find}><Search size={18}/></button>
      </form>
      {busy && <p role="status">{text.loading}</p>}
      {submitted && searchStatus==='error' && <p role="status">{text.searchError}</p>}
      {submitted && searchStatus==='ready' && !candidates.length && <p role="status">{text.empty}</p>}
      <div className="forecast-place-options">{candidates.map((place,index)=><button type="button" key={`${placeKey(place)}:${index}`} className="secondary"
        disabled={[primary,...stops].some(item=>placeKey(item)===placeKey(place))} onClick={()=>add(place)}>{place.name}{'area' in place && place.area && <small>{place.area}</small>}</button>)}</div>
    </div>}
  </section>;
}
