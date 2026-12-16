import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {Search,X} from 'lucide-react';
import {COURSE_NOTE_LIMIT,fetchSavedCourseRoute,upcomingSavedCourses,useLocalCourseDay,type CourseItinerary,type DiaryMapEntry,type SavedCourse} from './savedCourses';
import type {TravelLanguage} from './travelPreferences';
import {courseDayLabel,courseVisitCopy} from './courseVisitCopy';
import {courseProgressCopy} from './courseProgressCopy';
import {downloadCourseCalendar} from './courseCalendar';
const SavedCourseStopsEditor=lazy(()=>import('./SavedCourseStopsEditor'));

export const courseCopy={
  ko:{list:'저장한 여행 코스',save:'내 일정에 담기',saved:'저장한 코스 보기',empty:'공개 여행 일기에서 마음에 드는 코스를 저장해 보세요.',map:'코스 지도 보기',day:'여행 예정일',note:'나만의 메모',edit:'일정 편집',update:'저장',cancel:'취소',remove:'저장 해제',unavailable:'코스가 비공개이거나 방문 장소를 볼 수 없어요.',error:'코스를 불러오지 못했어요. 다시 시도해 주세요.',editStops:'방문 장소 편집',writeError:'이 기기에 저장하지 못했어요.'},
  en:{list:'Saved trips',save:'Add to my trips',saved:'View saved routes',empty:'Save a route from a public travel diary.',map:'View route on map',day:'Planned date',note:'Private note',edit:'Edit plan',update:'Save',cancel:'Cancel',remove:'Remove',unavailable:'This route is private or has no visible stops.',error:'Could not load the route. Try again.',editStops:'Edit stops',writeError:'Could not save on this device.'},
  ja:{list:'保存した旅行ルート',save:'自分の予定に追加',saved:'保存したルートを見る',empty:'公開された旅日記からルートを保存できます。',map:'地図でルートを見る',day:'旅行予定日',note:'自分用メモ',edit:'予定を編集',update:'保存',cancel:'キャンセル',remove:'保存を解除',unavailable:'ルートが非公開か、訪問先を表示できません。',error:'ルートを読み込めませんでした。',editStops:'訪問先を編集',writeError:'端末に保存できませんでした。'},
  'zh-Hans':{list:'已收藏的旅行路线',save:'加入我的行程',saved:'查看已收藏的路线',empty:'可以在公开旅行日记中收藏喜欢的路线。',map:'在地图上查看路线',day:'计划日期',note:'私人笔记',edit:'编辑行程',update:'保存',cancel:'取消',remove:'取消收藏',unavailable:'路线未公开或没有可见地点。',error:'无法加载路线，请重试。',editStops:'编辑到访地点',writeError:'无法保存到此设备。'},
  'zh-Hant':{list:'已收藏的旅行路線',save:'加入我的行程',saved:'查看已收藏的路線',empty:'可以在公開旅行日記中收藏喜歡的路線。',map:'在地圖上查看路線',day:'計畫日期',note:'私人筆記',edit:'編輯行程',update:'儲存',cancel:'取消',remove:'取消收藏',unavailable:'路線未公開或沒有可見地點。',error:'無法載入路線，請重試。',editStops:'編輯造訪地點',writeError:'無法儲存到此裝置。'},
} satisfies Record<TravelLanguage,Record<string,string>>;

export type SavedCourseFilter='all'|'scheduled'|'past'|'undated';
const dateFilters={
  ko:{label:'일정 날짜 필터',all:'전체',scheduled:'다가오는 일정',undated:'날짜 미정',past:'지난 일정',noPast:'지난 여행 일정이 없어요.',noScheduled:'다가오는 여행 일정이 없어요.',noUndated:'날짜를 정하지 않은 코스가 없어요.'},
  en:{label:'Filter trips by date',all:'All',scheduled:'Upcoming',undated:'No date',past:'Past trips',noPast:'There are no past trips.',noScheduled:'There are no upcoming trips.',noUndated:'All saved trips have a date.'},
  ja:{label:'旅行日の絞り込み',all:'すべて',scheduled:'今後の予定',undated:'日付未定',past:'過去の予定',noPast:'過去の旅行予定はありません。',noScheduled:'今後の旅行予定はありません。',noUndated:'日付未定のルートはありません。'},
  'zh-Hans':{label:'按日期筛选行程',all:'全部',scheduled:'即将出发',undated:'日期待定',past:'过去的行程',noPast:'没有过去的行程。',noScheduled:'暂无即将出发的行程。',noUndated:'没有日期待定的路线。'},
  'zh-Hant':{label:'依日期篩選行程',all:'全部',scheduled:'即將出發',undated:'日期待定',past:'過往行程',noPast:'沒有過往行程。',noScheduled:'目前沒有即將出發的行程。',noUndated:'沒有日期待定的路線。'},
} satisfies Record<TravelLanguage,Record<string,string>>;
const tripSearchCopy={
  ko:{hint:'코스 이름이나 내 메모 검색',clear:'일정 검색어 지우기',empty:'검색 조건에 맞는 일정이 없어요.'},
  en:{hint:'Search route names or notes',clear:'Clear trip search',empty:'No trips match your search.'},
  ja:{hint:'ルート名や自分のメモを検索',clear:'旅行の検索語を消す',empty:'検索条件に合う予定がありません。'},
  'zh-Hans':{hint:'搜索路线名称或个人笔记',clear:'清除行程搜索',empty:'没有符合搜索条件的行程。'},
  'zh-Hant':{hint:'搜尋路線名稱或個人筆記',clear:'清除行程搜尋',empty:'沒有符合搜尋條件的行程。'},
} satisfies Record<TravelLanguage,Record<string,string>>;
const calendarCopy={
  ko:'캘린더 파일 받기',
  en:'Download calendar file',
  ja:'カレンダーファイルを取得',
  'zh-Hans':'下载日历文件',
  'zh-Hant':'下載行事曆檔案',
} satisfies Record<TravelLanguage,string>;
const removeCopy={
  ko:'이 코스를 저장 해제할까요? 예정일, 메모, 방문 체크도 함께 지워져요.',
  en:'Remove this trip? Its planned date, notes and visit progress will be deleted too.',
  ja:'このルートの保存を解除しますか？予定日、メモ、訪問記録も削除されます。',
  'zh-Hans':'取消收藏此行程？计划日期、笔记和到访记录也会被删除。',
  'zh-Hant':'取消收藏此行程？計畫日期、筆記和造訪紀錄也會被刪除。',
} satisfies Record<TravelLanguage,string>;

