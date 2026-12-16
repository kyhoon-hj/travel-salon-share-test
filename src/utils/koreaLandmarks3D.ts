import * as maplibregl from 'maplibre-gl';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildingMaterialSet } from './buildingTextures';

export interface KoreanLandmark3DDef {
  id: string;
  placeId: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
  excludeRadiusMeters: number;
  defaultZoom: number;
  defaultPitch: number;
  defaultBearing: number;
}

export const KOREAN_LANDMARKS_3D: KoreanLandmark3DDef[] = [
  {
    id: 'landmark-n-seoul-tower',
    placeId: 'place-seoul-namsan',
    name: 'N서울타워 (남산)',
    city: '서울특별시 용산구',
    lat: 37.5512,
    lng: 126.9882,
    excludeRadiusMeters: 70,
    defaultZoom: 15.6,
    defaultPitch: 64,
    defaultBearing: -24,
  },
  {
    id: 'landmark-lotte-world-tower',
    placeId: 'place-seoul-lotte-tower',
    name: '롯데월드타워 (잠실 123층)',
    city: '서울특별시 송파구',
    lat: 37.5125,
    lng: 127.1025,
    excludeRadiusMeters: 115,
    defaultZoom: 15.3,
    defaultPitch: 65,
    defaultBearing: -32,
  },
  {
    id: 'landmark-suwon-janganmun',
    placeId: 'place-suwon-janganmun',
    name: '수원 화성 장안문 (북문)',
    city: '경기도 수원시',
    lat: 37.2913,
    lng: 127.0117,
    excludeRadiusMeters: 62,
    defaultZoom: 16.4,
    defaultPitch: 62,
    defaultBearing: 18,
  },
  {
    id: 'landmark-gyeongbokgung',
    placeId: 'place-seoul-gyeongbokgung',
    name: '경복궁 근정전',
    city: '서울특별시 종로구',
    lat: 37.5786,
    lng: 126.977,
    excludeRadiusMeters: 95,
    defaultZoom: 16.0,
    defaultPitch: 60,
    defaultBearing: -8,
  },
  {
    id: 'landmark-gwangan-bridge',
    placeId: 'place-busan-gwangan-bridge',
    name: '부산 광안대교 (다이아몬드 브리지)',
    city: '부산광역시 수영구·해운대구',
    lat: 35.1464,
    lng: 129.1288,
    excludeRadiusMeters: 90,
    defaultZoom: 14.6,
    defaultPitch: 64,
    defaultBearing: 28,
  },
];

export interface LandmarkInstanceRef {
  def: KoreanLandmark3DDef;
  group: THREE.Group;
  elevation: number;
}

function makeMat(
  color: number,
  roughness: number,
  metalness: number,
  emissive?: number,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive !== undefined ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity,
    side: THREE.DoubleSide,
  });
}

