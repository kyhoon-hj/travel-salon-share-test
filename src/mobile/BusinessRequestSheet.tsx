import {useEffect,useRef,useState,type FormEvent} from 'react';
import {CalendarDays,Check,ChevronLeft,ChevronRight,RefreshCw,Send,X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import type {ContentLanguage,DiaryCommentTranslation} from './contentTranslation';
import type {BusinessKind,PlaceBusiness} from './businessTypes';
import {businessRequestCopy} from './businessRequestCopy';
import {deadlineHint,lifecycleCopy} from './businessRequestLifecycleCopy';
import type {BusinessRequest,RequestAction,RequestKind,VisitRequest} from './businessRequestTypes';
import {TranslationControl,TranslationCredit,useDiaryTranslation} from './DiaryTranslation';
import type {TravelLanguage} from './travelPreferences';

export type RequestSheetMode={role:'traveler'|'owner';requestId?:string;notificationId?:number}|{venue:PlaceBusiness;name:string;startKind?:RequestKind};
type Words=typeof businessRequestCopy.ko;
const root='/api/v2/business-requests';
const blankVisit:VisitRequest={arrival:'',departure:'',party:2};
const POLL_INTERVAL=4000;

class RequestFailure extends Error {}

function localDate(value:string,language:TravelLanguage) {
  const dayOnly=value.length===10;
  return new Intl.DateTimeFormat(language,{dateStyle:'medium',...(dayOnly?{}:{timeStyle:'short'}),timeZone:'UTC'})
    .format(new Date(value+(dayOnly?'T00:00:00Z':':00Z')));
}

function VisitSummary({visit,timezone,language,title}: {visit:VisitRequest;timezone:string;language:TravelLanguage;title:string}) {
  const labels=businessRequestCopy[language];
  return <section className="request-visit-summary">
    <strong><CalendarDays size={17}/>{title}</strong>
    <p>{localDate(visit.arrival,language)}{visit.departure&&<> – {localDate(visit.departure,language)}</>}</p>
    <small>{timezone} · {labels.guestCount} {visit.party.toLocaleString(language)}{visit.option&&<> · {visit.option}</>}</small>
  </section>;
}

function VisitFields({visit,onChange,kind,labels,timezone,venue,alternate=false}: {
  visit:VisitRequest;onChange:(value:VisitRequest)=>void;kind:BusinessKind;labels:Words;timezone:string;venue?:PlaceBusiness;alternate?:boolean;
}) {
  const lodging=kind==='숙소';
  const options=venue&&['숙소','행사','체험'].includes(kind)?[...new Set(venue.details?.items.map(item=>item.name)??[])]:[];
  return <div className="request-visit-fields">
    <label>{lodging?labels.checkIn:labels.visit}<input required type={lodging?'date':'datetime-local'} value={visit.arrival}
      min={kind==='행사'?venue?.details?.eventStart:undefined} max={kind==='행사'?venue?.details?.eventEnd:undefined}
      onChange={event=>onChange({...visit,arrival:event.target.value})}/><small>{timezone}</small></label>
    {lodging&&<label>{labels.checkOut}<input required type="date" value={visit.departure??''} min={visit.arrival||undefined}
      onChange={event=>onChange({...visit,departure:event.target.value})}/></label>}
    {!alternate&&<label>{labels.guestCount}<input required type="number" inputMode="numeric" min={1} max={1000}
      value={Number.isFinite(visit.party)?visit.party:''} onChange={event=>onChange({...visit,party:event.target.valueAsNumber})}/></label>}
    {!!options.length&&<label>{labels.option}<select value={visit.option??''} onChange={event=>onChange({...visit,option:event.target.value||undefined})}>
      <option value="">{labels.noOption}</option>{options.map(name=><option key={name}>{name}</option>)}</select></label>}
  </div>;
}

function RequestMessage({entry,owner,keyValue,space,language,target}: {
  entry:BusinessRequest;owner:boolean;keyValue:string;space:string|null;language:TravelLanguage;target:ContentLanguage;
}) {
  const labels=businessRequestCopy[language];
  const translated=useDiaryTranslation<DiaryCommentTranslation>({url:root+'/'+entry.id,owner:keyValue,space,target});
  const incoming=owner?entry.message:entry.reply;
  const display=(value:string,translatable:boolean)=>translatable&&translated.result?
    <p lang={target}>{translated.result.body}</p>:<p>{value}</p>;
  const translate=<>
    <TranslationControl language={language} busy={translated.status==='working'} active={!!translated.result}
      error={translated.status==='error'} unchanged={translated.unchanged} onClick={()=>void translated.toggle()}/>
    {translated.result&&<TranslationCredit language={language} models={translated.result.models}/>}
  </>;
  return <>
    {entry.message&&<section className="request-message"><h3>{labels.message}</h3>{display(entry.message,owner)}{owner&&incoming&&translate}</section>}
    {entry.reply&&<section className="request-message is-reply"><h3>{labels.reply}</h3>{display(entry.reply,!owner)}{!owner&&incoming&&translate}</section>}
  </>;
}

type Props={initial:RequestSheetMode;language:TravelLanguage;target:ContentLanguage;ownerKey:string;space:string|null;onClose:()=>void};
export default function BusinessRequestSheet({initial,language,target,ownerKey,space,onClose}:Props) {
  const labels=businessRequestCopy[language];
  const life=lifecycleCopy[language];
  const venue='venue' in initial?initial.venue:undefined;
  const venueName='name' in initial?initial.name:'';
  const directId='role' in initial?initial.requestId:undefined;
  const [view,setView]=useState<'compose'|'traveler'|'owner'>('role' in initial?initial.role:'compose');
  const [opening,setOpening]=useState(!!directId);
  const [rows,setRows]=useState<BusinessRequest[]>([]),[active,setActive]=useState<BusinessRequest|null>(null),[hasMore,setHasMore]=useState(false);
  const [loading,setLoading]=useState(view!=='compose'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [kind,setKind]=useState<RequestKind>('venue' in initial&&venue?.requestMode==='book'?initial.startKind??'question':'question'),[message,setMessage]=useState(''),[visit,setVisit]=useState<VisitRequest>(blankVisit);
  const [review,setReview]=useState(false),[sent,setSent]=useState<BusinessRequest|null>(null);
  const [reply,setReply]=useState(''),[proposal,setProposal]=useState<VisitRequest|null>(null),[confirmAction,setConfirmAction]=useState<'decline'|'cancel'|null>(null);
  const [editVisit,setEditVisit]=useState<VisitRequest|null>(null),[note,setNote]=useState('');
  const requestId=useRef(crypto.randomUUID()),loadAbort=useRef<AbortController|null>(null),writeAbort=useRef<AbortController|null>(null);
  const loadedCount=useRef(24);
  const sheet=useRef<HTMLElement>(null);
  const owner=view==='owner';

  async function api(path:string,init:RequestInit={},signal?:AbortSignal){
    const response=await apiFetch(root+path,{...init,headers:{'X-Traveler-Key':ownerKey,'Content-Type':'application/json'},
      signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)},space);
    const data=await response.json();
    if(!response.ok)throw new RequestFailure(typeof data.code==='string'?data.code:response.status===401?'login':'unavailable');
    return data;
  }
  const messageFor=(err:unknown)=>err instanceof RequestFailure?labels.errors[err.message]??labels.errors.unavailable:labels.errors.unavailable;
  function jump(){sheet.current?.scrollTo({top:0});}
  function select(entry:BusinessRequest|null){
    setActive(entry);setReply('');setProposal(null);setConfirmAction(null);setEditVisit(null);setNote('');setError('');jump();
  }
  async function load(append=false){
    if(view==='compose')return;
    loadAbort.current?.abort();
    const abort=new AbortController();loadAbort.current=abort;
    setLoading(true);setError('');
    try{
      const value=await api('?role='+view+'&offset='+(append?rows.length:0),{},abort.signal) as {requests:BusinessRequest[];hasMore:boolean};
      if(abort.signal.aborted)return;
      setRows(current=>{
        const next=append?[...new Map([...current,...value.requests].map(item=>[item.id,item])).values()]:value.requests;
        loadedCount.current=Math.max(24,next.length);return next;
      });
      setHasMore(value.hasMore);
    }catch(error){if(!abort.signal.aborted)setError(messageFor(error));}
    finally{if(loadAbort.current===abort)loadAbort.current=null;if(!abort.signal.aborted)setLoading(false);}
  }
  useEffect(()=>{
    if(view==='compose')return;
    if(directId){
      const abort=new AbortController();loadAbort.current=abort;setOpening(true);
      void (async()=>{
        try{
          const {request}=await api('/'+encodeURIComponent(directId),{},abort.signal) as {request:BusinessRequest};
          if(!abort.signal.aborted)select(request);
        }catch(error){if(!abort.signal.aborted)setError(messageFor(error));}
        finally{if(loadAbort.current===abort)loadAbort.current=null;if(!abort.signal.aborted){setOpening(false);setLoading(false);}}
      })();
    }else void load();
    return()=>loadAbort.current?.abort();
  },[view,directId,space,ownerKey]);
  useEffect(()=>()=>writeAbort.current?.abort(),[space,ownerKey]);
  const activeId=active?.id;
  useEffect(()=>{
    if(view==='compose'||busy||opening)return;
    const abort=new AbortController();
    let inFlight=false;
    async function synchronize(){
      if(inFlight||abort.signal.aborted||document.hidden||loadAbort.current)return;
      inFlight=true;
      try{
        if(activeId){
          const {request}=await api('/'+activeId,{},abort.signal) as {request:BusinessRequest};
          if(abort.signal.aborted)return;
          setActive(current=>current?.id===request.id&&(current.revision<request.revision||!current.history)?request:current);
          setRows(current=>current.map(row=>row.id===request.id&&row.revision<request.revision?request:row));
        }else{
          const limit=Math.min(120,loadedCount.current);
          const value=await api('?role='+view+'&limit='+limit,{},abort.signal) as {requests:BusinessRequest[];hasMore:boolean};
          if(abort.signal.aborted)return;
          setRows(current=>[...new Map([...value.requests,...current.slice(limit).filter(row=>!value.requests.some(entry=>entry.id===row.id))].map(row=>[row.id,row])).values()]);
          setHasMore(value.hasMore);
        }
      }catch{/* The next visible refresh can recover a temporary connection failure. */}
      finally{inFlight=false;}
    }
    if(activeId)void synchronize();
    const timer=window.setInterval(()=>void synchronize(),POLL_INTERVAL);
    const onFocus=()=>void synchronize();
    window.addEventListener('focus',onFocus);
    document.addEventListener('visibilitychange',onFocus);
    return()=>{abort.abort();clearInterval(timer);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus);};
  },[view,activeId,busy,opening,space,ownerKey]);
  useEffect(()=>{setProposal(null);setEditVisit(null);setConfirmAction(null);setNote('');},[active?.id,active?.revision]);

  async function create(event:FormEvent){
    event.preventDefault();
    if(!venue||busy)return;
    setError('');
    if(!review){
      if(kind==='question'&&!message.trim()){setError(labels.errors.message);return;}
      if(kind==='booking'&&visit.departure&&visit.departure<=visit.arrival){setError(labels.errors.date);return;}
      setReview(true);jump();return;
    }
    setBusy(true);
    const abort=new AbortController();writeAbort.current=abort;
    try{
      const value=await api('',{method:'POST',body:JSON.stringify({businessId:venue.id,kind,message,sourceLanguage:target,requestId:requestId.current,
        ...(kind==='booking'?{visit}:{} )})},abort.signal) as {request:BusinessRequest};
      if(!abort.signal.aborted){setSent(value.request);setReview(false);jump();}
    }catch(error){if(!abort.signal.aborted)setError(messageFor(error));}
    finally{if(!abort.signal.aborted)setBusy(false);}
  }
  async function change(action:RequestAction){
    if(!active||busy)return;
    if((action==='decline'||action==='cancel')&&confirmAction!==action){setConfirmAction(action);return;}
    setBusy(true);setError('');
    const abort=new AbortController();writeAbort.current=abort;
    try{
      const value=await api('/'+active.id,{method:'PATCH',body:JSON.stringify({action,revision:active.revision,reply,note,
        ...(action==='offer'?{visit:proposal}:action==='request-change'?{visit:editVisit}:{})})},abort.signal) as {request:BusinessRequest};
      if(abort.signal.aborted)return;
      setRows(current=>current.map(item=>item.id===value.request.id?value.request:item));select(value.request);setNotice(life.events[action]);
    }catch(error){if(!abort.signal.aborted)setError(messageFor(error));}
    finally{if(!abort.signal.aborted)setBusy(false);}
  }
  const title=view==='compose'?labels.entry:owner?labels.inbox:labels.mine;
  const activeTimezone=venue?.details?.timezone??'';
  const side=owner?'owner':'traveler';
  const statusFor=(entry:BusinessRequest)=>entry.change?(entry.change.by===side?life.waiting:life.counterpart):labels.statuses[entry.status];
  const showTime=(value:string,zone:string)=>new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(value));
  const expiryText=(reason:BusinessRequest['expiryReason'])=>reason==='venueClosed'?life.venueClosed:life.pastDeadline;
  const canManage=active?.status==='confirmed'&&!!active.confirmedVisit&&(!active.confirmedStartsAt||Date.parse(active.confirmedStartsAt)>Date.now());
  const latest=active?.history?.[0];
  return <div className="sheet-backdrop"><section ref={sheet} className="sheet business-requests" role="dialog" aria-modal="true" aria-label={title} lang={language}>
    <header className="sheet-header"><div><h2>{title}</h2>{view==='compose'&&<p>{venueName}</p>}</div>
      <button type="button" className="icon-button" aria-label={labels.close} autoFocus disabled={busy} onClick={onClose}><X/></button></header>
    {error&&<p role="alert" className="inline-error">{error}</p>}
    {notice&&<p role="status" className="business-success">{notice}</p>}
    {view==='compose'&&venue&&(sent?
      <div className="request-success"><Check size={25}/><h3>{labels.sent}</h3><p>{labels.statuses[sent.status]}</p>
        <button type="button" className="primary full" onClick={()=>{setView('traveler');select(sent);}}>{labels.history}<ChevronRight size={18}/></button></div>:
      <form onSubmit={create}>
        {review?<div className="request-review">
          <h3>{labels.review}</h3>
          {kind==='booking'&&<VisitSummary visit={visit} timezone={activeTimezone} language={language} title={labels.requestTime}/>}
          {message&&<p>{message}</p>}
          <small>{labels.handoff}</small>{kind==='booking'&&<><small>{labels.pendingNote}</small><small>{deadlineHint[language]}</small></>}
        </div>:<>
          {venue.requestMode==='book'&&<div className="request-modes" role="group" aria-label={labels.entry}>
            {(['question','booking'] as const).map(mode=><button type="button" key={mode} aria-pressed={kind===mode} onClick={()=>{setKind(mode);setError('');}}>{labels[mode]}</button>)}
          </div>}
          {kind==='booking'&&<VisitFields visit={visit} onChange={setVisit} kind={venue.kind} labels={labels} timezone={activeTimezone} venue={venue}/>}
          <label>{labels.message}<textarea required={kind==='question'} maxLength={800} value={message} placeholder={labels.placeholder} onChange={event=>setMessage(event.target.value)}/></label>
        </>}
        <div className="request-actions">
          {review&&<button type="button" className="secondary" disabled={busy} onClick={()=>{setReview(false);setError('');}}>{labels.edit}</button>}
          <button className="primary" disabled={busy}>{review?<Send size={17}/>:<ChevronRight size={17}/>} {busy?labels.loading:review?labels.send:labels.review}</button>
        </div>
      </form>)}
    {opening&&<p role="status">{labels.loading}</p>}
    {view!=='compose'&&!opening&&(active?
      <>
        <button type="button" className="text-button request-back" disabled={busy} onClick={()=>{setNotice('');select(null);void load();}}><ChevronLeft size={17}/>{labels.previous}</button>
        <header className="request-card-heading"><div><h3>{active.businessName}</h3><small>{active.kind==='booking'?labels.booking:labels.question}</small></div>
          <span className="request-status" data-status={active.change?'offered':active.status} role="status">{statusFor(active)}</span></header>
        {active.reference&&<p className="request-reference"><strong>{labels.reference}</strong><code>{active.reference}</code></p>}
        {active.confirmedVisit?<VisitSummary visit={active.confirmedVisit} timezone={active.timezone} language={language} title={active.status==='cancelled'?labels.statuses.cancelled+' · '+life.current:life.current}/>:
          <>{active.visit&&<VisitSummary visit={active.visit} timezone={active.timezone} language={language} title={labels.requestTime}/>}
            {active.offer&&<VisitSummary visit={active.offer} timezone={active.timezone} language={language} title={labels.offerTime}/>}</>}
        {active.change&&<><VisitSummary visit={active.change.visit} timezone={active.timezone} language={language} title={life.proposed}/><p className="request-subtle">{life.keepVisit}</p></>}
        {active.expiresAt&&<p className="request-subtle">{life.deadline} · {showTime(active.expiresAt,active.timezone)} · {active.timezone}</p>}
        {(active.expiryReason||latest?.action==='change-expired')&&<p className="request-subtle" role="status">{expiryText(active.expiryReason??latest?.reason??null)}</p>}
        {latest&&['approve-change','reject-change','withdraw-change','cancel'].includes(latest.action)&&<p className="request-subtle" role="status">{life.events[latest.action]} · {showTime(latest.at,active.timezone)}</p>}
        {latest?.note&&['request-change','cancel','reject-change'].includes(latest.action)&&<p className="request-change-note">{latest.note}</p>}
        <RequestMessage key={active.id+':'+active.revision} entry={active} owner={owner} keyValue={ownerKey} space={space} language={language} target={target}/>
        {owner&&active.status==='pending'&&<div className="request-owner-actions">
          <label>{labels.reply}<textarea maxLength={800} value={reply} onChange={event=>setReply(event.target.value)} disabled={busy}/></label>
          {proposal?<form onSubmit={event=>{event.preventDefault();void change('offer');}}>
            <VisitFields visit={proposal} onChange={setProposal} kind={active.businessKind} labels={labels} timezone={active.timezone} alternate/>
            <div className="request-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setProposal(null)}>{labels.edit}</button><button className="primary" disabled={busy}>{labels.offer}</button></div>
          </form>:<div className="request-actions wrap">
            {active.kind==='question'?<button className="primary" disabled={busy||!reply.trim()} onClick={()=>void change('reply')}>{labels.answer}</button>:
              <><button className="primary" disabled={busy} onClick={()=>void change('confirm')}>{labels.confirm}</button>
                <button className="secondary" disabled={busy} onClick={()=>{if(active.visit)setProposal({...active.visit});setConfirmAction(null);}}>{labels.offer}</button></>}
            <button type="button" className="text-button" disabled={busy} onClick={()=>void change('decline')}>{labels.decline}</button>
          </div>}
        </div>}
        {owner&&active.status==='offered'&&<button type="button" className="secondary full" disabled={busy} onClick={()=>void change('decline')}>{labels.decline}</button>}
        {!owner&&(active.status==='pending'||active.status==='offered')&&<div className="request-actions wrap">
          {active.status==='offered'&&<button className="primary" disabled={busy} onClick={()=>void change('accept')}>{labels.accept}</button>}
          <button className="secondary" disabled={busy} onClick={()=>void change('cancel')}>{labels.cancel}</button>
        </div>}
        {canManage&&<div className="request-owner-actions">
          {editVisit?<form onSubmit={event=>{event.preventDefault();void change('request-change');}}>
            <VisitFields visit={editVisit} onChange={setEditVisit} kind={active.businessKind} labels={labels} timezone={active.timezone}/>
            <label>{life.note}<textarea maxLength={800} value={note} onChange={event=>setNote(event.target.value)} disabled={busy}/></label>
            <div className="request-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>{setEditVisit(null);setNote('');}}>{labels.edit}</button><button className="primary" disabled={busy}>{life.ask}</button></div>
          </form>:<div className="request-actions wrap">
            {active.change?(active.change.by===side?<button className="secondary" disabled={busy} onClick={()=>void change('withdraw-change')}>{life.withdraw}</button>:
              <><button className="primary" disabled={busy} onClick={()=>void change('approve-change')}>{life.approve}</button><button className="secondary" disabled={busy} onClick={()=>void change('reject-change')}>{life.decline}</button></>):
              <button className="primary" disabled={busy} onClick={()=>{if(active.confirmedVisit)setEditVisit({...active.confirmedVisit});setConfirmAction(null);}}>{life.ask}</button>}
            <button className="secondary" disabled={busy} onClick={()=>void change('cancel')}>{life.cancel}</button>
          </div>}
        </div>}
        {confirmAction&&<div className="request-review">
          <p>{confirmAction==='decline'?labels.declineQuestion:active.reference?life.cancelPrompt:labels.cancelQuestion}</p>
          {confirmAction==='cancel'&&active.reference&&<label>{life.note}<textarea maxLength={800} value={note} onChange={event=>setNote(event.target.value)} disabled={busy}/></label>}
          <div className="request-actions"><button className="secondary" disabled={busy} onClick={()=>setConfirmAction(null)}>{labels.edit}</button>
            <button className="primary" disabled={busy} onClick={()=>void change(confirmAction)}>{confirmAction==='decline'?labels.decline:active.reference?life.cancel:labels.cancel}</button></div>
        </div>}
        {!!active.history?.length&&<details className="request-history"><summary>{life.activity} · {active.history.length}</summary>
          <ol>{active.history.map(event=><li key={event.revision}>
            <strong>{life.events[event.action]}</strong>
            <small>{event.by==='owner'?life.byOwner:event.by==='traveler'?life.byTraveler:life.bySystem} · {showTime(event.at,active.timezone)}</small>
            {event.visit&&<small>{localDate(event.visit.arrival,language)}{event.visit.departure&&<> – {localDate(event.visit.departure,language)}</>} · {labels.guestCount} {event.visit.party.toLocaleString(language)}</small>}
            {event.reason&&<small>{expiryText(event.reason)}</small>}{event.note&&<p>{event.note}</p>}
          </li>)}</ol></details>}
      </>:<>
        <div className="request-list-tools"><button type="button" className="text-button" disabled={loading} onClick={()=>void load()}><RefreshCw size={16}/>{labels.refresh}</button></div>
        {loading&&!rows.length?<p role="status">{labels.loading}</p>:!rows.length&&!error?<p className="request-empty">{labels.empty}</p>:null}
        <div className="request-list">{rows.map(item=><button key={item.id} type="button" onClick={()=>{setNotice('');select(item);}}>
          <span><strong>{item.businessName}</strong><small>{item.kind==='booking'?labels.booking:labels.question}</small></span>
          <span className="request-status" data-status={item.change?'offered':item.status}>{statusFor(item)}</span><ChevronRight size={18}/>
        </button>)}</div>
        {hasMore&&<button className="secondary full" disabled={loading} onClick={()=>void load(true)}>{labels.more}</button>}
      </>)}
  </section></div>;
}
