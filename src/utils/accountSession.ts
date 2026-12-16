export type AccountSession={token:string;ownerKey:string;expiresAt:number;photoSpace?:string};
const KEY='oneworld-toss-session-v1';
let current:AccountSession|null=null;
try{const value=JSON.parse(sessionStorage.getItem(KEY)||'null');if(value&&/^[a-f0-9]{64}$/.test(value.token)&&/^toss-[a-f0-9]{40}$/.test(value.ownerKey)&&value.expiresAt>Date.now())current=value}catch{/* A disabled storage still allows a session in memory. */}
export function getAccountSession(){return current&&current.expiresAt>Date.now()?current:null}
export function setAccountSession(value:AccountSession|null){
  current=value;
  try{if(value)sessionStorage.setItem(KEY,JSON.stringify(value));else sessionStorage.removeItem(KEY)}catch{/* Memory session remains usable. */}
  if(typeof window!=='undefined')window.dispatchEvent(new Event('oneworld-account-changed'));
}
