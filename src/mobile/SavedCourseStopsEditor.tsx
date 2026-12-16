import {useEffect,useId,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Clock3,MapPin,Plus,Search,X} from 'lucide-react';
import {searchCatalogPlaces} from './catalogPlaceSearch';
import {COURSE_NOTE_LIMIT,MAX_PERSONAL_STOPS,orderedCourseStops,type CourseItinerary,type CourseStopPlan,type PersonalCourseStop} from './savedCourses';
import {courseStopPlanCopy} from './courseStopPlanCopy';
import {placeCategory,type StoryPlace} from './travelPlaces';
import type {DiaryStop} from './travelDiary';
import type {TravelLanguage} from './travelPreferences';
import './saved-course-editor.css';

const courseStopEditCopy={
  ko:{heading:'방문 장소 편집',count:'내가 추가한 장소',private:'이 기기의 내 일정에 저장돼요.',added:'내가 추가',original:'코스에 있던 장소',add:'장소 추가',search:'장소 이름 또는 주소',find:'검색',
    close:'검색 닫기',up:'위로 이동',down:'아래로 이동',remove:'내 일정에서 빼기',loading:'장소를 찾고 있어요.',noMatch:'일치하는 장소가 없어요.',error:'검색에 실패했어요. 다시 시도해 주세요.',duplicate:'이미 담은 장소'},
  en:{heading:'Edit stops',count:'Your added stops',private:'Saved in your trip on this device.',added:'Added by you',original:'From the original route',add:'Add a place',search:'Place name or address',find:'Search',
    close:'Close search',up:'Move up',down:'Move down',remove:'Remove from my trip',loading:'Searching…',noMatch:'No matching places.',error:'Search failed. Try again.',duplicate:'Already in this trip'},
  ja:{heading:'訪問先を編集',count:'追加した場所',private:'この端末の自分の予定に保存します。',added:'自分で追加',original:'元のルートの場所',add:'場所を追加',search:'場所の名前または住所',find:'検索',
    close:'検索を閉じる',up:'上に移動',down:'下に移動',remove:'自分の予定から外す',loading:'検索中…',noMatch:'該当する場所がありません。',error:'検索に失敗しました。もう一度お試しください。',duplicate:'追加済み'},
  'zh-Hans':{heading:'编辑到访地点',count:'你新增的地点',private:'保存在此设备上的个人行程。',added:'你已添加',original:'原路线地点',add:'添加地点',search:'地点名称或地址',find:'搜索',
    close:'关闭搜索',up:'向上移动',down:'向下移动',remove:'从我的行程移除',loading:'正在搜索…',noMatch:'没有匹配的地点。',error:'搜索失败，请重试。',duplicate:'已在行程中'},
  'zh-Hant':{heading:'編輯造訪地點',count:'你新增的地點',private:'儲存在此裝置的個人行程。',added:'你已新增',original:'原路線地點',add:'新增地點',search:'地點名稱或地址',find:'搜尋',
    close:'關閉搜尋',up:'向上移動',down:'向下移動',remove:'從我的行程移除',loading:'正在搜尋…',noMatch:'沒有符合的地點。',error:'搜尋失敗，請重試。',duplicate:'已在行程中'},
} satisfies Record<TravelLanguage,Record<string,string>>;

