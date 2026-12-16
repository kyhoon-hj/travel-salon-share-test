import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Box,CalendarDays,Camera,Route,X} from 'lucide-react';
import {G1Illustration} from './G1Illustration';
import {fetchSavedCourseRoute,nextScheduledCourse,useLocalCourseDay,type DiaryMapEntry,type SavedCourse} from './savedCourses';
import {courseDayLabel} from './courseVisitCopy';
import {courseCopy} from './SavedCoursesPanel';
import {courseProgressCopy} from './courseProgressCopy';
import type {TravelLanguage} from './travelPreferences';
import './map-sheet.css';

export const moaGuideCopy={
  ko:{name:'여행토끼 모아',open:'여행 안내 열기',intro:'모아는 여행살롱의 마스코트예요. 코스를 찾거나 여행 사진을 기록해 보세요.',courses:'여행 코스 찾기',camera:'사진 기록',view:'모아 3D로 돌려보기',close:'닫기'},
  en:{name:'Moa the travel rabbit',open:'Open travel guide',intro:'Moa is the Travel Salon mascot. Find a route or capture a travel moment.',courses:'Find a route',camera:'Record a photo',view:'View Moa in 3D',close:'Close'},
  ja:{name:'旅うさぎモア',open:'旅の案内を開く',intro:'モアは旅行サロンのマスコットです。旅のルートを探したり、写真を記録したりできます。',courses:'旅行ルートを探す',camera:'写真を記録',view:'モアを3Dで見る',close:'閉じる'},
  'zh-Hans':{name:'旅行兔莫阿',open:'打开旅行指南',intro:'莫阿是旅行沙龙的吉祥物。你可以查找路线或记录旅行照片。',courses:'查找旅行路线',camera:'记录照片',view:'查看莫阿的 3D 模型',close:'关闭'},
  'zh-Hant':{name:'旅行兔莫阿',open:'開啟旅行指南',intro:'莫阿是旅行沙龍的吉祥物。你可以尋找路線或記錄旅行照片。',courses:'尋找旅行路線',camera:'記錄照片',view:'查看莫阿的 3D 模型',close:'關閉'},
} satisfies Record<TravelLanguage,Record<string,string>>;

const tripsLabel={ko:'내 일정 보기',en:'View my trips',ja:'自分の予定を見る','zh-Hans':'查看我的行程','zh-Hant':'查看我的行程'} satisfies Record<TravelLanguage,string>;

export default function MoaGuide({language,courses,owner,space,onClose,onCourses,onTrips,onMap,onCamera,onModel}:{
  language:TravelLanguage;courses:readonly SavedCourse[];owner:string;space:string|null;
  onClose:()=>void;onCourses:()=>void;onTrips:()=>void;onMap:(entry:DiaryMapEntry,day:string)=>void;onCamera:()=>void;onModel:()=>void;
}) {
  const copy=moaGuideCopy[language], dialog=useRef<HTMLDialogElement>(null);
  const nextTrip=nextScheduledCourse(courses,useLocalCourseDay());
  useLayoutEffect(()=>{
    const node=dialog.current;
    node?.showModal();
    return ()=>node?.close();
  },[]);
  return <dialog ref={dialog} className="map-sheet moa-guide" lang={language} aria-labelledby="moa-guide-title"
    onKeyDown={event=>{if(event.key==='Escape')event.stopPropagation();}}
    onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="map-sheet-inner">
      <header className="sheet-header"><h2 id="moa-guide-title">{copy.name}</h2><button type="button" className="icon-button" aria-label={copy.close} onClick={onClose}><X size={20}/></button></header>
      <div className="moa-guide-content">
        <div className="moa-guide-intro"><G1Illustration name="travel-rabbit" eager/><p>{copy.intro}</p></div>
        <button type="button" className="primary" onClick={onCourses}><Route size={19} aria-hidden="true"/>{copy.courses}</button>
        {nextTrip&&<MoaTripMap key={`${nextTrip.id}:${nextTrip.day}:${owner}:${space??''}`} course={nextTrip} language={language} owner={owner} space={space} onMap={onMap}/>}
        <button type="button" className="secondary moa-guide-trips" onClick={onTrips}><CalendarDays size={19} aria-hidden="true"/>{tripsLabel[language]}</button>
        <button type="button" className="secondary moa-guide-camera" onClick={onCamera}><Camera size={19} aria-hidden="true"/>{copy.camera}</button>
        <button type="button" className="secondary moa-guide-model" onClick={onModel}><Box size={19} aria-hidden="true"/>{copy.view}</button>
      </div>
    </div>
  </dialog>;
}

function MoaTripMap({course,language,owner,space,onMap}:{
  course:SavedCourse;language:TravelLanguage;owner:string;space:string|null;onMap:(entry:DiaryMapEntry,day:string)=>void;
}) {
  const labels=courseCopy[language];
  const [state,setState]=useState<'idle'|'loading'|'unavailable'|'error'>('idle');
  const pending=useRef<AbortController|null>(null);
  const progress=course.progress;
  const inProgress=progress&&progress.visited.length>0&&progress.visited.length<progress.total;
  useEffect(()=>()=>pending.current?.abort(),[]);

  async function open() {
    if(pending.current)return;
    const controller=new AbortController();pending.current=controller;setState('loading');
    try {
      const entry=await fetchSavedCourseRoute(course,owner,space,controller.signal);
      if(controller.signal.aborted)return;
      if(entry){setState('idle');onMap(entry,course.day);}
      else setState('unavailable');
    } catch {if(!controller.signal.aborted)setState('error');}
    finally {pending.current=null;}
  }

  return <>
    <button type="button" className="secondary moa-guide-trip-map" disabled={state==='loading'} aria-busy={state==='loading'} onClick={()=>void open()}>
      <Route size={19} aria-hidden="true"/><span><strong>{inProgress?courseProgressCopy[language].resume:labels.map}</strong>
        <small className="moa-guide-next-trip"><time dateTime={course.day}>{courseDayLabel(course.day,language)}</time> · {course.title}</small></span>
    </button>
    {(state==='unavailable'||state==='error')&&<p className="inline-error" role="status">{state==='unavailable'?labels.unavailable:labels.error}</p>}
  </>;
}
