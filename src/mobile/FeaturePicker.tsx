import {useState} from 'react';

const suggestions = ['주차 가능', '예약 가능', '포장 가능', '반려동물 동반', '아이와 함께', '휠체어 접근'];
export function FeaturePicker({value, onChange}: {value:string[]; onChange:(tags:string[])=>void}) {
  const [custom, setCustom] = useState('');
  const add = () => {
    const tag = custom.trim();
    if (!tag || value.length >= 6) return;
    if (!value.includes(tag)) onChange([...value, tag]);
    setCustom('');
  };
  return <fieldset className="place-features"><legend>매장 특징 · {value.length}/6</legend>
    <div className="feature-choices">{[...new Set([...suggestions,...value])].map(tag => {
      const selected = value.includes(tag);
      return <button type="button" key={tag} aria-pressed={selected} disabled={!selected && value.length>=6}
        onClick={()=>onChange(selected?value.filter(v=>v!==tag):[...value,tag])}>{tag}</button>;
    })}</div>
    <div className="feature-custom"><input aria-label="직접 입력할 특징" placeholder="특징 직접 입력" maxLength={20}
      value={custom} onChange={e=>setCustom(e.target.value)} onKeyDown={e=>{
        if(e.key==='Enter' && !e.nativeEvent.isComposing){e.preventDefault();add()}
      }}/><button type="button" onClick={add} disabled={!custom.trim()||value.length>=6}>추가</button></div>
  </fieldset>;
}
