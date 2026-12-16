import {lazy,Suspense,useEffect,useState} from 'react';
import {X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import {getTravelerKey} from '../utils/traveler';

import {loadTravelMap} from './mapLoader';
import {photoSharingCopy} from './photoSharingCopy';
import {journalNavigationCopy} from './journalNavigationCopy';
import {photoDetailsCopy} from './photoDetailsCopy';
import {searchCopy,type TravelLanguage} from './travelPreferences';
const LocationMap=lazy(loadTravelMap);
type Point={lat:number;lng:number};
type Share={lat:number;lng:number;id:string;title:string;visibility:'PRIVATE'|'PUBLIC';moderationStatus:string;createdAt:string};
type Action='publish'|'withdraw'|'location';
export async function changeShare(id:string,action:Action,space:string|null,point?:{lat:number;lng:number}){
  const r=await apiFetch('/api/v2/my-shares/'+encodeURIComponent(id),{
    method:'PATCH',headers:{'Content-Type':'application/json','X-Traveler-Key':getTravelerKey()},
    body:JSON.stringify({action,...point})
  },space);
  if(!r.ok)throw Error((await r.json().catch(()=>null))?.error||'공유 상태를 변경하지 못했어요.');
}
export default function MyShares({space,onClose,onChanged,language}:{space:string|null;onClose:()=>void;onChanged:()=>void;language:TravelLanguage}){
  const copy=photoSharingCopy[language],title=journalNavigationCopy[language].shares;
  const [items,setItems]=useState<Share[]>([]),[next,setNext]=useState<number|null>(null);
  const [busy,setBusy]=useState(true),[error,setError]=useState(''),[confirm,setConfirm]=useState<Share|null>(null);
  const [editing,setEditing]=useState<Share|null>(null),[draft,setDraft]=useState<Point|null>(null);
  async function saveLocation(){
    if(!editing||!draft)return;
    setBusy(true);setError('');
    try{
      await changeShare(editing.id,'location',space,draft);
      setItems(old=>old.map(p=>p.id===editing.id?{...p,...draft}:p));
      setEditing(null);setDraft(null);onChanged();
    }catch(e){setError(language==='ko'&&e instanceof Error?e.message:copy.changeError)}
    finally{setBusy(false)}
  }
  async function load(before?:number){
    setBusy(true);setError('');
    try{
      const r=await apiFetch('/api/v2/my-shares'+(before?'?before='+before:''),{headers:{'X-Traveler-Key':getTravelerKey()}},space);
      if(!r.ok)throw Error();
      const page=await r.json();
      setItems(old=>before?[...old,...page.items]:page.items);setNext(page.next);
    }catch{setError(copy.listError)}
    finally{setBusy(false)}
  }
  useEffect(()=>{void load()},[space]);
  useEffect(()=>{
    const back=(e:Event)=>{e.preventDefault();if(busy)return;if(editing)setEditing(null);else if(confirm)setConfirm(null);else onClose()};
    window.addEventListener('oneworld-shares-back',back);
    return ()=>window.removeEventListener('oneworld-shares-back',back);
  });
  async function apply(row:Share){
    const visibility=row.visibility==='PUBLIC'?'PRIVATE':'PUBLIC';
    setBusy(true);setError('');
    try{
      await changeShare(row.id,visibility==='PRIVATE'?'withdraw':'publish',space);
      setItems(old=>old.map(p=>p.id===row.id?{...p,visibility}:p));setConfirm(null);onChanged();
    }catch(e){setError(language==='ko'&&e instanceof Error?e.message:copy.changeError)}
    finally{setBusy(false)}
  }
  return <div className="sheet-backdrop"><section className="sheet photo-shares" role="dialog" aria-modal="true" aria-label={title} lang={language}>
    <header className="sheet-header"><h2>{title}</h2><button className="icon-button" disabled={busy} aria-label={searchCopy[language].close} onClick={onClose}><X/></button></header>
    {error&&<p role="alert">{error} <button onClick={()=>load()}>{copy.refresh}</button></p>}
    {!busy&&!error&&!items.length&&<p>{copy.empty}</p>}
    {busy&&<p role="status">{copy.busy}</p>}
    {editing?<section><h3>{editing.title}</h3><p>{copy.pick}</p>
      <div className="pick-map"><Suspense fallback={<p>{photoDetailsCopy[language].showMap}</p>}><LocationMap compact language={language} center={{lat:editing.lat,lng:editing.lng}} draft={draft} onPick={setDraft}/></Suspense></div>
      <button className="primary" disabled={busy||!draft} onClick={saveLocation}>{copy.saveLocation}</button><button className="text-button" disabled={busy} onClick={()=>setEditing(null)}>{copy.back}</button>
    </section>:items.map(row=><article key={row.id} className="share-manage-row"><div><strong>{row.title}</strong><small>{row.createdAt.slice(0,10)} · {row.moderationStatus==='visible'?row.visibility==='PUBLIC'?copy.public:copy.private:row.moderationStatus==='blocked'?copy.blocked:copy.review}</small></div>
      {row.visibility==='PUBLIC'&&row.moderationStatus==='visible'&&!confirm&&<button className="text-button" disabled={busy} onClick={()=>{setDraft(null);setEditing(row)}}>{copy.editLocation}</button>}
      {confirm?.id===row.id?<div className="confirmation"><p>{row.visibility==='PUBLIC'?copy.confirmWithdraw:copy.confirmRepublish}</p><button className="primary" disabled={busy} onClick={()=>apply(row)}>{copy.confirm}</button><button className="text-button" disabled={busy} onClick={()=>setConfirm(null)}>{copy.back}</button></div>:
      <button className="secondary" disabled={busy||(row.visibility==='PRIVATE'&&row.moderationStatus!=='visible')} onClick={()=>setConfirm(row)}>{row.visibility==='PUBLIC'?copy.withdraw:copy.republish}</button>}</article>)}
    {next&&!editing&&<button className="secondary full" disabled={busy} onClick={()=>load(next)}>{copy.more}</button>}
  </section></div>;
}
