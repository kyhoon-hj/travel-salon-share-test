import {useEffect,useRef,useState} from 'react';
import {Bell,ChevronRight,X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import type {BookingNotification,BookingNotificationsPage} from './businessRequestTypes';
import {lifecycleCopy} from './businessRequestLifecycleCopy';
import {businessRequestCopy} from './businessRequestCopy';
import type {TravelLanguage} from './travelPreferences';
import './booking-notifications.css';

const PATH='/api/v2/business-requests/notifications';
const POLL_MS=4000;
const copy={
  ko:{title:'예약 알림',unread:(n:number)=>`읽지 않은 알림 ${n}개`,booking:'새 예약 요청',question:'새 문의',open:'예약 보기',close:'닫기',more:'더 보기',empty:'아직 알림이 없어요.',loading:'알림을 불러오는 중…',error:'알림을 불러오지 못했어요.',retry:'다시 시도'},
  en:{title:'Booking notifications',unread:(n:number)=>`${n} unread`,booking:'New booking request',question:'New inquiry',open:'Open request',close:'Close',more:'Show more',empty:'No notifications yet.',loading:'Loading notifications…',error:'Could not load notifications.',retry:'Try again'},
  ja:{title:'予約のお知らせ',unread:(n:number)=>`未読 ${n} 件`,booking:'新しい予約リクエスト',question:'新しい問い合わせ',open:'予約を表示',close:'閉じる',more:'もっと見る',empty:'お知らせはありません。',loading:'お知らせを読み込み中…',error:'お知らせを読み込めませんでした。',retry:'再試行'},
  'zh-Hans':{title:'预订通知',unread:(n:number)=>`${n} 条未读`,booking:'新的预订申请',question:'新的咨询',open:'查看申请',close:'关闭',more:'查看更多',empty:'暂无通知。',loading:'正在加载通知…',error:'无法加载通知。',retry:'重试'},
  'zh-Hant':{title:'預訂通知',unread:(n:number)=>`${n} 則未讀`,booking:'新的預訂申請',question:'新的洽詢',open:'查看申請',close:'關閉',more:'查看更多',empty:'目前沒有通知。',loading:'正在載入通知…',error:'無法載入通知。',retry:'重試'},
} as const;

function headline(row:BookingNotification,language:TravelLanguage){
  if(row.action==='created'&&row.role==='owner')return row.kind==='booking'?copy[language].booking:copy[language].question;
  if(row.action==='expired')return businessRequestCopy[language].statuses.expired;
  if(row.action==='cancel')return businessRequestCopy[language].statuses.cancelled;
  return lifecycleCopy[language].events[row.action];
}

export function useBookingNotifications(ownerKey:string,space:string|null){
  const [items,setItems]=useState<BookingNotification[]>([]),[unread,setUnread]=useState(0);
  const [nextBefore,setNextBefore]=useState<number|null>(null),[ready,setReady]=useState(false),[error,setError]=useState(false);
  const [reading,setReading]=useState(false),[moreBusy,setMoreBusy]=useState(false),[preview,setPreview]=useState<BookingNotification|null>(null);
  const poll=useRef<AbortController|null>(null),more=useRef<AbortController|null>(null),write=useRef<AbortController|null>(null);
  const seen=useRef<number|null>(null),previewTimer=useRef<number|undefined>(undefined);
  const olderCursor=useRef<number|null|undefined>(undefined);
  const scopeHeaders={'X-Traveler-Key':ownerKey};

  async function refresh(){
    if(poll.current||write.current||document.hidden)return;
    const ctrl=new AbortController();poll.current=ctrl;
    try{
      const response=await apiFetch(PATH,{headers:scopeHeaders,signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(10000)])},space);
      if(!response.ok)throw Error();
      const page:BookingNotificationsPage=await response.json();
      if(ctrl.signal.aborted)return;
      const newest=page.notifications[0]?.id??0;
      if(seen.current!==null&&newest>seen.current){
        const next=page.notifications.find(item=>item.id>seen.current!&&!item.readAt);
        if(next){setPreview(next);clearTimeout(previewTimer.current);previewTimer.current=window.setTimeout(()=>setPreview(null),8000);}
      }
      const oldest=page.notifications.at(-1)?.id;
      const missedPage=seen.current!==null&&oldest!==undefined&&oldest>seen.current;
      if(missedPage){olderCursor.current=undefined;more.current?.abort();more.current=null;setMoreBusy(false);}
      seen.current=Math.max(seen.current??0,newest);
      setItems(current=>oldest===undefined||missedPage?page.notifications:[...page.notifications,...current.filter(item=>item.id<oldest)]);
      setNextBefore(olderCursor.current===undefined?page.nextBefore:olderCursor.current);
      setUnread(page.unread);setReady(true);setError(false);
    }catch{if(!ctrl.signal.aborted)setError(true);}
    finally{if(poll.current===ctrl)poll.current=null;}
  }
  useEffect(()=>{
    seen.current=null;olderCursor.current=undefined;setItems([]);setUnread(0);setNextBefore(null);setReady(false);setError(false);setPreview(null);setReading(false);setMoreBusy(false);
    void refresh();
    const tick=()=>void refresh();
    const timer=window.setInterval(tick,POLL_MS);
    window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);
    return()=>{
      poll.current?.abort();more.current?.abort();write.current?.abort();poll.current=more.current=write.current=null;
      clearInterval(timer);clearTimeout(previewTimer.current);window.removeEventListener('focus',tick);document.removeEventListener('visibilitychange',tick);
    };
  },[ownerKey,space]);

  async function loadMore(){
    if(!nextBefore||more.current||write.current)return;
    const ctrl=new AbortController();more.current=ctrl;setMoreBusy(true);
    try{
      const response=await apiFetch(PATH+'?before='+nextBefore,{headers:scopeHeaders,signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(10000)])},space);
      if(!response.ok)throw Error();
      const page:BookingNotificationsPage=await response.json();
      if(ctrl.signal.aborted)return;
      setItems(current=>[...current,...page.notifications.filter(item=>!current.some(row=>row.id===item.id))]);
      olderCursor.current=page.nextBefore;setNextBefore(page.nextBefore);setError(false);
    }catch{if(!ctrl.signal.aborted)setError(true);}
    finally{if(more.current===ctrl)more.current=null;if(!ctrl.signal.aborted)setMoreBusy(false);}
  }
  async function read(id:number){
    if(write.current)return null;
    poll.current?.abort();
    const ctrl=new AbortController();write.current=ctrl;setReading(true);
    try{
      const response=await apiFetch(PATH+'/'+id+'/read',{method:'PUT',headers:scopeHeaders,signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(10000)])},space);
      if(!response.ok)throw Error();
      const result:{notification:BookingNotification;unread:number}=await response.json();
      if(ctrl.signal.aborted)return null;
      setItems(current=>current.map(item=>item.id===id?result.notification:item));setUnread(result.unread);
      setError(false);setPreview(current=>current?.id===id?null:current);
      return result.notification;
    }catch{if(!ctrl.signal.aborted)setError(true);return null;}
    finally{if(write.current===ctrl)write.current=null;if(!ctrl.signal.aborted)setReading(false);}
  }
  return {items,unread,nextBefore,ready,error,reading,moreBusy,preview,refresh,loadMore,read,dismiss:()=>setPreview(null)};
}