export default function SavedCoursesPanel({courses,filter,onFilter,query,onQuery,onChange,onMap,onVisit,owner,space,language}:{
  courses:SavedCourse[];onChange:(course:SavedCourse,remove?:boolean)=>boolean;onMap:(entry:DiaryMapEntry,day:string)=>void;
  filter:SavedCourseFilter;onFilter:(value:SavedCourseFilter)=>void;
  query:string;onQuery:(value:string)=>void;
  onVisit:(id:string)=>void;owner:string;space:string|null;language:TravelLanguage;
}) {
  const copy=courseCopy[language];
  const filters=dateFilters[language];
  const searchCopy=tripSearchCopy[language];
  const progressCopy=courseProgressCopy[language];
  const today=useLocalCourseDay();
  const [editing,setEditing]=useState<SavedCourse|null>(null);
  const [editingStops,setEditingStops]=useState<DiaryMapEntry|null>(null);
  const [draftStops,setDraftStops]=useState<CourseItinerary|null>(null);
  const [loading,setLoading]=useState<string|null>(null);
  const [message,setMessage]=useState<{id:string;text:string}|null>(null);
  const pending=useRef<AbortController|null>(null);
  const searchInput=useRef<HTMLInputElement>(null);
  const courseList=useRef<HTMLDivElement>(null);
  const removeTrigger=useRef<HTMLButtonElement>(null);
  const removeCancel=useRef<HTMLButtonElement>(null);
  const [removing,setRemoving]=useState<string|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  useEffect(()=>{if(removing)removeCancel.current?.focus();},[removing]);
  const upcoming=upcomingSavedCourses(courses,today);
  const undated=courses.filter(course=>!course.day);
  const past=courses.filter(course=>course.day&&course.day<today).sort((a,b)=>b.day.localeCompare(a.day));
  const dated={all:[...upcoming,...undated,...past],scheduled:upcoming,past,undated}[filter];
  const emptyFilter={all:copy.empty,scheduled:filters.noScheduled,past:filters.noPast,undated:filters.noUndated}[filter];
  const normalize=(text:string)=>text.normalize('NFKC').toLocaleLowerCase(language);
  const words=normalize(query).trim().split(/\s+/).filter(Boolean);
  const listed=words.length?dated.filter(course=>{
    const fields=[course.title,course.note].map(value=>normalize(value).replace(/\s+/g,''));
    return words.every(word=>fields.some(value=>value.includes(word)));
  }):dated;

  async function loadCourse(course:SavedCourse,mode:'map'|'edit') {
    setRemoving(null);
    pending.current?.abort();
    const controller=new AbortController();pending.current=controller;
    setLoading(course.id);setMessage(null);
    try {
      const route=await fetchSavedCourseRoute(mode==='map'?course:{...course,itinerary:undefined},owner,space,controller.signal);
      if(controller.signal.aborted)return;
      if(route) {
        if(mode==='map')onMap(route,course.day);
        else setEditingStops(route);
      }
      else setMessage({id:course.id,text:copy.unavailable});
    } catch {
      if(!controller.signal.aborted)setMessage({id:course.id,text:copy.error});
    } finally {
      if(!controller.signal.aborted)setLoading(null);
    }
  }

  function finishEditing() {
    pending.current?.abort();
    setLoading(null);
    setEditing(null);
    setEditingStops(null);
    setDraftStops(null);
    setMessage(null);
  }

  function cancelRemoval() {
    setRemoving(null);
    removeTrigger.current?.focus();
  }

  return <div ref={courseList} id="saved-course-list" className="saved-courses" lang={language} tabIndex={-1}>
      <small className="saved-course-device">{progressCopy.device}</small>
      {!!courses.length&&<div className="saved-course-search" role="search" aria-label={searchCopy.hint}>
        <Search size={18} aria-hidden="true"/><input ref={searchInput} type="search" maxLength={120} aria-label={searchCopy.hint} placeholder={searchCopy.hint}
          disabled={editing!==null||loading!==null} value={query} onChange={event=>{setRemoving(null);setMessage(null);onQuery(event.target.value);}}/>
        {query&&<button type="button" className="icon-button" aria-label={searchCopy.clear} disabled={editing!==null||loading!==null}
          onClick={()=>{setRemoving(null);setMessage(null);onQuery('');searchInput.current?.focus();}}><X size={18} aria-hidden="true"/></button>}
      </div>}
      {!!courses.length&&<div className="saved-course-filters" role="group" aria-label={filters.label}>
        {(['all','scheduled','past','undated'] as const).map(choice=><button key={choice} type="button" className="secondary" aria-pressed={filter===choice}
          disabled={editing!==null||loading!==null} onClick={()=>{setRemoving(null);setMessage(null);onFilter(choice);}}>{filters[choice]}</button>)}
      </div>}
      {!courses.length&&<p>{copy.empty}</p>}
      {!!courses.length&&!listed.length&&<p role="status">{words.length?searchCopy.empty:emptyFilter}</p>}
      <ul>{listed.map(course=><li key={course.id}>
        <h3>{course.title}</h3>
        {course.progress&&<p className="saved-course-progress">
          {progressCopy.count(course.progress.visited.length.toLocaleString(language),course.progress.total.toLocaleString(language))}
          {course.progress.visited.length===course.progress.total&&<strong>{progressCopy.done}</strong>}
        </p>}
        {editing?.id===course.id?<form onSubmit={event=>{event.preventDefault();if(onChange({...editing,itinerary:draftStops??undefined}))finishEditing();}}>
          <label>{copy.day}<input type="date" min="0001-01-01" max="9999-12-31" value={editing.day} onChange={event=>setEditing({...editing,day:event.target.value})}/></label>
          <label>{copy.note}<textarea rows={2} maxLength={COURSE_NOTE_LIMIT} value={editing.note} onChange={event=>setEditing({...editing,note:event.target.value})}/></label>
          {editingStops?.id!==course.id&&<div className="saved-course-actions">
            <button className="secondary" type="button" disabled={loading===course.id} aria-busy={loading===course.id}
              onClick={()=>void loadCourse(course,'edit')}>{copy.editStops}</button>
          </div>}
          {editingStops?.id===course.id&&<Suspense fallback={<p role="status">{copy.editStops}…</p>}>
            <SavedCourseStopsEditor source={editingStops.stops} itinerary={draftStops??editing.itinerary} language={language} onChange={setDraftStops}/>
          </Suspense>}
          <div className="saved-course-actions"><button className="primary" type="submit">{copy.update}</button><button className="text-button" type="button" onClick={finishEditing}>{copy.cancel}</button></div>
        </form>:<>
          {course.day&&<p>{copy.day} <time dateTime={course.day}>{courseDayLabel(course.day,language)}</time></p>}
          {course.note&&<p className="saved-course-note">{course.note}</p>}
          <div className="saved-course-actions">
            <button type="button" className="secondary" disabled={loading!==null} aria-busy={loading===course.id} onClick={()=>void loadCourse(course,'map')}>
              {course.progress&&course.progress.visited.length>0&&course.progress.visited.length<course.progress.total?progressCopy.resume:copy.map}
            </button>
            {course.day&&<button type="button" className="text-button saved-course-calendar" onClick={()=>downloadCourseCalendar(course)}>{calendarCopy[language]}</button>}
            <button type="button" className="text-button" disabled={loading!==null} onClick={()=>{setRemoving(null);onVisit(course.id);}}>{courseVisitCopy[language].visit}</button>
            <button type="button" className="text-button" disabled={loading!==null} onClick={()=>{setRemoving(null);finishEditing();setEditing(course);}}>{copy.edit}</button>
            <button type="button" className="text-button" aria-expanded={removing===course.id} disabled={loading!==null||editing!==null}
              onClick={event=>{removeTrigger.current=event.currentTarget;setRemoving(course.id);}}>{copy.remove}</button>
          </div>
          {removing===course.id&&<div className="saved-course-remove" role="group" aria-labelledby={`remove-${course.id}`}
            onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();cancelRemoval();}}}>
            <p id={`remove-${course.id}`}>{removeCopy[language]}</p>
            <div className="saved-course-actions">
              <button ref={removeCancel} type="button" className="secondary" onClick={cancelRemoval}>{copy.cancel}</button>
              <button type="button" className="text-button" onClick={()=>{
                if(!onChange(course,true))return;
                setRemoving(null);
                setMessage(null);
                courseList.current?.focus();
              }}>{copy.remove}</button>
            </div>
          </div>}
        </>}
        {message?.id===course.id&&<p className="inline-error" role="status">{message.text}</p>}
      </li>)}</ul>
  </div>;
}
