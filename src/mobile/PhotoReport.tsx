import { apiFetch } from '../utils/api';
import { useState } from 'react';
import { Flag } from 'lucide-react';
import { getTravelerKey } from '../utils/traveler';
import type {TravelLanguage} from './travelPreferences';
import {photoReportCopy} from './photoReportCopy';
const reasons=['선정적이거나 폭력적인 사진','개인정보·초상권 침해','저작권 침해','광고·도배','기타'];
type ReportContent = keyof typeof photoReportCopy.ko.label;
export default function PhotoReport({photoId,onReported,contentName='사진',language='ko'}:{photoId:string;onReported:(message:string)=>void;contentName?:ReportContent;language?:TravelLanguage}) {
  const copy=photoReportCopy[language];
  const [open,setOpen]=useState(false),[reason,setReason]=useState(''),[detail,setDetail]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function submit(){setBusy(true);setMessage('');try{
    const r=await apiFetch(`/api/v2/photos/${encodeURIComponent(photoId)}/report`,{method:'POST',headers:{'Content-Type':'application/json','X-Traveler-Key':getTravelerKey()},body:JSON.stringify({reason,detail}),signal:AbortSignal.timeout(15000)});const data=await r.json();if(!r.ok)throw Error(data.error);
    const status=data.duplicate?copy.duplicate:copy.done;
    setMessage(status);setOpen(false);onReported(status);
  }catch(e){setMessage(language==='ko'&&e instanceof Error?e.message:copy.error)}finally{setBusy(false)}}
  return <div className="photo-report" lang={language}>
    <button type="button" className="text-button" aria-expanded={open} disabled={busy} onClick={()=>setOpen(value=>!value)}><Flag size={18}/>{copy.label[contentName]}</button>
    {open&&<form onSubmit={event=>{event.preventDefault();void submit();}}>
      <label>{copy.reason}<select required value={reason} disabled={busy} onChange={event=>setReason(event.target.value)}>
        <option value="">{copy.choose}</option>{reasons.map((value,index)=><option key={value} value={value}>{language==='ko'&&contentName==='사진'?value:copy.options[index]}</option>)}
      </select></label>
      <textarea aria-label={copy.detail} placeholder={copy.hint} value={detail} maxLength={500} disabled={busy} onChange={event=>setDetail(event.target.value)}/>
      <small>{copy.private}</small><button className="secondary" disabled={busy||!reason}>{busy?copy.sending:copy.submit}</button>
    </form>}
    {message&&<p role="status">{message}</p>}
  </div>;
}
