import {useEffect,useRef,useState} from 'react';
import {X,RotateCcw,RotateCw,Scan,ZoomIn,ZoomOut} from 'lucide-react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {G1Illustration,G1_LABELS,G1_MODELS,type G1Model} from './G1Illustration';

export default function G1ModelViewer({initial='travel-rabbit',onClose}:{initial?:G1Model;onClose:()=>void}){
  const [model,setModel]=useState<G1Model>(initial),[status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
  const [retry,setRetry]=useState(0);
  const host=useRef<HTMLDivElement>(null),cameraActions=useRef<{reset:()=>void;zoom:(amount:number)=>void;rotate:(radians:number)=>void}|null>(null);
  const close=useRef<HTMLButtonElement>(null);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;close.current?.focus();return()=>previous?.focus()},[]);
  useEffect(()=>{
    const element=host.current;if(!element)return;let disposed=false,renderer:THREE.WebGLRenderer|undefined,controls:OrbitControls|undefined,observer:ResizeObserver|undefined;
    const abort=new AbortController(),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,.01,100);
    const disposeScene=(root:THREE.Object3D)=>{const geos=new Set<THREE.BufferGeometry>(),mats=new Set<THREE.Material>();root.traverse(o=>{if(o instanceof THREE.Mesh){geos.add(o.geometry);(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>mats.add(m))}});geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose())};
    setStatus('loading');cameraActions.current=null;
    try{
      renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;renderer.domElement.setAttribute('aria-label',`${G1_LABELS[model]} 3D 보기`);element.append(renderer.domElement);
      scene.add(new THREE.HemisphereLight(0xfff9ed,0x667968,2.6));const key=new THREE.DirectionalLight(0xfff4dc,3);key.position.set(4,6,5);scene.add(key);const fill=new THREE.DirectionalLight(0xd9eee7,1.5);fill.position.set(-3,2,-4);scene.add(fill);
      const initialView=model==='travel-rabbit'?new THREE.Vector3(.55,.36,4.8):new THREE.Vector3(3,2.2,4);camera.position.copy(initialView);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;controls.enablePan=false;controls.minDistance=1.6;controls.maxDistance=9;
      const render=()=>{if(!disposed&&renderer)renderer.render(scene,camera)};
      controls.addEventListener('change',render);
      const resize=()=>{const {width,height}=element.getBoundingClientRect();if(!width||!height||!renderer)return;camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height);render()};
      observer=new ResizeObserver(resize);observer.observe(element);
      const vertical=new THREE.Vector3(0,1,0);
      cameraActions.current={
        reset:()=>{camera.position.copy(initialView);controls?.target.set(0,0,0);controls?.update();render();},
        zoom:amount=>{camera.position.multiplyScalar(amount);controls?.update();render();},
        rotate:radians=>{camera.position.applyAxisAngle(vertical,radians);controls?.update();render();},
      };
      void fetch(`/assets/g1/${model}.glb`,{signal:abort.signal}).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()}).then(bytes=>new GLTFLoader().parseAsync(bytes,'')).then(gltf=>{
        if(disposed){disposeScene(gltf.scene);return}
        const box=new THREE.Box3().setFromObject(gltf.scene),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),scale=2.5/Math.max(size.x,size.y,size.z);
        gltf.scene.scale.setScalar(scale);gltf.scene.position.copy(center).multiplyScalar(-scale);scene.add(gltf.scene);setStatus('ready');resize();
      }).catch(()=>{if(!disposed)setStatus('error')});
    }catch{setStatus('error')}
    return()=>{disposed=true;abort.abort();observer?.disconnect();controls?.dispose();disposeScene(scene);renderer?.dispose();renderer?.forceContextLoss();renderer?.domElement.remove();cameraActions.current=null};
  },[model,retry]);
  const ready=status==='ready';
  return <div className="sheet-backdrop" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}if(e.key==='Tab'){const items=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}}}>
    <section className="sheet g1-viewer" role="dialog" aria-modal="true" aria-label="여행 소품 둘러보기">
      <header className="sheet-header"><div><span className="eyebrow">여행살롱</span><h2>{G1_LABELS[model]}</h2></div><button ref={close} className="icon-button" aria-label="닫기" onClick={onClose}><X/></button></header>
      <div className="g1-model-stage" ref={host}>{!ready&&<div className="g1-model-fallback"><G1Illustration name={model}/><p role="status">{status==='loading'?'여행 친구를 불러오고 있어요…':'3D 보기를 열지 못했어요.'}</p></div>}</div>
      {ready&&<p className="g1-model-hint">그림을 끌거나 아래 버튼으로 돌려보세요.</p>}
      {status==='error'&&<button type="button" className="secondary full" onClick={()=>setRetry(n=>n+1)}>3D 다시 불러오기</button>}
      <div className="g1-model-controls" role="group" aria-label="3D 시점 조작">
        <button type="button" className="secondary" disabled={!ready} aria-label="왼쪽으로 돌리기" onClick={()=>cameraActions.current?.rotate(-Math.PI/8)}><RotateCcw size={18} aria-hidden="true"/>왼쪽</button>
        <button type="button" className="secondary" disabled={!ready} aria-label="오른쪽으로 돌리기" onClick={()=>cameraActions.current?.rotate(Math.PI/8)}><RotateCw size={18} aria-hidden="true"/>오른쪽</button>
        <button type="button" className="secondary" disabled={!ready} aria-label="확대" onClick={()=>cameraActions.current?.zoom(.8)}><ZoomIn size={18} aria-hidden="true"/>확대</button>
        <button type="button" className="secondary" disabled={!ready} aria-label="축소" onClick={()=>cameraActions.current?.zoom(1.25)}><ZoomOut size={18} aria-hidden="true"/>축소</button>
        <button type="button" className="secondary" disabled={!ready} aria-label="원래 시점" onClick={()=>cameraActions.current?.reset()}><Scan size={18} aria-hidden="true"/>초기화</button>
      </div>
      <div className="g1-model-options">{G1_MODELS.map(item=><button key={item} aria-pressed={model===item} onClick={()=>setModel(item)}><G1Illustration name={item}/><span>{G1_LABELS[item]}</span></button>)}</div>
    </section>
  </div>;
}
