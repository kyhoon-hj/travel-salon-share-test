import {spawn, type ChildProcessWithoutNullStreams} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {type ContentLanguage, type FieldTranslation} from '../src/mobile/contentTranslation.ts';

const modelHome = path.resolve(process.env.TRAVEL_TRANSLATION_HOME?.trim()||'.setup/travel-translation');
const python = process.env.TRAVEL_TRANSLATION_PYTHON?.trim()||(process.platform==='win32'?'python':'python3');
const waiting = new Map<number,{finish:(result?:FieldTranslation)=>void}>();
const cache = new Map<string, FieldTranslation>();
const pending = new Map<string, Promise<FieldTranslation>>();
let worker:ChildProcessWithoutNullStreams|null=null;
let sequence=0;

export function stopTranslationWorker() { worker?.kill(); }

export function translationLanguages():ContentLanguage[] {
  if (!existsSync(path.join(modelHome,'python','ctranslate2'))) return [];
  const present=(lang:string)=>[`${lang}_en`,`en_${lang}`].every(pair=>existsSync(path.join(modelHome,'models',pair,'installed.json')));
  const languages:ContentLanguage[]=[];
  if(present('ko'))languages.push('ko');
  if(present('ja'))languages.push('ja');
  if(present('zh'))languages.push('zh-Hans','zh-Hant');
  if(existsSync(path.join(modelHome,'python','py3langid'))) {
    const bpeReady=['sacremoses','subword_nmt'].every(name=>existsSync(path.join(modelHome,'python',name)));
    for(const language of ['es','fr','vi','th','id'] as const) {
      if(present(language)&&(bpeReady||language!=='es'&&language!=='id')) languages.push(language);
    }
  }
  return languages.length?['en',...languages]:[];
}

function translationWorker() {
  if(worker) return worker;
  const child=spawn(python,['-s',path.resolve('scripts/travel-translation-worker.py')],{cwd:modelHome,windowsHide:true,stdio:'pipe'});
  worker=child;
  const lines=createInterface({input:child.stdout});
  lines.on('line',line=>{
    try {const {id,result}=JSON.parse(line);waiting.get(id)?.finish(result);} catch { /* Ignore non-protocol output. */ }
  });
  // Model errors are reported to the caller without logging any diary text.
  child.stderr.resume();
  child.stdin.on('error',()=>child.kill());
  const close=()=>{
    if (worker!==child) return;
    worker=null;lines.close();waiting.forEach(item=>item.finish());
  };
  child.once('error',close);child.once('close',close);
  return child;
}

export class TranslationBusy extends Error {}

export async function translateFields(fields:string[],target:ContentLanguage,source?:ContentLanguage) {
  if(!translationLanguages().includes(target)) throw Error('Translation unavailable');
  const key=createHash('sha256').update(JSON.stringify([target,source,fields])).digest('hex');
  const hit=cache.get(key);
  if(hit) return hit;
  const active=pending.get(key);
  if(active) return active;
  if(pending.size>=4) throw new TranslationBusy();
  const task=new Promise<FieldTranslation>((resolve,reject)=>{
    const id=++sequence;
    const child=translationWorker();
    const timer=setTimeout(()=>{waiting.get(id)?.finish();child.kill();},40000);
    waiting.set(id,{finish(result){
      clearTimeout(timer);waiting.delete(id);
      if(!result||!Array.isArray(result.fields)||result.fields.length!==fields.length) reject(Error('Translation unavailable'));
      else resolve(result);
    }});
    child.stdin.write(JSON.stringify({id,fields,target,source})+'\n','utf8');
  }).then(result=>{
    if(cache.size>=128)cache.delete(cache.keys().next().value!);
    cache.set(key,result);return result;
  }).finally(()=>pending.delete(key));
  pending.set(key,task);
  return task;
}
