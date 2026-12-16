import {Plus,Trash2} from 'lucide-react';
import {BUSINESS_CURRENCIES,BUSINESS_ITEM_LIMIT,BUSINESS_LANGUAGES,businessItemLabel,type BusinessDetails,type BusinessItem,type BusinessKind} from './businessTypes';

const timeZones=['Asia/Seoul','Asia/Tokyo','Asia/Taipei','Asia/Shanghai','Asia/Bangkok','Asia/Ho_Chi_Minh','Asia/Singapore','Europe/Paris','Europe/London','America/New_York','America/Los_Angeles'];
export const initialBusinessDetails=(timezone='Asia/Seoul',currency:BusinessDetails['currency']='KRW'):BusinessDetails=>({currency,languages:[],timezone,items:[]});

export function BusinessDetailsEditor({value,kind,onChange,disabled=false}:{value:BusinessDetails;kind:BusinessKind;onChange:(next:BusinessDetails)=>void;disabled?:boolean}) {
  const lodging=kind==='숙소',event=kind==='행사',limited=lodging||event||kind==='체험',itemLabel=businessItemLabel[kind];
  const patch=(next:Partial<BusinessDetails>)=>onChange({...value,...next});
  const itemAt=(index:number,next:Partial<BusinessItem>)=>patch({items:value.items.map((item,position)=>position===index?{...item,...next}:item)});
  return <>
    {(lodging||event)&&<fieldset className="business-form-section" disabled={disabled}><legend>{event?'행사 일정':'입실 · 퇴실'}</legend>
      <div className="business-field-pair">
        {event?<><label>시작 일시<input type="datetime-local" required value={value.eventStart??''} onChange={e=>patch({eventStart:e.target.value})}/></label>
          <label>종료 일시<input type="datetime-local" required min={value.eventStart} value={value.eventEnd??''} onChange={e=>patch({eventEnd:e.target.value})}/></label></>:
          <><label>체크인<input type="time" value={value.checkIn??''} onChange={e=>patch({checkIn:e.target.value})}/></label>
          <label>체크아웃<input type="time" value={value.checkOut??''} onChange={e=>patch({checkOut:e.target.value})}/></label></>}
      </div>
    </fieldset>}
    <fieldset className="business-form-section" disabled={disabled}><legend>{itemLabel}</legend>
      <label>가격 통화<select value={value.currency} onChange={e=>patch({currency:e.target.value as BusinessDetails['currency']})}>{BUSINESS_CURRENCIES.map(code=><option key={code}>{code}</option>)}</select></label>
      {value.items.map((item,index)=><div key={index} className="business-item-editor">
        <div className="business-item-heading"><strong>{itemLabel} {index+1}</strong><button type="button" className="icon-button" aria-label={`${itemLabel} ${index+1} 삭제`} onClick={()=>patch({items:value.items.filter((_,position)=>position!==index)})}><Trash2 size={17}/></button></div>
        <label>이름<input maxLength={60} required value={item.name} onChange={e=>itemAt(index,{name:e.target.value})}/></label>
        <div className="business-field-pair">
          <label>안내 가격<input type="number" min={0} max={100000000} step="0.01" inputMode="decimal" placeholder="선택" value={item.price??''} onChange={e=>itemAt(index,{price:e.target.value===''?undefined:e.target.valueAsNumber})}/></label>
          {limited&&<label>최대 인원<input type="number" min={1} max={100000} step={1} inputMode="numeric" placeholder="선택" value={item.capacity??''} onChange={e=>itemAt(index,{capacity:e.target.value===''?undefined:e.target.valueAsNumber})}/></label>}
        </div>
        {event&&<label>회차 시작 시간<input type="time" value={item.time??''} onChange={e=>itemAt(index,{time:e.target.value})}/></label>}
        <label>항목 설명<input maxLength={160} placeholder="선택" value={item.note??''} onChange={e=>itemAt(index,{note:e.target.value})}/></label>
      </div>)}
      <button type="button" className="secondary full" disabled={value.items.length>=BUSINESS_ITEM_LIMIT} onClick={()=>patch({items:[...value.items,{name:''}]})}><Plus size={18}/>{itemLabel} 추가</button>
    </fieldset>
    <fieldset className="business-form-section" disabled={disabled}><legend>방문객 안내</legend>
      <label>현지 시간대<input list="business-timezones" required maxLength={60} value={value.timezone} onChange={e=>patch({timezone:e.target.value})}/></label>
      <datalist id="business-timezones">{timeZones.map(zone=><option key={zone} value={zone}/>)}</datalist>
      <div><strong className="business-sub-label">응대할 수 있는 언어</strong><div className="feature-choices">
        {(Object.entries(BUSINESS_LANGUAGES) as [BusinessDetails['languages'][number],string][]).map(([code,name])=>{
          const selected=value.languages.includes(code);
          return <button type="button" key={code} aria-pressed={selected} onClick={()=>patch({languages:selected?value.languages.filter(language=>language!==code):[...value.languages,code]})}>{name}</button>;
        })}
      </div></div>
      <label>이용 안내<textarea maxLength={400} value={value.visitNotes??''} onChange={e=>patch({visitNotes:e.target.value})} placeholder={lodging?'예: 주차, 조식, 늦은 체크인 안내':event?'예: 입장 시간, 연령 제한, 우천 시 안내':'예: 대기, 알레르기 문의, 어린이 이용 안내'}/></label>
      <label>예약 · 취소 안내<textarea maxLength={400} value={value.bookingPolicy??''} onChange={e=>patch({bookingPolicy:e.target.value})} placeholder="예약을 받는 방법과 변경·취소 조건을 적어 주세요."/></label>
    </fieldset>
  </>;
}
