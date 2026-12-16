import {useState} from 'react';
import {courseDayLabel} from './courseVisitCopy';
import {FestivalCard} from './FestivalCards';
import {nearbyDataCopy,travelDataTime} from './nearbyDataCopy';
import {photoDay} from './timeline';
import {copy,type TravelLanguage} from './travelPreferences';
import type {Coord,DiscoverData,TravelEvent} from './types';
import './nearby-events.css';

const dateCopy={
  ko:{planned:'여행 예정일',upcoming:'다가오는 일정',past:'오늘 이후의 행사 일정을 제공해요.',empty:'이 지역의 날짜에 맞는 행사가 아직 없어요.',
    area:'행사 검색 범위',city:'같은 시·군·구',neighborhood:'같은 읍·면·동',unknown:'이 위치의 행정구역을 확인할 수 없어요. 지도에서 다른 위치를 선택해 주세요.'},
  en:{planned:'Travel date',upcoming:'Upcoming dates',past:'Schedules cover today and upcoming dates.',empty:'No listed events match this area and date.',
    area:'Event area',city:'Same municipality',neighborhood:'Same neighborhood',unknown:'The district for this point is unavailable. Choose another point on the map.'},
  ja:{planned:'旅行予定日',upcoming:'今後の日程',past:'本日以降のイベントを案内しています。',empty:'このエリアと日程に該当するイベントはありません。',
    area:'検索エリア',city:'同じ市・郡・区',neighborhood:'同じ邑・面・洞',unknown:'この場所の行政区域を確認できません。地図で別の場所を選んでください。'},
  'zh-Hans':{planned:'计划出行日期',upcoming:'即将开始',past:'仅提供今天及之后的活动日程。',empty:'该地区和日期暂无活动。',
    area:'活动搜索范围',city:'同一市、郡、区',neighborhood:'同一邑、面、洞',unknown:'无法确认此地点的行政区划，请在地图上选择其他地点。'},
  'zh-Hant':{planned:'預計出遊日期',upcoming:'即將開始',past:'僅提供今天及之後的活動日程。',empty:'該地區和日期暫無活動。',
    area:'活動搜尋範圍',city:'同一市、郡、區',neighborhood:'同一邑、面、洞',unknown:'無法確認此地點的行政區劃，請在地圖上選擇其他地點。'},
};

export const hasKoreanSchedules=({lat,lng}:Coord)=>lat>=32&&lat<=39&&lng>=124&&lng<=132;

export default function NearbyEvents({point,language,discover,loading,error,onRefresh,onOpen,plannedDay,headingId,allowCountry=false}:{
  point:Coord;language:TravelLanguage;discover:DiscoverData|null;loading:boolean;error:boolean;onRefresh:()=>void;
  onOpen:(event:TravelEvent)=>void;plannedDay?:string;headingId?:string;allowCountry?:boolean;
}) {
  const [scope,setScope]=useState('city');
  const [usePlannedDay,setUsePlannedDay]=useState(!!plannedDay);
  const [limit,setLimit]=useState(6);
  const labels=nearbyDataCopy[language];
  const dates=dateCopy[language];
  const today=photoDay(new Date().toISOString(),'Asia/Seoul');
  const date=usePlannedDay?plannedDay:undefined;
  const past=!!date&&date<today;
  const area=discover?.eventArea;
  const country=allowCountry&&scope==='country';
  const events=(discover?.events??[]).filter(event=>!past&&event.endDate>=today&&
    (!date||event.startDate<=date&&date<=event.endDate)&&
    (country||!!area&&!!event.area&&(scope==='neighborhood'?area.neighborhoodCode===event.area.neighborhoodCode:area.city===event.area.city)))
    .sort((a,b)=>(a.startDate<=today?a.endDate:a.startDate).localeCompare(b.startDate<=today?b.endDate:b.startDate));
  function chooseDay(planned:boolean) {
    setUsePlannedDay(planned);
    setLimit(6);
  }
  const unavailable=error||discover?.eventStatus==='unavailable';
  return <section className="nearby-events" lang={language} aria-label={copy[language].eventsHeading} aria-busy={loading}>
    <div className="section-heading"><h2 id={headingId}>{copy[language].eventsHeading}</h2></div>
    {!hasKoreanSchedules(point)?<div className="travel-official-guide"><p>{copy[language].noOverseasEvents}</p></div>:<>
      {(discover?.scheduleSnapshotAt||discover?.eventStatus==='stale')&&<p className="nearby-data-caption festival-receipt">
        {discover.scheduleSnapshotAt&&<small>{labels.eventReceived} <time dateTime={discover.scheduleSnapshotAt}>{travelDataTime(discover.scheduleSnapshotAt,language,'Asia/Seoul')}</time></small>}
        {discover.eventStatus==='stale'&&<strong role="status">{labels.eventStale}</strong>}
      </p>}
      {(area||allowCountry)&&<label className="event-area-picker">{dates.area}
        <select value={scope} onChange={event=>{setScope(event.target.value);setLimit(6);}}>
          <option value="city">{area?`${area.city} · ${dates.city}`:dates.city}</option>
          {area&&<option value="neighborhood">{area.neighborhood} · {dates.neighborhood}</option>}
          {allowCountry&&<option value="country">{labels.eventAll}</option>}
        </select>
      </label>}
      {plannedDay&&<div className="chips event-chips">
        <button type="button" aria-pressed={usePlannedDay} className={usePlannedDay?'active':''} onClick={()=>chooseDay(true)}>{dates.planned} <time dateTime={plannedDay}>{courseDayLabel(plannedDay,language)}</time></button>
        <button type="button" aria-pressed={!usePlannedDay} className={!usePlannedDay?'active':''} onClick={()=>chooseDay(false)}>{dates.upcoming}</button>
      </div>}
      {events.length ? <div className="event-list">{events.slice(0,limit).map(event=><FestivalCard key={event.id} event={event} today={today} language={language} onOpen={()=>onOpen(event)}/>)}
        {events.length>limit&&<button type="button" className="secondary" onClick={()=>setLimit(n=>n+6)}>{labels.eventMore}</button>}
      </div>:<div className="info-empty"><p role="status">{past?dates.past:loading||!discover&&!error?labels.eventLoading:unavailable?labels.eventError:
        country?labels.eventEmpty:!area?dates.unknown:dates.empty}</p></div>}
      {(unavailable||discover?.eventStatus==='stale')&&<button type="button" className="secondary" disabled={loading} onClick={onRefresh}>{labels.retry}</button>}
      {area&&!country&&<small className="event-boundary-credit">
        <a href="https://sgis.kostat.go.kr" target="_blank" rel="noreferrer">SGIS</a> · <a href="https://www.kogl.or.kr/info/licenseType1.do" target="_blank" rel="noreferrer">KOGL 1</a> ·
        <a href="https://github.com/vuski/admdongkor" target="_blank" rel="noreferrer">vuski/admdongkor</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
      </small>}
    </>}
  </section>;
}