function buildNSeoulTower(materials: BuildingMaterialSet): THREE.Group {
  const root = new THREE.Group();

  const stoneMat = makeMat(0x64748b, 0.78, 0.15);
  const shaftMat = makeMat(0xcbd5e1, 0.45, 0.35);
  const darkMetalMat = makeMat(0x1e293b, 0.35, 0.75);
  const obsGlassMat = makeMat(0x38bdf8, 0.15, 0.65, 0x38bdf8, 0.35);
  const crownGlowMat = makeMat(0x2dd4bf, 0.2, 0.5, 0x2dd4bf, 0.5);
  const beaconMat = makeMat(0xf59e0b, 0.2, 0.4, 0xf59e0b, 0.75);
  materials.landmarkEmissiveMaterials.push(obsGlassMat, crownGlowMat, beaconMat);

  // Octagonal plaza plinth (2-tier concrete base)
  const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(28, 32, 8, 8), stoneMat);
  plinth1.position.y = 4;
  root.add(plinth1);

  const plinth2 = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 12, 8), darkMetalMat);
  plinth2.position.y = 14;
  root.add(plinth2);

  // Main concrete tower shaft (20m..155m)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 7.2, 136, 16), shaftMat);
  shaft.position.y = 88;
  root.add(shaft);

  // Vertical architectural ribs along shaft
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.4, 134, 1.4), darkMetalMat);
    rib.position.set(Math.cos(angle) * 6.4, 88, Math.sin(angle) * 6.4);
    root.add(rib);
  }

  // Lower observation pod deck
  const podLower = new THREE.Mesh(new THREE.CylinderGeometry(17.5, 11.5, 10, 24), darkMetalMat);
  podLower.position.y = 158;
  root.add(podLower);

  // Illuminated observation glass ring
  const podGlass = new THREE.Mesh(new THREE.CylinderGeometry(18.2, 18.2, 7.5, 24), obsGlassMat);
  podGlass.position.y = 166;
  root.add(podGlass);

  // Upper observation cap + glowing ring
  const podCap = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 18.0, 9, 24), shaftMat);
  podCap.position.y = 174;
  root.add(podCap);

  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.85, 10, 32), crownGlowMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 171.5;
  root.add(glowRing);

  // Upper spire & transmission mast up to 236m
  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.2, 24, 12), darkMetalMat);
  spireBase.position.y = 190;
  root.add(spireBase);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.4, 38, 10), shaftMat);
  antenna.position.y = 219;
  root.add(antenna);

  const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(2.0, 12, 12), beaconMat);
  topBeacon.position.y = 238;
  root.add(topBeacon);

  return root;
}

function buildLotteWorldTower(materials: BuildingMaterialSet): THREE.Group {
  const root = new THREE.Group();

  // Reuse glass wall texture scaled nicely to 555m mega-tall facade
  const towerGlassMat = materials.glassTowerWall.clone();
  towerGlassMat.vertexColors = false;
  towerGlassMat.color = new THREE.Color(0xcbd5e1);
  materials.landmarkEmissiveMaterials.push(towerGlassMat);

  const podiumMat = makeMat(0x475569, 0.55, 0.45);
  const frameRibMat = makeMat(0x94a3b8, 0.3, 0.8);
  const lanternGlowMat = makeMat(0xfef3c7, 0.2, 0.4, 0xfde68a, 0.55);
  materials.landmarkEmissiveMaterials.push(lanternGlowMat);

  // Commercial base podium
  const podium = new THREE.Mesh(new THREE.BoxGeometry(82, 34, 82), podiumMat);
  podium.position.y = 17;
  podium.rotation.y = Math.PI / 8;
  root.add(podium);

  // Tapered main 123-story square-chamfered glass shaft (34m -> 495m)
  const shaftGeo = new THREE.CylinderGeometry(11.5, 34, 462, 8);
  const uvAttr = shaftGeo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setXY(i, uvAttr.getX(i) * 112, uvAttr.getY(i) * 462);
  }
  uvAttr.needsUpdate = true;
  const shaft = new THREE.Mesh(shaftGeo, towerGlassMat);
  shaft.position.y = 265;
  shaft.rotation.y = Math.PI / 8;
  root.add(shaft);

  // Vertical metallic corner mullions tracing the sleek taper
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.3, 465, 6), frameRibMat);
    pillar.position.set(Math.cos(a) * 22.5, 265, Math.sin(a) * 22.5);
    // Tilt inward to follow taper
    pillar.rotation.z = Math.cos(a) * 0.048;
    pillar.rotation.x = -Math.sin(a) * 0.048;
    root.add(pillar);
  }

  // Twin V-split upper lantern crown (495m -> 555m)
  for (const side of [-1, 1]) {
    const prong = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 6.2, 62, 4), frameRibMat);
    prong.position.set(side * 5.2, 524, 0);
    prong.rotation.z = side * -0.055;
    root.add(prong);
  }

  const lanternCore = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 8.0, 44, 8), lanternGlowMat);
  lanternCore.position.y = 516;
  root.add(lanternCore);

  return root;
}

