import { getAccountSession,setAccountSession } from './accountSession';
// Only a configured API origin receives the app session. Device photos and external URLs use plain fetch.
const configuredBase=import.meta.env?.VITE_API_BASE_URL?.trim()||'';
function validatedBase(){
  if(!configuredBase)return '';
  const url=new URL(configuredBase);
  if((url.protocol!=='https:'&&!(['localhost','127.0.0.1'].includes(url.hostname)&&url.protocol==='http:'))||url.pathname!=='/'||url.username||url.password||url.search||url.hash)throw Error('VITE_API_BASE_URL must be an HTTPS origin');
  return url.origin;
}
const base=validatedBase();
export function apiAssetUrl(path:string){return path.startsWith('/uploads/')||path.startsWith('/seed-images/')||path.startsWith('/api/')?base+path:path}
export async function apiFetch(path:string,init:RequestInit={},photoSpace?:string|null){
  if(!path.startsWith('/api/'))throw Error('API path required');
  const session=getAccountSession(),headers=new Headers(init.headers);
  if(photoSpace!==undefined && (session?.photoSpace??null)!==photoSpace)throw Error('계정이 바뀌었어요. 다시 열어 주세요.');
  if(session&&!headers.has('Authorization'))headers.set('Authorization','Bearer '+session.token);
  const response=await fetch(base+path,{...init,headers});
  if(response.status===401&&session&&getAccountSession()?.token===session.token&&!path.startsWith('/api/v2/admin/'))setAccountSession(null);
  return response;
}
