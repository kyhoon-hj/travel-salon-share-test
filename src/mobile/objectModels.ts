import * as THREE from 'three';
import { OBJECT_KINDS,type CommunityObject } from './communityObjects';
/** Small procedural silhouettes: at most five floors and a crown, no textures or animation loop. */
export function objectModel(object:CommunityObject){
  const root=new THREE.Group(),level=Math.max(1,object.level),spec=OBJECT_KINDS[object.kind];
  const body=new THREE.MeshStandardMaterial({color:spec.color,roughness:.7}),cream=new THREE.MeshStandardMaterial({color:'#fff0cf',roughness:.8}),gold=new THREE.MeshStandardMaterial({color:'#e9be64',metalness:.35,roughness:.45});
  const geos:THREE.BufferGeometry[]=[];
  const add=(geo:THREE.BufferGeometry,mat:THREE.Material,x:number,y:number,z:number)=>{geos.push(geo);const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);root.add(mesh);return mesh};
  add(new THREE.CylinderGeometry(.8,.9,.16,12),cream,0,.08,0);
  const height=.65+level*.2;
  if(object.kind==='landmark'){
    add(new THREE.BoxGeometry(1.05,height,1.05),body,0,.16+height/2,0);
    for(let i=0;i<level;i++){add(new THREE.BoxGeometry(1.18,.07,1.18),cream,0,.45+i*.23,0);}
    add(new THREE.ConeGeometry(.82,.45,4),gold,0,height+.36,0).rotation.y=Math.PI/4;
    if(level>=3){for(const x of [-.65,.65])add(new THREE.CylinderGeometry(.13,.18,height*.8,8),cream,x,height*.4+.16,0);}
  }else if(object.kind==='food'){
    add(new THREE.BoxGeometry(1.3,height*.7,.95),body,0,height*.35+.16,0);
    add(new THREE.BoxGeometry(1.48,.13,1.12),gold,0,height*.7+.25,0);
    for(let i=0;i<level+1;i++){add(new THREE.BoxGeometry(.13,.3,.08),cream,-.5+i/(level+1),height*.7+.12,.6);}
    add(new THREE.BoxGeometry(.32,.48,.05),cream,0,.4,.5);
    if(level>=3)add(new THREE.BoxGeometry(.85,.32,.65),cream,0,height*.7+.48,0);
  }else if(object.kind==='special'){
    for(let i=0;i<level;i++)add(new THREE.CylinderGeometry(.65-i*.07,.75-i*.07,.16,6),body,0,.22+i*.16,0);
    add(new THREE.OctahedronGeometry(.44+level*.025),gold,0,.75+level*.16,0);
  }else{
    add(new THREE.CylinderGeometry(.65,.68,height*.6,12),cream,0,height*.3+.16,0);
    add(new THREE.ConeGeometry(.85,.65+level*.06,12),body,0,height*.6+.5,0);
    add(new THREE.CylinderGeometry(.025,.025,.5,6),gold,0,height*.6+1.0,0);
    add(new THREE.BoxGeometry(.3,.18,.035),body,.15,height*.6+1.15,0);
  }
  if(level>=4){for(const x of [-.65,.65])add(new THREE.OctahedronGeometry(.13),gold,x,.32,.65);}
  if(level===5){for(let i=0;i<5;i++){const a=i*Math.PI*2/5;add(new THREE.ConeGeometry(.09,.28,5),gold,Math.cos(a)*.22,2.45,Math.sin(a)*.22);}add(new THREE.TorusGeometry(.25,.055,6,12),gold,0,2.28,0).rotation.x=Math.PI/2;}
  root.userData.dispose=()=>{geos.forEach(g=>g.dispose());body.dispose();cream.dispose();gold.dispose()};
  return root;
}