function buildJanganmunGate(materials: BuildingMaterialSet): THREE.Group {
  const root = new THREE.Group();

  const graniteMat = makeMat(0x9ca3af, 0.85, 0.08);
  const rampartMat = makeMat(0x7c8594, 0.88, 0.06);
  const crimsonWoodMat = makeMat(0x8b3226, 0.65, 0.12);
  const roofTileMat = makeMat(0x27313d, 0.55, 0.2);
  const ridgeAccentMat = makeMat(0x475569, 0.5, 0.25);
  const lanternMat = makeMat(0xfde68a, 0.3, 0.1, 0xf59e0b, 0.45);
  materials.landmarkEmissiveMaterials.push(lanternMat);

  // Granite Hongye fortress stone platform (육축)
  const stoneBase = new THREE.Mesh(new THREE.BoxGeometry(34, 9.5, 18), graniteMat);
  stoneBase.position.y = 4.75;
  root.add(stoneBase);

  // Arched portal passage dark recess
  const portalVoid = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.2, 18.4), makeMat(0x111827, 0.9, 0.05));
  portalVoid.position.y = 3.1;
  root.add(portalVoid);

  // Outer Ongseong semi-circular defensive rampart wall
  const ongseong = new THREE.Mesh(
    new THREE.CylinderGeometry(20, 21, 7.5, 18, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
    rampartMat,
  );
  ongseong.position.set(0, 3.75, 10);
  root.add(ongseong);

  // Flanking fortress walls along East & West
  for (const dir of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(44, 6.8, 4.2), rampartMat);
    wall.position.set(dir * 38, 3.4, 0);
    root.add(wall);
  }

  // 1st floor wooden pavilion (누각 1층)
  const floor1 = new THREE.Mesh(new THREE.BoxGeometry(25, 4.8, 12.5), crimsonWoodMat);
  floor1.position.y = 11.9;
  root.add(floor1);

  // 1st floor eaves (팔작 기와 처마)
  const roof1 = new THREE.Mesh(new THREE.ConeGeometry(21, 3.4, 4), roofTileMat);
  roof1.rotation.y = Math.PI / 4;
  roof1.scale.set(1.38, 1, 0.82);
  roof1.position.y = 15.8;
  root.add(roof1);

  // 2nd floor pavilion (누각 2층)
  const floor2 = new THREE.Mesh(new THREE.BoxGeometry(19, 4.2, 9.5), crimsonWoodMat);
  floor2.position.y = 18.2;
  root.add(floor2);

  // 2nd floor upper sweeping Paljak roof
  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(16.5, 4.2, 4), roofTileMat);
  roof2.rotation.y = Math.PI / 4;
  roof2.scale.set(1.42, 1, 0.82);
  roof2.position.y = 22.0;
  root.add(roof2);

  // Roof ridge beam (용마루)
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.8, 0.9), ridgeAccentMat);
  ridge.position.y = 24.0;
  root.add(ridge);

  // Subtle fortress illumination lanterns
  for (const lx of [-10, 10]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.9), lanternMat);
    lamp.position.set(lx, 10.3, 8.2);
    root.add(lamp);
  }

  return root;
}

