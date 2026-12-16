import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {markerPalette} from './mapMarkerPalette';
import type {G1MapKind,PlaceOrigin} from './g1MapStyle';

/** Original low-poly models authored from the supplied G1 visual reference. Y is up. */
export function createG1MapModel(kind:G1MapKind,level=0,origin:PlaceOrigin='salon'){
  const root=new THREE.Group(),geos=new Set<THREE.BufferGeometry>();
  const palette = markerPalette[kind];
  const traveler=origin==='traveler';
  const colors={mint:traveler?0xa780d7:palette.face,mintDark:traveler?0x613e9c:palette.shade,cream:0xfff9e6,stone:traveler?0x40255f:0x2c4050,wood:0xefc991,woodDark:0xb08752,gold:0xe8be58,leaf:0xa9d67c,glass:0x54b79e,ribbon:0xffaac9};
  const mats=Object.fromEntries(Object.entries(colors).map(([k,color])=>[k,new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.055,roughness:.85,metalness:0,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})])) as Record<keyof typeof colors,THREE.MeshStandardMaterial>;
  const add=(geo:THREE.BufferGeometry,mat:keyof typeof colors,x:number,y:number,z:number)=>{geos.add(geo);const mesh=new THREE.Mesh(geo,mats[mat]);mesh.position.set(x,y,z);root.add(mesh);return mesh};
  const box=(w:number,h:number,d:number,mat:keyof typeof colors,x:number,y:number,z:number)=>add(new THREE.BoxGeometry(w,h,d),mat,x,y,z);
  const post=(r:number,h:number,mat:keyof typeof colors,x:number,y:number,z:number)=>add(new THREE.CylinderGeometry(r,r,h,8),mat,x,y,z);
  const roof=(y:number,w:number,d:number)=>{
    const shape=new THREE.Shape();shape.moveTo(-w/2,0);shape.lineTo(0,.36);shape.lineTo(w/2,0);shape.closePath();
    const mesh=add(new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false}),'mint',0,y,-d/2);
    box(w+.12,.08,d+.12,'cream',0,y-.03,0);return mesh;
  };
  add(new THREE.CylinderGeometry(.92,.98,.13,24),'stone',0,.065,0);
  add(new THREE.CylinderGeometry(.89,.92,.055,24),'mintDark',0,.15,0);
  add(new THREE.TorusGeometry(.93,.039,6,32),'cream',0,.15,0).rotation.x=Math.PI/2;
  if(traveler) {
    for(const x of [-.72,.72]) {
      add(new THREE.SphereGeometry(.155,8,6),'ribbon',x,.30,.48);
      const ear=add(new THREE.SphereGeometry(.15,8,6),'mint',x,.51,.48);
      ear.scale.set(.68,1.9,.76);
      ear.rotation.z=x*.4;
      if(level>=3)add(new THREE.OctahedronGeometry(.18),'gold',x,.52,-.46);
    }
    if(level>=4) add(new THREE.TorusGeometry(.92,.045,6,24),'ribbon',0,.25,0).rotation.x=Math.PI/2;
  }
  if(kind==='museum'){
    box(1.5,.12,1.28,'cream',0,.24,0);box(1.28,1.12,1.02,'cream',0,.85,-.08);
    box(.34,.68,.035,'mintDark',0,.65,.45);
    for(const x of [-.54,-.23,.23,.54]){post(.065,.97,'cream',x,.84,.57);box(.18,.1,.18,'stone',x,.36,.57);box(.18,.1,.18,'cream',x,1.34,.57);}
    // Recessed window bays repeat on the side and rear facades.
    for(const x of [-.65,.65])for(const z of [-.36,.06]){
      box(.04,.55,.24,'stone',x,.87,z);
      box(.07,.065,.32,'cream',x,.58,z);
    }
    for(const x of [-.4,0,.4]){
      box(.22,.53,.04,'stone',x,.87,-.595);
      box(.28,.07,.09,'cream',x,.58,-.595);
    }
    roof(1.48,1.65,1.5);box(1.05,.08,.25,'stone',0,.2,.77);box(.9,.07,.18,'cream',0,.27,.64);
    add(new THREE.SphereGeometry(.13,8,6),'leaf',.77,.3,.42);
  }else if(kind==='pavilion'){
    box(1.52,.16,1.42,'woodDark',0,.27,0);
    for(let i=0;i<9;i++)box(.153,.045,1.42,'wood',-.68+i*.17,.37,0);
    for(const x of [-.64,.64])for(const z of [-.57,.57])box(.105,1.78,.105,'wood',x,1.23,z);
    box(1.48,.13,1.38,'wood',0,1.6,0);
    for(const x of [-.66,.66]){box(.07,.065,1.33,'wood',x,1.99,0);for(const z of [-.4,-.13,.13,.4])box(.04,.34,.04,'wood',x,1.8,z);}
    box(1.32,.065,.07,'wood',0,1.99,-.6);
    // Braces make the upper deck read as a timber lookout from either side.
    for(const x of [-.64,.64])for(const direction of [-1,1]){
      const brace=box(.065,1.54,.08,'woodDark',x,.98,0);
      brace.rotation.x=direction*.77;
    }
    for(let i=0;i<9;i++)box(.12,.07,1.65,'mint',-.72+i*.18,2.25,0);
    for(const z of [-.64,.64])box(1.68,.09,.09,'mintDark',0,2.18,z);
    for(let i=0;i<4;i++)box(.7,.075,.18,'wood',0,.2+i*.06,.91-i*.13);
  }else if(traveler&&kind==='shop'){
    box(1.32,1.15,1.07,'cream',0,.84,0);
    box(.34,.57,.04,'mintDark',.29,.56,.55);
    box(.39,.29,.06,'glass',-.24,.70,.55);
    box(.48,.07,.12,'wood',-.24,.52,.6);
    for(let i=0;i<6;i++)box(.227,.13,.75,i%2?'cream':'ribbon',-.57+i*.228,1.28,.43).rotation.x=.17;
    roof(1.45,1.48,1.19);
  }else if(traveler&&kind==='event'){
    add(new THREE.CylinderGeometry(.65,.73,.81,12),'cream',0,.62,0);
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3;
      const stripe=box(.17,.74,.08,'mint',Math.sin(angle)*.68,.62,Math.cos(angle)*.68);
      stripe.rotation.y=angle;
    }
    add(new THREE.ConeGeometry(.83,.76,12),'ribbon',0,1.40,0);
    post(.037,.25,'mintDark',0,1.88,0);
    box(.25,.13,.04,'mint',.12,1.98,0);
  }else{
    const shape=new THREE.Shape();shape.moveTo(0,.28);shape.bezierCurveTo(-.2,.55,-.67,1.03,-.67,1.55);shape.bezierCurveTo(-.67,2.39,.67,2.39,.67,1.55);shape.bezierCurveTo(.67,1.03,.2,.55,0,.28);
    add(new THREE.ExtrudeGeometry(shape,{depth:.25,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.055,bevelThickness:.06,curveSegments:10}),'mint',0,0,-.125);
    if(kind==='place'){
      // A location ring reads from either side as the map rotates.
      for (const z of [-.19, .19]) {
        add(new THREE.TorusGeometry(.245, .065, 6, 24), 'cream', 0, 1.52, z);
      }
    }else if(kind==='shop'){
      box(.78,.53,.075,'cream',0,1.47,.24);box(.22,.4,.035,'mintDark',.13,1.39,.3);
      for(let i=0;i<5;i++)box(.165,.19,.19,i%2?'cream':'wood',-.33+i*.165,1.8,.28);
    }else{
      box(.76,.62,.13,'cream',0,1.45,.25);box(.09,.7,.17,'gold',0,1.48,.27);box(.85,.09,.17,'gold',0,1.62,.27);
      for(const x of [-.15,.15]){const loop=add(new THREE.TorusGeometry(.14,.035,5,12),'gold',x,1.94,.3);loop.rotation.z=x>0?-.4:.4;}
    }
  }
  // Growth comes from the server. The five tiers add gold accents to the same model.
  if(level>0){add(new THREE.TorusGeometry(.87,.035,5,24),'gold',0,.185,0).rotation.x=Math.PI/2;
    for(let i=0;i<Math.min(5,level);i++)add(new THREE.SphereGeometry(.055,6,4),'gold',(i-(level-1)/2)*.19,.24,.82);
  }
  if(level===5) {
    const top=new THREE.Box3().setFromObject(root).max.y;
    const gem=add(new THREE.OctahedronGeometry(.22),'gold',0,top+.17,0);
    gem.scale.y=1.36;
  }
  // Merge static parts by material: only a handful of draw calls per object.
  const pieces=[...root.children] as THREE.Mesh[];
  for(const material of Object.values(mats)){
    const parts=pieces.filter(p=>p.material===material);if(!parts.length)continue;
    const transformed=parts.map(p=>{p.updateMatrix();const g=p.geometry.index?p.geometry.toNonIndexed():p.geometry.clone();return g.applyMatrix4(p.matrix);});
    const merged=mergeGeometries(transformed,false);transformed.forEach(g=>g.dispose());
    if(merged){geos.add(merged);for(const p of parts){root.remove(p);p.geometry.dispose();geos.delete(p.geometry);}root.add(new THREE.Mesh(merged,material));}
  }
  // One thin, unlit edge pass keeps the silhouette legible over aerial imagery.
  const edgeParts=(root.children as THREE.Mesh[]).filter(mesh=>mesh.material===mats.mint&&kind!=='pavilion').map(mesh=>new THREE.EdgesGeometry(mesh.geometry,35));
  const edgeGeometry=edgeParts.length?mergeGeometries(edgeParts,false):null;edgeParts.forEach(g=>g.dispose());
  const edgeMaterial=new THREE.LineBasicMaterial({color:0xfffdf0,toneMapped:false});
  if(edgeGeometry){geos.add(edgeGeometry);const edges=new THREE.LineSegments(edgeGeometry,edgeMaterial);edges.raycast=()=>{};root.add(edges);}
  root.userData.kind=kind;root.userData.level=level;
  root.userData.dispose=()=>{geos.forEach(g=>g.dispose());Object.values(mats).forEach(m=>m.dispose());edgeMaterial.dispose();};
  return root;
}