type Feed=ReturnType<typeof useBookingNotifications>;
export function BookingBell({language,unread,onClick,className=''}:{language:TravelLanguage;unread:number;onClick:()=>void;className?:string}){
  const text=copy[language];
  return <button type="button" className={'booking-bell '+className} aria-label={unread?text.title+' · '+text.unread(unread):text.title} onClick={onClick}>
    <Bell size={20} aria-hidden="true"/>{unread>0&&<span className="booking-unread" aria-hidden="true">{unread>99?'99+':unread}</span>}
  </button>;
}

export function BookingNotificationSheet({feed,language,onOpen,onClose}:{feed:Feed;language:TravelLanguage;onOpen:(item:BookingNotification)=>void;onClose:()=>void}){
  const text=copy[language];
  return <div className="sheet-backdrop booking-notification-backdrop"><section className="sheet booking-notification-sheet" role="dialog" aria-modal="true" aria-label={text.title} lang={language}>
    <header className="sheet-header"><div><h2>{text.title}</h2><small role="status">{text.unread(feed.unread)}</small></div><button type="button" className="icon-button" autoFocus disabled={feed.reading} aria-label={text.close} onClick={onClose}><X/></button></header>
    {feed.error&&<div className="inline-error" role="status">{text.error}<button type="button" className="text-button" onClick={()=>void feed.refresh()}>{text.retry}</button></div>}
    {!feed.ready&&!feed.error&&<p role="status">{text.loading}</p>}
    {feed.ready&&!feed.items.length&&<p className="booking-notification-empty">{text.empty}</p>}
    <ul className="booking-notification-list">{feed.items.map(item=><li key={item.id}>
      <button type="button" data-unread={!item.readAt} disabled={feed.reading} onClick={()=>onOpen(item)}>
        <span className="booking-notification-dot" aria-label={!item.readAt?text.unread(1):undefined}/>
        <span><strong>{headline(item,language)}</strong><small>{item.businessName}</small>
          <time dateTime={item.createdAt}>{new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}).format(new Date(item.createdAt))}</time></span>
        <ChevronRight size={17} aria-hidden="true"/>
      </button>
    </li>)}</ul>
    {feed.nextBefore&&<button type="button" className="secondary full" disabled={feed.moreBusy||feed.reading} onClick={()=>void feed.loadMore()}>{feed.moreBusy?text.loading:text.more}</button>}
  </section></div>;
}

export function BookingNotificationPreview({item,language,busy,onOpen,onClose}:{item:BookingNotification;language:TravelLanguage;busy:boolean;onOpen:()=>void;onClose:()=>void}){
  const text=copy[language];
  return <aside className="booking-notification-preview" lang={language}>
    <button type="button" className="booking-notification-open" disabled={busy} aria-label={text.open+' · '+headline(item,language)} onClick={onOpen}>
      <Bell size={19} aria-hidden="true"/><span aria-live="polite"><strong>{headline(item,language)}</strong><small>{item.businessName}</small></span><ChevronRight size={18} aria-hidden="true"/>
    </button>
    <button type="button" className="booking-notification-dismiss" aria-label={text.close} onClick={onClose}><X size={18}/></button>
  </aside>;
}