function buildGyeongbokgungGeunjeongjeon(materials: BuildingMaterialSet): THREE.Group {
  const root = new THREE.Group();

  const whiteGraniteMat = makeMat(0xcbd5e1, 0.82, 0.08);
  const crimsonMat = makeMat(0x943528, 0.62, 0.14);
  const darkWoodMat = makeMat(0x3f2d27, 0.72, 0.1);
  const giwaRoofMat = makeMat(0x28323e, 0.52, 0.22);
  const royalGoldGlow = makeMat(0xfbbf24, 0.35, 0.45, 0xf59e0b, 0.32);
  materials.landmarkEmissiveMaterials.push(royalGoldGlow);

  // Courtyard stone paving (조정)
  const courtyard = new THREE.Mesh(new THREE.BoxGeometry(74, 0.6, 86), makeMat(0x64748b, 0.9, 0.05));
  courtyard.position.set(0, 0.3, 18);
  root.add(courtyard);

  // Lower & Upper Woldae royal granite terraces (2단 월대)
  const woldae1 = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 40), whiteGraniteMat);
  woldae1.position.y = 1.4;
  root.add(woldae1);

  const woldae2 = new THREE.Mesh(new THREE.BoxGeometry(42, 2.2, 32), whiteGraniteMat);
  woldae2.position.y = 3.6;
  root.add(woldae2);

  // Main throne hall lower level
  const hall1 = new THREE.Mesh(new THREE.BoxGeometry(30, 6.2, 21), crimsonMat);
  hall1.position.y = 7.8;
  root.add(hall1);

  // Lower sweeping tiled roof
  const roof1 = new THREE.Mesh(new THREE.ConeGeometry(27, 4.4, 4), giwaRoofMat);
  roof1.rotation.y = Math.PI / 4;
  roof1.scale.set(1.36, 1, 0.96);
  roof1.position.y = 12.6;
  root.add(roof1);

  // Upper level & upper Paljak roof (중층)
  const hall2 = new THREE.Mesh(new THREE.BoxGeometry(22, 4.8, 15), darkWoodMat);
  hall2.position.y = 15.8;
  root.add(hall2);

  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(20, 5.2, 4), giwaRoofMat);
  roof2.rotation.y = Math.PI / 4;
  roof2.scale.set(1.38, 1, 0.95);
  roof2.position.y = 20.3;
  root.add(roof2);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.0, 1.0), royalGoldGlow);
  ridge.position.y = 22.8;
  root.add(ridge);

  return root;
}

function buildGwanganBridge(materials: BuildingMaterialSet): THREE.Group {
  const root = new THREE.Group();
  // Rotate bridge span along Suyeong Bay northeast-southwest axis
  root.rotation.y = (36 * Math.PI) / 180;

  const steelWhiteMat = makeMat(0xe2e8f0, 0.35, 0.65);
  const deckMat = makeMat(0x334155, 0.78, 0.25);
  const caissonMat = makeMat(0x64748b, 0.88, 0.1);
  const cableGlowMat = makeMat(0x38bdf8, 0.25, 0.5, 0x38bdf8, 0.55);
  materials.landmarkEmissiveMaterials.push(cableGlowMat);

  const totalLen = 780;
  const towerOffset = 220;
  const towerHeight = 104;
  const deckY = 34;

  // Double-deck roadway span
  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(totalLen, 3.2, 18), deckMat);
  upperDeck.position.y = deckY;
  root.add(upperDeck);

  const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(totalLen, 2.8, 17), deckMat);
  lowerDeck.position.y = deckY - 6.5;
  root.add(lowerDeck);

  // Twin H-shaped suspension pylons + sea caissons
  for (const tx of [-towerOffset, towerOffset]) {
    const caisson = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 32), caissonMat);
    caisson.position.set(tx, 5, 0);
    root.add(caisson);

    for (const tz of [-10.5, 10.5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(5.5, towerHeight, 5.5), steelWhiteMat);
      leg.position.set(tx, towerHeight / 2, tz);
      root.add(leg);
    }

    for (const cy of [46, 76, 98]) {
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.4, 21), steelWhiteMat);
      crossBeam.position.set(tx, cy, 0);
      root.add(crossBeam);
    }
  }

  // Main catenary suspension cables on both sides (Z = +/-10.5)
  for (const cz of [-10.5, 10.5]) {
    const points: THREE.Vector3[] = [];
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const x = -totalLen / 2 + (totalLen * i) / segs;
      let y = deckY + 4;
      if (Math.abs(x) <= towerOffset) {
        const norm = x / towerOffset; // -1..1
        y = deckY + 6 + (towerHeight - deckY - 6) * norm * norm;
      } else {
        const sideT = (Math.abs(x) - towerOffset) / (totalLen / 2 - towerOffset);
        y = towerHeight - (towerHeight - deckY - 2) * sideT;
      }
      points.push(new THREE.Vector3(x, y, cz));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const cableGeo = new THREE.TubeGeometry(curve, 44, 0.9, 6, false);
    const cableMesh = new THREE.Mesh(cableGeo, cableGlowMat);
    root.add(cableMesh);

    // Vertical suspender hangers along central span
    for (let hx = -towerOffset + 22; hx <= towerOffset - 22; hx += 22) {
      const norm = hx / towerOffset;
      const topY = deckY + 6 + (towerHeight - deckY - 6) * norm * norm;
      const hangerLen = Math.max(2, topY - deckY);
      const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, hangerLen, 4), steelWhiteMat);
      hanger.position.set(hx, deckY + hangerLen / 2, cz);
      root.add(hanger);
    }
  }

  return root;
}

