import {useEffect,useState} from 'react';
import {ArrowUpRight,CloudSun,Copy,X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import {haversineDistanceKm} from '../utils/geo';
import {courseNearbyCopy} from './coursePlaybackCopy';
import {courseDayLabel} from './courseVisitCopy';
import {courseStopPlanCopy} from './courseStopPlanCopy';
import type {CourseStopPlan} from './savedCourses';
import {searchCopy,type TravelLanguage} from './travelPreferences';
import type {StoryPlace} from './travelPlaces';
import type {TourismResult} from './tourismTypes';
import {validCoord,type Moment} from './types';

const courseStopInfoCopy={
  ko:{address:'주소',area:'지역',visit:'방문 안내',copy:'주소 복사',copied:'주소를 복사했어요.',copyError:'주소를 복사하지 못했어요.',loading:'장소 정보를 찾고 있어요.',missing:'이 위치와 연결된 장소 안내가 아직 없어요.',error:'장소 정보를 불러오지 못했어요.',retry:'다시 시도',source:'안내 출처',website:'공식 홈페이지',checked:'확인일'},
  en:{address:'Address',area:'Area',visit:'Visiting information',copy:'Copy address',copied:'Address copied.',copyError:'Could not copy the address.',loading:'Looking up this place…',missing:'There’s no place guide linked to this stop yet.',error:'Could not load place information.',retry:'Try again',source:'Guide source',website:'Official website',checked:'Checked'},
  ja:{address:'住所',area:'エリア',visit:'訪問案内',copy:'住所をコピー',copied:'住所をコピーしました。',copyError:'住所をコピーできませんでした。',loading:'場所の情報を探しています…',missing:'この地点に対応する訪問案内はまだありません。',error:'場所の情報を読み込めませんでした。',retry:'再試行',source:'情報の出典',website:'公式サイト',checked:'確認日'},
  'zh-Hans':{address:'地址',area:'区域',visit:'到访指南',copy:'复制地址',copied:'已复制地址。',copyError:'无法复制地址。',loading:'正在查找地点信息…',missing:'此处还没有关联的到访指南。',error:'无法加载地点信息。',retry:'重试',source:'指南来源',website:'官方网站',checked:'查验日期'},
  'zh-Hant':{address:'地址',area:'區域',visit:'造訪指南',copy:'複製地址',copied:'已複製地址。',copyError:'無法複製地址。',loading:'正在查找地點資訊…',missing:'此處還沒有關聯的造訪指南。',error:'無法載入地點資訊。',retry:'重試',source:'指南來源',website:'官方網站',checked:'查驗日期'},
} satisfies Record<TravelLanguage,Record<string,string>>;

const normalizeName=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const wrapLng=(value:number)=>(value+540)%360-180;

async function findStopPlace(title:string,lat:number|null,lng:number|null,signal:AbortSignal) {
  const name=normalizeName(title);
  if(!name||lat===null||lng===null||!validCoord(lat,lng))return null;
  const longitudeMargin=.004/Math.max(.01,Math.cos(lat*Math.PI/180));
  const bounds=[wrapLng(lng-longitudeMargin),Math.max(-90,lat-.004),wrapLng(lng+longitudeMargin),Math.min(90,lat+.004)];
  const params=new URLSearchParams({area:'all',facility:'include',query:title,bbox:bounds.map(value=>value.toFixed(6)).join(',')});
  const response=await apiFetch(`/api/v2/tourism/places?${params}`,{signal});
  if(!response.ok)throw Error();
  const result=await response.json() as TourismResult;
  const matches=new Map(result.items.filter(place=>normalizeName(place.name)===name&&validCoord(place.lat,place.lng)&&
    haversineDistanceKm(lat,lng,place.lat,place.lng)<=.25).map(place=>[place.id,place]));
  return matches.size===1&&!result.hasMore?[...matches.values()][0]:null;
}

const safeLink=(url?:string)=>url&&/^https?:\/\//i.test(url)?url:undefined;

export default function CourseStopInfo({stop,plan,language,onClose,onConditions}:{stop:Moment;plan?:CourseStopPlan;language:TravelLanguage;onClose:()=>void;onConditions:()=>void}) {
  const labels=courseStopInfoCopy[language];
  const planCopy=courseStopPlanCopy[language];
  const [place,setPlace]=useState<StoryPlace|null>(null);
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
  const [retry,setRetry]=useState(0);
  const [copyStatus,setCopyStatus]=useState('');
  const {title,lat,lng}=stop;
  useEffect(()=>{
    const request=new AbortController();
    setStatus('loading');
    void findStopPlace(title,lat,lng,AbortSignal.any([request.signal,AbortSignal.timeout(10000)]))
      .then(result=>{if(!request.signal.aborted){setPlace(result);setStatus('ready');}})
      .catch(()=>{if(!request.signal.aborted)setStatus('error');});
    return ()=>request.abort();
  },[title,lat,lng,retry]);

  const address=place?.address;
  const area=[place?.province,place?.district||place?.cityName].filter(Boolean).filter((part,index,parts)=>parts.indexOf(part)===index).join(' ');
  const guide=place?.visitGuide;
  const source=safeLink(guide?.sourceUrl??place?.sourceUrl);
  const website=safeLink(place?.website);
  async function copyAddress() {
    if(!address)return;
    try{await navigator.clipboard.writeText(address);setCopyStatus(labels.copied);}
    catch{setCopyStatus(labels.copyError);}
  }
  return <div className="sheet-backdrop"><section className="sheet course-stop-info" role="dialog" aria-modal="true" aria-labelledby="course-stop-title" lang={language}>
    <header className="sheet-header"><h2 id="course-stop-title">{title}</h2><button type="button" className="icon-button" autoFocus aria-label={searchCopy[language].close} onClick={onClose}><X/></button></header>
    {plan&&<dl className="course-stop-plan-info">
      {plan.arrival&&<div><dt>{planCopy.arrival}</dt><dd><time dateTime={plan.arrival}>{plan.arrival}</time></dd></div>}
      {plan.note&&<div className="course-stop-private-note"><dt>{planCopy.note}</dt><dd>{plan.note}</dd></div>}
    </dl>}
    {status==='loading'?<p role="status">{labels.loading}</p>:status==='error'?<p role="alert">{labels.error} <button type="button" className="text-button" onClick={()=>setRetry(value=>value+1)}>{labels.retry}</button></p>
      :!place?<><p>{labels.missing}</p>{stop.memo&&<p>{stop.memo}</p>}</>:<>
        {(address||area)&&<div className="course-stop-address"><div><strong>{address?labels.address:labels.area}</strong><p>{address||area}</p></div>
          {address&&<button type="button" className="secondary" onClick={()=>void copyAddress()}><Copy size={16}/>{labels.copy}</button>}
        </div>}
        {copyStatus&&<p role="status" className="course-stop-copy-status">{copyStatus}</p>}
        {place.description&&<p>{place.description}</p>}
        {guide&&<section><h3>{labels.visit}</h3><p>{guide.text}</p></section>}
        {(source||website)&&<div className="course-stop-sources">
          {guide&&<small>{labels.checked} <time dateTime={guide.checkedAt}>{courseDayLabel(guide.checkedAt,language)}</time></small>}
          {source&&<a href={source} target="_blank" rel="noreferrer">{guide?.sourceName||place.sourceName||labels.source}<ArrowUpRight size={15}/></a>}
          {website&&website!==source&&<a href={website} target="_blank" rel="noreferrer">{labels.website}<ArrowUpRight size={15}/></a>}
        </div>}
      </>}
    {validCoord(lat,lng)&&<button type="button" className="secondary full" aria-haspopup="dialog" onClick={onConditions}><CloudSun size={18}/>{courseNearbyCopy[language].open}</button>}
    <button type="button" className="primary full" onClick={onClose}>{courseNearbyCopy[language].back}</button>
  </section></div>;
}
