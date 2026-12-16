import {useState,useEffect,type FormEvent,type ReactNode} from 'react';
import {LayoutDashboard,Users,MapPin,Image as Photo,Flag,Store,Handshake,Receipt,Compass,LogOut,RefreshCw} from 'lucide-react';
import {apiFetch} from '../utils/api';
import ModerationAdmin from './ModerationAdmin';
import BusinessAdmin from './BusinessAdmin';
import './operations.css';

const tabs=[
  ['summary','운영 요약',LayoutDashboard],['members','회원',Users],['places','등록 명소',MapPin],
  ['photos','공유 사진',Photo],['reports','신고',Flag],['businesses','매장 승인',Store],
  ['partners','제휴사',Handshake],['revenue','매출 정산',Receipt]
] as const;
type Tab=typeof tabs[number][0];
type ListTab='members'|'places'|'partners'|'revenue';
type Row=Record<string,string|number|null>;
type Results={rows:Row[];hasMore:boolean;totals?:Row[]};
type Stats=Record<string,number>;
const money=(n:number)=>n.toLocaleString('ko-KR')+'원';
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
async function request<T>(key:string,path:string,init:RequestInit={}):Promise<T>{
  const response=await apiFetch('/api/v2/admin/ops/'+path,{...init,cache:'no-store',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'}});
  const payload=await response.json();
  if(!response.ok)throw Error(payload.error||'운영 데이터를 불러오지 못했어요.');
  return payload as T;
}
function Alert({text}:{text:string}){return text?<p className="ops-error" role="alert">{text}</p>:null}
function Table({heads,children}:{heads:string[];children:ReactNode}){
  return <div className="ops-table"><table><thead><tr>{heads.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
function Dashboard({stats,go}:{stats:Stats;go:(t:Tab)=>void}){
  const metrics=[
    ['토스 회원',stats.members.toLocaleString()+'명','members'],['이용 제한 회원',stats.blocked.toLocaleString()+'명','members'],
    ['등록 명소',stats.places.toLocaleString()+'곳','places'],['공유 등록 사진',stats.photos.toLocaleString()+'장','photos'],
    ['미처리 신고',stats.reports.toLocaleString()+'건','reports'],['매장 심사 대기',stats.businesses.toLocaleString()+'건','businesses'],
    ['계약 중 제휴사',stats.partners.toLocaleString()+'곳','partners'],['누적 원화 정산',stats.entries?money(stats.revenue):'기록 없음','revenue']
  ] as const;
  return <div className="ops-metrics">{metrics.map(([label,value,id])=><button key={label} onClick={()=>go(id)}><span>{label}</span><strong>{value}</strong></button>)}</div>
}
const headings:Record<ListTab,string[]>={
  members:['회원 식별자','공유 사진','이용 상태','처리'],places:['장소','분류','지역','기준일'],
  partners:['제휴사','진행 상태','담당 연락처','관리'],revenue:['정산일','구분','증빙번호','내용','정산액']
};
function Records({tab,adminKey,refresh,initialQuery=''}:{tab:ListTab;adminKey:string;refresh:number;initialQuery?:string}){
  const [catalog,setCatalog]=useState(false);
  const [q,setQ]=useState(initialQuery),[month,setMonth]=useState(day().slice(0,7)),[page,setPage]=useState(0);
  const [result,setResult]=useState<Results|null>(null),[selected,setSelected]=useState<Row|null>(null),[creating,setCreating]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[version,setVersion]=useState(0),[message,setMessage]=useState('');
  const [source,setSource]=useState('제휴'),[partnerQuery,setPartnerQuery]=useState(''),[choices,setChoices]=useState<Row[]>([]),[partnerId,setPartnerId]=useState('');
  useEffect(()=>{
    const controller=new AbortController();setResult(null);setError('');setSelected(null);
    const params=new URLSearchParams({q,month,offset:String(page*30)});
    const load=catalog&&tab==='places'?apiFetch('/api/v2/tourism/places?'+new URLSearchParams({area:'all',query:q,offset:String(page*60)}),{signal:controller.signal}).then(async response=>{
      if(!response.ok)throw Error('지도 명소를 불러오지 못했어요.');
      const data=await response.json();
      return {rows:data.items.map((p:Row)=>({...p,kind:p.catalog?'공공·수집 자료':'지도 명소',createdAt:p.sourceDate||p.createdAt||''})),hasMore:data.hasMore};
    }):request<Results>(adminKey,tab+'?'+params,{signal:controller.signal});
    load.then(setResult).catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[tab,q,month,page,version,refresh,adminKey,catalog]);
  useEffect(()=>{
    if(!creating||tab!=='revenue'||source!=='제휴')return;
    const controller=new AbortController();setChoices([]);setPartnerId('');
    request<Results>(adminKey,'partners?q='+encodeURIComponent(partnerQuery),{signal:controller.signal}).then(r=>setChoices(r.rows)).catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[creating,tab,source,partnerQuery,adminKey]);
  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return;
    const values=Object.fromEntries(new FormData(e.currentTarget));
    let path:string=tab,body:Record<string,unknown>=values,method='POST';
    if(selected){
      path+='/'+encodeURIComponent(String(selected.id));method='PUT';body={...values,revision:selected.revision};
      if(tab==='members')body.blocked=!selected.blocked;
    }else if(tab==='revenue'){body={...values,source,partnerId:source==='제휴'?partnerId:null,amount:Number(values.amount)}}
    setBusy(true);setError('');
    try{await request(adminKey,path,{method,body:JSON.stringify(body)});setSelected(null);setCreating(false);setMessage('저장했어요.');setVersion(v=>v+1)}
    catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  const open=(r:Row)=>{setSelected(r);setCreating(false);setMessage('');setError('')};
  return <>
    {tab==='members'&&<p>토스 로그인으로 연결된 회원입니다. 차단하면 로그인 중인 모든 기기의 세션이 종료됩니다.</p>}
    {tab==='places'&&<p>직접 등록한 명소와 전체 지도 명소를 검색할 수 있습니다.</p>}
    {tab==='revenue'&&<p>증빙을 확인한 원화 정산을 등록합니다. 환불·조정은 별도 증빙번호와 음수 금액으로 기록하세요.</p>}
    <div className="ops-tools">
      {tab==='places'&&<label>목록<select value={catalog?'catalog':'registered'} onChange={e=>{setCatalog(e.target.value==='catalog');setPage(0);setQ('')}}><option value="registered">사용자·매장 등록</option><option value="catalog">전체 지도 명소</option></select></label>}
      {tab==='revenue'?<label>조회 월<input type="month" value={month} onChange={e=>{setMonth(e.target.value);setPage(0)}}/></label>
      :<label>검색<input value={q} onChange={e=>{setQ(e.target.value);setPage(0)}} placeholder={tab==='members'?'공개 활동 이름 또는 회원 식별자':tab==='places'?'명소 이름 또는 지역':'제휴사 이름'}/></label>}
      {(tab==='partners'||tab==='revenue')&&<button onClick={()=>{setSelected(null);setCreating(true);setError('');setMessage('')}}>{tab==='partners'?'제휴사 등록':'정산 등록'}</button>}
    </div>
    {tab==='revenue'&&result&&<div className="ops-total"><strong>{result.totals?.length?money(result.totals.reduce((n,r)=>n+Number(r.amount),0)):'정산 기록 없음'}</strong><span>{result.totals?.map(r=>r.source+' '+money(Number(r.amount))).join(' · ')}</span></div>}
    <Alert text={error}/>{message&&<p role="status">{message}</p>}
    {selected&&tab==='places'?<article className="ops-editor"><h3>{selected.name}</h3><p>{selected.description}</p><p>{selected.cityName} · {selected.category} · {selected.lat}, {selected.lng}</p><p>{selected.address}</p>{selected.createdBy&&<p>등록자 {selected.createdBy}</p>}{typeof selected.sourceUrl==='string'&&/^https?:\/\//.test(selected.sourceUrl)&&<a href={selected.sourceUrl} target="_blank" rel="noreferrer">{selected.sourceName||'공식 안내'}</a>}<button onClick={()=>setSelected(null)}>닫기</button></article>
    :(creating||selected)&&<form className="ops-editor" onSubmit={save} key={String(selected?.id||'new')}>
      {tab==='members'&&selected&&<><h3>{selected.blocked?'회원 차단 해제':'회원 차단'}</h3><code>{selected.id}</code>{selected.reason&&<p>최근 처리 사유 · {selected.reason}</p>}<label>처리 사유<textarea name="reason" required maxLength={500}/></label></>}
      {tab==='partners'&&<><h3>{selected?selected.name:'제휴사 등록'}</h3>{!selected&&<label>제휴사 이름<input name="name" maxLength={100} required/></label>}
        <label>담당 연락처<input name="contact" defaultValue={String(selected?.contact||'')} maxLength={160} required/></label>
        {selected&&<label>진행 상태<select name="stage" defaultValue={String(selected.stage)}>{['상담','협의','계약','종료'].map(s=><option key={s}>{s}</option>)}</select></label>}
        <label>협의 내용<textarea name="note" maxLength={500} defaultValue={String(selected?.note||'')}/></label></>}
      {tab==='revenue'&&<><h3>원화 정산 등록</h3><label>정산일<input type="date" name="day" defaultValue={day()} required/></label>
        <label>수익 구분<select value={source} onChange={e=>setSource(e.target.value)}>{['제휴','광고','기타'].map(s=><option key={s}>{s}</option>)}</select></label>
        {source==='제휴'&&<><label>제휴사 찾기<input value={partnerQuery} onChange={e=>setPartnerQuery(e.target.value)}/></label><label>제휴사<select required value={partnerId} onChange={e=>setPartnerId(e.target.value)}><option value="">제휴사 선택</option>{choices.map(p=><option key={p.id} value={String(p.id)}>{p.name}</option>)}</select></label></>}
        <label>정산액 (원)<input name="amount" type="number" step="1" required/></label><label>증빙번호<input name="reference" required maxLength={120}/></label><label>정산 내용<input name="note" required maxLength={500}/></label></>}
      <div><button disabled={busy} type="submit">{tab==='members'?(selected?.blocked?'차단 해제 확정':'차단 확정'):'저장'}</button> <button type="button" disabled={busy} onClick={()=>{setSelected(null);setCreating(false)}}>취소</button></div>
    </form>}
    {result?<><Table heads={headings[tab]}>{result.rows.map(r=><tr key={r.id}>
      {tab==='members'?<><td>{r.displayName&&<div>{r.displayName}</div>}<code>{r.id}</code></td><td>{r.photos}</td><td>{r.blocked?'차단':'정상'}</td><td><button onClick={()=>open(r)}>{r.blocked?'해제':'차단'}</button></td></>
      :tab==='places'?<><td><button onClick={()=>open(r)}>{r.name}</button></td><td>{r.kind} · {r.category}</td><td>{r.cityName}</td><td>{String(r.createdAt).slice(0,10)}</td></>
      :tab==='partners'?<><td>{r.name}</td><td>{r.stage}</td><td>{r.contact}</td><td><button onClick={()=>open(r)}>편집</button></td></>
      :<><td>{r.day}</td><td>{[r.source,r.partner].filter(Boolean).join(' · ')}</td><td>{r.reference}</td><td>{r.note}</td><td>{money(Number(r.amount))}</td></>}
    </tr>)}</Table>{!result.rows.length&&<p>조건에 맞는 기록이 없습니다.</p>}
    {(page>0||result.hasMore)&&<div className="ops-pages"><button disabled={!page} onClick={()=>setPage(page-1)}>이전</button>{page+1}쪽<button disabled={!result.hasMore} onClick={()=>setPage(page+1)}>다음</button></div>}</>:!error&&<p>불러오는 중…</p>}
  </>
}
export default function Operations(){
  const [key,setKey]=useState(''),[draft,setDraft]=useState(''),[tab,setTab]=useState<Tab>('summary'),[stats,setStats]=useState<Stats|null>(null),[refresh,setRefresh]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{if(!key||tab!=='summary')return;const c=new AbortController();request<Stats>(key,'summary',{signal:c.signal}).then(setStats).catch(e=>{if(!c.signal.aborted)setError(e.message)});return()=>c.abort()},[key,tab,refresh]);
  const [memberQuery,setMemberQuery]=useState('');
  function navigate(next:Tab){setMemberQuery('');setError('');setTab(next)}
  async function login(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const data=await request<Stats>(draft,'summary');setStats(data);setKey(draft);setDraft('')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  if(!key)return <div className="ops ops-login"><form onSubmit={login}><Compass size={32}/><h1>여행샬롱 운영 관리</h1><label>관리자 키<input type="password" autoComplete="off" value={draft} onChange={e=>setDraft(e.target.value)} required/></label><button disabled={busy}>관리자 접속</button><Alert text={error}/></form></div>;
  return <div className="ops ops-shell"><aside><div className="ops-brand"><Compass/> 여행샬롱</div><nav aria-label="운영 메뉴">{tabs.map(([id,title,Icon])=><button key={id} aria-current={id===tab?'page':undefined} onClick={()=>navigate(id)}><Icon size={18}/>{title}</button>)}</nav><button onClick={()=>{setKey('');setStats(null);setTab('summary');setError('')}}><LogOut size={16}/>로그아웃</button></aside><main><header><h1>{tabs.find(t=>t[0]===tab)?.[1]}</h1><button aria-label="새로고침" onClick={()=>setRefresh(v=>v+1)}><RefreshCw size={18}/></button></header><Alert text={error}/>
    {tab==='summary'&&stats?<Dashboard stats={stats} go={navigate}/>:tab==='businesses'?<BusinessAdmin key={refresh} adminKey={key}/>:tab==='photos'||tab==='reports'?<ModerationAdmin key={tab+refresh} adminKey={key} allPhotos={tab==='photos'} onMember={id=>{setMemberQuery(id);setTab('members')}}/>:tab!=='summary'&&<Records key={tab+memberQuery} initialQuery={tab==='members'?memberQuery:''} tab={tab} adminKey={key} refresh={refresh}/>}
  </main></div>
}