export function createKoreanLandmarks3D(
  scene: THREE.Scene,
  map: maplibregl.Map,
  materials: BuildingMaterialSet,
): LandmarkInstanceRef[] {
  const instances: LandmarkInstanceRef[] = [];

  for (const def of KOREAN_LANDMARKS_3D) {
    const headingGroup = new THREE.Group();
    const innerGroup = new THREE.Group();
    innerGroup.rotation.x = Math.PI / 2;
    headingGroup.add(innerGroup);

    let model: THREE.Group;
    if (def.id === 'landmark-n-seoul-tower') {
      model = buildNSeoulTower(materials);
    } else if (def.id === 'landmark-lotte-world-tower') {
      model = buildLotteWorldTower(materials);
    } else if (def.id === 'landmark-suwon-janganmun') {
      model = buildJanganmunGate(materials);
    } else if (def.id === 'landmark-gyeongbokgung') {
      model = buildGyeongbokgungGeunjeongjeon(materials);
    } else {
      model = buildGwanganBridge(materials);
    }

    innerGroup.add(model);
    scene.add(headingGroup);

    instances.push({
      def,
      group: headingGroup,
      elevation: map.queryTerrainElevation([def.lng, def.lat]) ?? 0,
    });
  }

  return instances;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function sliceExtrudePart(
  src: THREE.BufferGeometry,
  start: number,
  count: number,
  tintColor: THREE.Color,
): THREE.BufferGeometry {
  const posAttr = src.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = src.getAttribute('normal') as THREE.BufferAttribute;
  const uvAttr = src.getAttribute('uv') as THREE.BufferAttribute;

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const idx = start + i;
    positions[i * 3] = posAttr.getX(idx);
    positions[i * 3 + 1] = posAttr.getY(idx);
    positions[i * 3 + 2] = posAttr.getZ(idx);

    normals[i * 3] = normAttr.getX(idx);
    normals[i * 3 + 1] = normAttr.getY(idx);
    normals[i * 3 + 2] = normAttr.getZ(idx);

    uvs[i * 2] = uvAttr.getX(idx);
    uvs[i * 2 + 1] = uvAttr.getY(idx);

    colors[i * 3] = tintColor.r;
    colors[i * 3 + 1] = tintColor.g;
    colors[i * 3 + 2] = tintColor.b;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return out;
}

export interface ProceduralBuildingBatch {
  group: THREE.Group;
  buildingCount: number;
  dispose: () => void;
}

/**
 * Extracts OpenFreeMap building polygons inside the current viewport (Zoom >= 14.2)
 * and builds merged Three.js PBR buildings with glass/concrete/night-emissive facades,
 * stepped tower massing for tall buildings, and rooftop parapets.
 */
export function buildProceduralBuildingsForViewport(
  map: maplibregl.Map,
  materials: BuildingMaterialSet,
  maxBuildings: number,
): ProceduralBuildingBatch | null {
  if (map.getZoom() < 14.2) return null;

  const bounds = map.getBounds();
  if (!bounds) return null;

  const features = map.querySourceFeatures('openmaptiles', {
    sourceLayer: 'building',
  });
  if (!features || features.length === 0) return null;

  const center = map.getCenter();
  const anchorLng = center.lng;
  const anchorLat = center.lat;
  const anchorMerc = maplibregl.MercatorCoordinate.fromLngLat([anchorLng, anchorLat], 0);
  const meterPerMerc = anchorMerc.meterInMercatorCoordinateUnits();

  interface CandidateBuilding {
    ring: [number, number][];
    centerLng: number;
    centerLat: number;
    height: number;
    minHeight: number;
    areaScore: number;
    hash: number;
    rawColour?: string;
  }

  const seenKeys = new Set<string>();
  const candidates: CandidateBuilding[] = [];

  for (const feat of features) {
    const props = (feat.properties || {}) as Record<string, unknown>;
    if (props.hide_3d === true || props.hide_3d === 'true') continue;

    const geom = feat.geometry;
    if (!geom) continue;

    const rings: [number, number][][] = [];
    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
      rings.push(geom.coordinates[0] as [number, number][]);
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      for (const poly of geom.coordinates) {
        if (Array.isArray(poly?.[0])) {
          rings.push(poly[0] as [number, number][]);
        }
      }
    }

    const height = Math.max(4, Number(props.render_height) || 12);
    const minHeight = Math.max(0, Number(props.render_min_height) || 0);
    if (height <= minHeight + 1) continue;

    for (const ring of rings) {
      if (ring.length < 4) continue;
      let sumLng = 0;
      let sumLat = 0;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      const ptCount = ring.length - 1;
      for (let i = 0; i < ptCount; i++) {
        const [lng, lat] = ring[i];
        sumLng += lng;
        sumLat += lat;
        if (lng < minX) minX = lng;
        if (lng > maxX) maxX = lng;
        if (lat < minY) minY = lat;
        if (lat > maxY) maxY = lat;
      }
      const cLng = sumLng / ptCount;
      const cLat = sumLat / ptCount;

      if (!bounds.contains([cLng, cLat])) continue;

      const dedupKey = `${cLng.toFixed(5)}_${cLat.toFixed(5)}_${Math.round(height)}`;
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);

      // Skip generic boxes inside custom 3D Korean landmark footprints
      let insideLandmark = false;
      for (const lm of KOREAN_LANDMARKS_3D) {
        if (haversineMeters(cLat, cLng, lm.lat, lm.lng) <= lm.excludeRadiusMeters) {
          insideLandmark = true;
          break;
        }
      }
      if (insideLandmark) continue;

      const approxArea = Math.max(1e-10, (maxX - minX) * (maxY - minY));
      candidates.push({
        ring,
        centerLng: cLng,
        centerLat: cLat,
        height,
        minHeight,
        areaScore: approxArea * (height + 10),
        hash: hashString(dedupKey),
        rawColour: typeof props.colour === 'string' ? props.colour : undefined,
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.areaScore - a.areaScore);
  const selected = candidates.slice(0, maxBuildings);

  const glassWallGeos: THREE.BufferGeometry[] = [];
  const midWallGeos: THREE.BufferGeometry[] = [];
  const lowWallGeos: THREE.BufferGeometry[] = [];
  const roofGeos: THREE.BufferGeometry[] = [];

  for (const b of selected) {
    const groundElev = map.queryTerrainElevation([b.centerLng, b.centerLat]) ?? 0;
    const baseZ = groundElev + b.minHeight;
    const totalH = Math.max(3, b.height - b.minHeight);

    const localPts: THREE.Vector2[] = [];
    for (let i = 0; i < b.ring.length - 1; i++) {
      const [lng, lat] = b.ring[i];
      const vm = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0);
      const dx = (vm.x - anchorMerc.x) / meterPerMerc;
      const dy = (vm.y - anchorMerc.y) / meterPerMerc;
      localPts.push(new THREE.Vector2(dx, dy));
    }
    if (localPts.length < 3) continue;

    // Classify architectural style by height
    const isTower = totalH >= 42;
    const isMidrise = !isTower && totalH >= 16;

    // Compute subtle tint variation per building
    const tintShift = 0.88 + ((b.hash % 17) / 17) * 0.2;
    const wallTint = new THREE.Color(tintShift, tintShift, tintShift);
    if (b.rawColour) {
      try {
        const parsed = new THREE.Color(b.rawColour);
        wallTint.lerp(parsed, 0.22);
      } catch {
        // ignore invalid colour strings
      }
    }
    const roofTint = new THREE.Color(0.84 + ((b.hash % 7) / 7) * 0.16, 0.86, 0.9);

    const pushExtrusion = (pts: THREE.Vector2[], zStart: number, depth: number, targetWalls: THREE.BufferGeometry[]) => {
      if (depth <= 0.5) return;
      const shape = new THREE.Shape(pts);
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: false,
        steps: 1,
      });
      extrudeGeo.translate(0, 0, zStart);
      extrudeGeo.computeVertexNormals();

      for (const grp of extrudeGeo.groups) {
        if (grp.count <= 0) continue;
        if (grp.materialIndex === 0) {
          roofGeos.push(sliceExtrudePart(extrudeGeo, grp.start, grp.count, roofTint));
        } else {
          targetWalls.push(sliceExtrudePart(extrudeGeo, grp.start, grp.count, wallTint));
        }
      }
      extrudeGeo.dispose();
    };

    if (isTower) {
      // Two-tier Skyscraper Massing: Podium (22% height) + Inset Upper Tower (78% height)
      const podiumH = Math.min(18, Math.max(8, totalH * 0.22));
      const towerH = totalH - podiumH;

      pushExtrusion(localPts, baseZ, podiumH, midWallGeos);

      // Compute centroid in local meters & scale upper shaft slightly inward (0.82)
      let cx = 0;
      let cy = 0;
      for (const p of localPts) {
        cx += p.x;
        cy += p.y;
      }
      cx /= localPts.length;
      cy /= localPts.length;
      const insetPts = localPts.map(
        (p) => new THREE.Vector2(cx + (p.x - cx) * 0.82, cy + (p.y - cy) * 0.82),
      );
      pushExtrusion(insetPts, baseZ + podiumH, towerH, glassWallGeos);

      // Rooftop mechanical crown (inset 0.45)
      const crownPts = localPts.map(
        (p) => new THREE.Vector2(cx + (p.x - cx) * 0.44, cy + (p.y - cy) * 0.44),
      );
      pushExtrusion(crownPts, baseZ + totalH, Math.min(5.5, Math.max(2.5, totalH * 0.05)), roofGeos);
    } else if (isMidrise) {
      pushExtrusion(localPts, baseZ, totalH, midWallGeos);
    } else {
      pushExtrusion(localPts, baseZ, totalH, lowWallGeos);
    }
  }

  const group = new THREE.Group();
  group.position.set(anchorMerc.x, anchorMerc.y, 0);
  group.scale.set(meterPerMerc, meterPerMerc, meterPerMerc);

  const builtGeos: THREE.BufferGeometry[] = [];

  if (glassWallGeos.length > 0) {
    const merged = mergeGeometries(glassWallGeos, false);
    glassWallGeos.forEach((g) => g.dispose());
    if (merged) {
      builtGeos.push(merged);
      group.add(new THREE.Mesh(merged, materials.glassTowerWall));
    }
  }

  if (midWallGeos.length > 0) {
    const merged = mergeGeometries(midWallGeos, false);
    midWallGeos.forEach((g) => g.dispose());
    if (merged) {
      builtGeos.push(merged);
      group.add(new THREE.Mesh(merged, materials.midriseUrbanWall));
    }
  }

  if (lowWallGeos.length > 0) {
    const merged = mergeGeometries(lowWallGeos, false);
    lowWallGeos.forEach((g) => g.dispose());
    if (merged) {
      builtGeos.push(merged);
      group.add(new THREE.Mesh(merged, materials.lowriseUrbanWall));
    }
  }

  if (roofGeos.length > 0) {
    const merged = mergeGeometries(roofGeos, false);
    roofGeos.forEach((g) => g.dispose());
    if (merged) {
      builtGeos.push(merged);
      group.add(new THREE.Mesh(merged, materials.roofDeck));
    }
  }

  return {
    group,
    buildingCount: selected.length,
    dispose: () => {
      for (const g of builtGeos) g.dispose();
    },
  };
}