export default function SavedCourseStopsEditor({source,itinerary,onChange,language}:{
  source:DiaryStop[];itinerary?:CourseItinerary;onChange:(itinerary:CourseItinerary)=>void;language:TravelLanguage;
}) {
  const labels=courseStopEditCopy[language];
  const planCopy=courseStopPlanCopy[language];
  const searchId=useId();
  const [editingPlan,setEditingPlan]=useState<number|null>(null);
  const [searchOpen,setSearchOpen]=useState(false);
  const [term,setTerm]=useState('');
  const [results,setResults]=useState<{status:'empty'|'loading'|'error'|'ready';places:StoryPlace[]}>({status:'empty',places:[]});
  const request=useRef<AbortController|null>(null);
  const nextPosition=useRef(Date.now());
  const searchToggle=useRef<HTMLButtonElement>(null);
  const added=itinerary?.added??[];
  const stops=orderedCourseStops(source,itinerary);
  useEffect(()=>()=>request.current?.abort(),[]);

  async function search() {
    const query=term.trim();
    if(!query||results.status==='loading')return;
    request.current?.abort();
    const pending=new AbortController();
    request.current=pending;
    setResults({status:'loading',places:[]});
    try {
      const places=await searchCatalogPlaces(query,AbortSignal.any([pending.signal,AbortSignal.timeout(10000)]));
      if(!pending.signal.aborted)setResults({status:'ready',places});
    } catch {
      if(!pending.signal.aborted)setResults({status:'error',places:[]});
    }
  }
  function closeSearch() {
    request.current?.abort();
    setSearchOpen(false);
    setTerm('');
    setResults({status:'empty',places:[]});
    requestAnimationFrame(()=>searchToggle.current?.focus({preventScroll:true}));
  }
  function isListed(place:StoryPlace) {
    return stops.some(stop=>stop.lat!==null&&stop.lng!==null&&Math.abs(stop.lat-place.lat)<.000015&&Math.abs(stop.lng-place.lng)<.000015);
  }
  function add(place:StoryPlace) {
    if(isListed(place)||added.length>=MAX_PERSONAL_STOPS)return;
    const position=Math.max(Date.now(),nextPosition.current,...added.map(stop=>stop.position))+1;
    nextPosition.current=position;
    const category=placeCategory(place);
    const item:PersonalCourseStop={position,title:place.name.slice(0,160),lat:place.lat,lng:place.lng,
      category:category==='음식점'||category==='카페·찻집'?'맛집':category==='사진 명소'?'사진':'여행',address:(place.address||place.cityName)?.slice(0,240),
      country:place.country?.slice(0,60)};
    onChange({...itinerary,added:[...added,item],order:[...stops.map(stop=>stop.position),item.position]});
    closeSearch();
  }
  function move(index:number,direction:-1|1) {
    const order=stops.map(stop=>stop.position);
    const to=index+direction;
    if(to<0||to>=order.length)return;
    [order[index],order[to]]=[order[to],order[index]];
    onChange({...itinerary,added,order});
  }
  function changePlan(next:CourseStopPlan) {
    const stopPlans=itinerary?.stopPlans?.filter(stop=>stop.position!==next.position)??[];
    if(next.arrival||next.note)stopPlans.push(next);
    onChange({added,order:stops.map(stop=>stop.position),stopPlans});
  }

  return <section className="course-stops-editor" aria-label={labels.heading}>
    <p className="muted">{labels.private} <span>{labels.count} {added.length}/{MAX_PERSONAL_STOPS}</span></p>
    <ol className="course-plan-stops">
      {stops.map((stop,index)=>{
        const personal=added.some(item=>item.position===stop.position);
        const plan=itinerary?.stopPlans?.find(item=>item.position===stop.position)??{position:stop.position,arrival:'',note:''};
        const showPlan=editingPlan===stop.position;
        return <li key={stop.position}>
          <span className="course-plan-index" aria-hidden="true">{index+1}</span>
          <div className="course-plan-place"><strong>{stop.title}</strong><small>{personal?labels.added:labels.original}</small>
            <button type="button" className="text-button course-stop-plan-toggle" aria-label={`${stop.title} · ${planCopy.edit}`} aria-expanded={showPlan}
              onClick={()=>setEditingPlan(showPlan?null:stop.position)}><Clock3 size={16} aria-hidden="true"/>
              {plan.arrival?<time dateTime={plan.arrival}>{plan.arrival}</time>:planCopy.edit}</button>
          </div>
          <div className="course-plan-stop-actions">
            <button type="button" className="icon-button" disabled={index===0} aria-label={`${stop.title} · ${labels.up}`} onClick={()=>move(index,-1)}><ArrowUp size={17}/></button>
            <button type="button" className="icon-button" disabled={index===stops.length-1} aria-label={`${stop.title} · ${labels.down}`} onClick={()=>move(index,1)}><ArrowDown size={17}/></button>
            {personal&&<button type="button" className="icon-button" aria-label={`${stop.title} · ${labels.remove}`} onClick={()=>{
              onChange({added:added.filter(item=>item.position!==stop.position),order:stops.map(item=>item.position).filter(position=>position!==stop.position),
                stopPlans:itinerary?.stopPlans?.filter(item=>item.position!==stop.position)});
              if(showPlan)setEditingPlan(null);
              requestAnimationFrame(()=>searchToggle.current?.focus({preventScroll:true}));
            }}><X size={17}/></button>}
          </div>
          {showPlan&&<div className="course-stop-plan-editor">
            <label>{planCopy.arrival}<input type="time" value={plan.arrival} onChange={event=>changePlan({...plan,arrival:event.target.value})}/></label>
            <label>{planCopy.note}<textarea rows={2} maxLength={COURSE_NOTE_LIMIT} placeholder={planCopy.example} value={plan.note}
              onChange={event=>changePlan({...plan,note:event.target.value})}/></label>
          </div>}
        </li>;
      })}
    </ol>
    <button ref={searchToggle} className="secondary course-add-stop" type="button" aria-expanded={searchOpen}
      disabled={!searchOpen&&added.length>=MAX_PERSONAL_STOPS} onClick={()=>searchOpen?closeSearch():setSearchOpen(true)}>{searchOpen?<X size={17}/>:<Plus size={17}/>}
      {searchOpen?labels.close:labels.add}</button>
    {searchOpen&&<div className="course-place-search">
      <label htmlFor={searchId}>{labels.search}</label>
      <input id={searchId} type="search" autoFocus maxLength={80} value={term} onChange={event=>{
        request.current?.abort();setTerm(event.target.value);setResults({status:'empty',places:[]});
      }} onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing){event.preventDefault();void search();}}}/>
      <button type="button" className="secondary" aria-label={labels.find} disabled={!term.trim()||results.status==='loading'} onClick={()=>void search()}><Search size={18}/></button>
      {results.status==='loading'&&<p role="status">{labels.loading}</p>}
      {results.status==='error'&&<p role="status">{labels.error}</p>}
      {results.status==='ready'&&!results.places.length&&<p role="status">{labels.noMatch}</p>}
      {!!results.places.length&&<ul>
        {results.places.map(place=>{
          const listed=isListed(place);
          return <li key={place.id}><button type="button" disabled={listed} onClick={()=>add(place)}>
            <MapPin size={16} aria-hidden="true"/><span><strong>{place.name}</strong><small>{listed?labels.duplicate:place.address||place.cityName}</small></span>
          </button></li>;
        })}
      </ul>}
    </div>}
  </section>;
}
