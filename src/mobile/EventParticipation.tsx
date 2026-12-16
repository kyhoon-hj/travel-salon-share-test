import {useState} from 'react';
import {apiFetch} from '../utils/api';
import {getTravelerKey} from '../utils/traveler';
import type {PublicOffer} from './placeOptions';

export function EventParticipation({id,offer,mine,onChanged}: {
  id:string; offer:PublicOffer; mine:boolean; onChanged:()=>Promise<void>;
}) {
  const [answer,setAnswer]=useState(''), [busy,setBusy]=useState(false);
  const [message,setMessage]=useState(''), [confirm,setConfirm]=useState(false);
  const remaining=offer.slots-offer.used;
  const ended=offer.closed || (offer.points>0 && remaining===0);
  async function send(action:'join'|'close'){
    setBusy(true);setMessage('');
    try{
      const response=await apiFetch('/api/v2/objects/'+encodeURIComponent(id)+'/event/'+action,{
        method:'POST',headers:{'Content-Type':'application/json','X-Traveler-Key':getTravelerKey()},
        body:JSON.stringify({answer}),signal:AbortSignal.timeout(12000)
      });
      const data=await response.json();
      if(!response.ok)throw Error(data.error||'다시 시도해 주세요.');
      await onChanged();setConfirm(false);
      setMessage(action==='close'?'이벤트를 종료했어요.':offer.points?`${offer.points}P를 받았어요.`:'미션을 완료했어요.');
    }catch(e){setMessage(e instanceof Error?e.message:'다시 시도해 주세요.')}finally{setBusy(false)}
  }
  return <section className="event-participation">
    <h3>{offer.question?'여행 미션':'선착순 포인트 선물'}</h3>
    {offer.question && <p>{offer.question}</p>}
    {offer.points>0 && <p>한 사람당 <strong>{offer.points.toLocaleString()}P</strong> · {ended?'마감':`${remaining}명 남음`}</p>}
    {mine?(!ended && <>{confirm?<><p>참여를 마감하고 남은 선물 {(remaining*offer.points).toLocaleString()}P를 돌려받을까요?</p>
      <button className="primary" disabled={busy} onClick={()=>void send('close')}>종료하기</button>
      <button className="text-button" disabled={busy} onClick={()=>setConfirm(false)}>취소</button></>:
      <button className="secondary" onClick={()=>setConfirm(true)}>이벤트 종료</button>}</>):
      offer.joined?<p>참여 완료</p>:ended?<p>참여가 마감됐어요.</p>:<>
        {offer.question && <label>미션 정답<input value={answer} maxLength={60} onChange={e=>setAnswer(e.target.value)}/></label>}
        <button className="primary full" disabled={busy||!!offer.question&&!answer.trim()} onClick={()=>void send('join')}>
          {busy?'확인 중…':offer.points?'참여하고 포인트 받기':'미션 완료하기'}</button>
      </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
