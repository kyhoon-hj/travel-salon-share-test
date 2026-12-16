import {G1Illustration} from './G1Illustration';
import { useEffect,useState,type ReactNode } from 'react';
import { apiFetch } from '../utils/api';
import { getAccountSession,setAccountSession } from '../utils/accountSession';
export function TossAccountBoundary({children}:{children:(space:string|null)=>ReactNode}){
  const [mode,setMode]=useState<'loading'|'device'|'toss'|'error'>('loading'),[session,setSession]=useState(getAccountSession),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function configure(){
    setMode('loading');setError('');
    try{
      const r=await apiFetch('/api/v2/auth/config',{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();const config=await r.json();
      if(config.mode!=='device'&&config.mode!=='toss')throw Error();
      if(config.mode==='device' && /\.(?:private-)?apps\.tossmini\.com$/i.test(location.hostname))throw Error();
      if(config.mode==='device')setAccountSession(null);
      else if(getAccountSession()){
        const token=getAccountSession()?.token;
        const status=await apiFetch('/api/v2/auth/session',{signal:AbortSignal.timeout(10000)});
        if(status.ok){
          const verified=await status.json();
          const current=getAccountSession();
          if(current && current.token===token){
            if(current.ownerKey===verified.ownerKey && /^[a-f0-9]{32}$/.test(verified.photoSpace))setAccountSession({...current,photoSpace:verified.photoSpace});
            else setAccountSession(null);
          }
        }
        if(!status.ok&&status.status!==401)throw Error();
      }
      setMode(config.mode);
    }catch{setMode('error');setError('앱 연결을 확인하지 못했어요. 내 사진은 기기에 보관되어 있어요.')}
  }
  useEffect(()=>{void configure();const changed=()=>setSession(getAccountSession());window.addEventListener('oneworld-account-changed',changed);return()=>window.removeEventListener('oneworld-account-changed',changed)},[]);
  useEffect(()=>{if(!session)return;const timer=setTimeout(()=>setAccountSession(null),Math.max(0,session.expiresAt-Date.now()));return()=>clearTimeout(timer)},[session]);
  useEffect(()=>{
    if(mode!=='toss')return;
    const viewport=document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const previous=viewport?.content;
    if(viewport)viewport.content=(previous||'width=device-width,initial-scale=1')+',maximum-scale=1';
    let active=true, unsubscribe:(()=>void)|undefined;
    void import('@apps-in-toss/web-framework').then(({graniteEvent,Screen})=>{
      if(!active)return;
      unsubscribe=graniteEvent.addEventListener('backEvent',{onEvent:()=>{
        const appWindow=window as Window & {oneTossBack?:()=>boolean};
        if(!appWindow.oneTossBack?.())void Screen.close().catch(()=>setError('화면을 닫지 못했어요. 상단 닫기를 눌러 주세요.'));
      }});
    }).catch(()=>{ /* The host navigation retains its default close action. */ });
    return ()=>{active=false;unsubscribe?.();if(viewport&&previous!==undefined)viewport.content=previous;};
  },[mode]);
  useEffect(()=>{
    if(mode!=='toss'||!session)return;
    const controller=new AbortController();
    const validate=()=>{
      if(document.visibilityState==='visible'&&getAccountSession()?.token===session.token){
        void apiFetch('/api/v2/auth/session',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])}).catch(()=>{});
      }
    };
    document.addEventListener('visibilitychange',validate);
    return ()=>{controller.abort();document.removeEventListener('visibilitychange',validate);};
  },[mode,session]);
  async function login(){
    if(busy)return;setBusy(true);setError('');
    try{
      const {TossAuth}=await import('@apps-in-toss/web-framework');
      const result=await TossAuth.login();
      const response=await apiFetch('/api/v2/auth/toss',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(result),signal:AbortSignal.timeout(30000)});
      const data=await response.json();if(!response.ok)throw Error(data.error||'다시 로그인해 주세요.');
      if(!/^[a-f0-9]{32}$/.test(data.photoSpace))throw Error();
      setAccountSession(data);
    }catch(e){setError(e instanceof Error&&e.message.includes('로그인')?e.message:'토스 앱에서 다시 로그인해 주세요. 연결이 취소됐거나 지연됐어요.')}
    finally{setBusy(false)}
  }
  if(mode==='device')return <div key="device">{children(null)}</div>;
  if(mode==='toss'&&session?.photoSpace)return <div key={session.photoSpace}>{children(session.photoSpace)}</div>;
  return <main className="mobile-app account-gate"><section><span className="eyebrow">여행샬롱</span><h1>내 발걸음이<br/>새로운 발견이 되는 곳.</h1><G1Illustration name="travel-rabbit" eager/><p>{mode==='loading'?'여행 지도를 준비하고 있어요…':'사진을 나누고, 좋아하는 장소를 함께 키워요.'}</p>
    {mode==='toss'&&<button className="primary full" onClick={()=>void login()} disabled={busy}>{busy?'연결하는 중…':'토스로 시작하기'}</button>}
    {mode==='error'&&<button className="secondary full" onClick={()=>void configure()}>연결 다시 확인</button>}
    {error&&<p role="alert" className="inline-error">{error}</p>}
  </section></main>;
}
export function TossAccountButton(){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  if(!getAccountSession())return null;
  async function logout(){
    setBusy(true);setError('');
    try{const r=await apiFetch('/api/v2/auth/logout',{method:'POST',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();setAccountSession(null)}
    catch{setError('로그아웃 연결이 지연되고 있어요. 다시 눌러 주세요.')}
    finally{setBusy(false)}
  }
  return <div className="account-status"><span>토스 계정으로 연결됨</span><button className="text-button" disabled={busy} onClick={()=>void logout()}>로그아웃</button>{error&&<p role="alert">{error}</p>}</div>;
}
