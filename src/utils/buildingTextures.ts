import * as THREE from 'three';

export interface BuildingMaterialSet {
  glassTowerWall: THREE.MeshStandardMaterial;
  midriseUrbanWall: THREE.MeshStandardMaterial;
  lowriseUrbanWall: THREE.MeshStandardMaterial;
  roofDeck: THREE.MeshStandardMaterial;
  landmarkEmissiveMaterials: THREE.MeshStandardMaterial[];
  textures: THREE.Texture[];
  updateLighting: (phase: 'day' | 'sunset' | 'night') => void;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates crisp 512x512 procedural albedo, roughness, and night-emissive maps
 * representing 16m x 16m architectural facade grids (4 floors x 4m floor height).
 */
function buildFacadeTextures(
  variant: 'glass' | 'midrise' | 'lowrise',
  seed: number,
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rand = seededRand(seed);

  const [diffCanvas, diffCtx] = makeCanvas(size, size);
  const [roughCanvas, roughCtx] = makeCanvas(size, size);
  const [emisCanvas, emisCtx] = makeCanvas(size, size);

  const floors = variant === 'lowrise' ? 5 : 4;
  const cols = variant === 'glass' ? 8 : variant === 'midrise' ? 6 : 5;
  const floorH = size / floors;
  const colW = size / cols;

  // Base wall / spandrel fill
  if (variant === 'glass') {
    diffCtx.fillStyle = '#253549';
    diffCtx.fillRect(0, 0, size, size);
    roughCtx.fillStyle = '#707070'; // mullions medium-matte
    roughCtx.fillRect(0, 0, size, size);
  } else if (variant === 'midrise') {
    diffCtx.fillStyle = '#8F99A8';
    diffCtx.fillRect(0, 0, size, size);
    roughCtx.fillStyle = '#D2D2D2'; // concrete matte
    roughCtx.fillRect(0, 0, size, size);
  } else {
    diffCtx.fillStyle = '#7A6E65';
    diffCtx.fillRect(0, 0, size, size);
    roughCtx.fillStyle = '#DCDCDC';
    roughCtx.fillRect(0, 0, size, size);
  }

  emisCtx.fillStyle = '#000000';
  emisCtx.fillRect(0, 0, size, size);

  for (let r = 0; r < floors; r++) {
    const fy = r * floorH;

    // Horizontal slab / spandrel line
    if (variant === 'glass') {
      diffCtx.fillStyle = '#1B2838';
      diffCtx.fillRect(0, fy, size, Math.round(floorH * 0.24));
      diffCtx.fillStyle = '#33465D';
      diffCtx.fillRect(0, fy + Math.round(floorH * 0.24), size, 2);
    } else if (variant === 'midrise') {
      diffCtx.fillStyle = '#758090';
      diffCtx.fillRect(0, fy, size, Math.round(floorH * 0.16));
      diffCtx.fillStyle = '#A4AEBC';
      diffCtx.fillRect(0, fy + Math.round(floorH * 0.16), size, 2);
    } else {
      diffCtx.fillStyle = '#62574F';
      diffCtx.fillRect(0, fy, size, Math.round(floorH * 0.14));
    }

    for (let c = 0; c < cols; c++) {
      const cx = c * colW;
      const padX = variant === 'glass' ? 3 : Math.round(colW * 0.16);
      const padTop = variant === 'glass' ? Math.round(floorH * 0.26) : Math.round(floorH * 0.24);
      const padBottom = variant === 'glass' ? 4 : Math.round(floorH * 0.16);

      const wx = cx + padX;
      const wy = fy + padTop;
      const ww = Math.max(4, colW - padX * 2);
      const wh = Math.max(4, floorH - padTop - padBottom);

      // Window frame shadow
      if (variant !== 'glass') {
        diffCtx.fillStyle = '#334155';
        diffCtx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      }

      // Window glass gradient
      const grad = diffCtx.createLinearGradient(wx, wy, wx, wy + wh);
      const tintShift = (rand() - 0.5) * 18;
      if (variant === 'glass') {
        grad.addColorStop(0, `rgb(${78 + tintShift}, ${112 + tintShift}, ${146 + tintShift})`);
        grad.addColorStop(0.6, `rgb(${52 + tintShift}, ${79 + tintShift}, ${108 + tintShift})`);
        grad.addColorStop(1, `rgb(${38 + tintShift}, ${58 + tintShift}, ${82 + tintShift})`);
      } else if (variant === 'midrise') {
        grad.addColorStop(0, `rgb(${56 + tintShift}, ${74 + tintShift}, ${96 + tintShift})`);
        grad.addColorStop(1, `rgb(${32 + tintShift}, ${44 + tintShift}, ${60 + tintShift})`);
      } else {
        grad.addColorStop(0, `rgb(${48 + tintShift}, ${58 + tintShift}, ${72 + tintShift})`);
        grad.addColorStop(1, `rgb(${28 + tintShift}, ${36 + tintShift}, ${48 + tintShift})`);
      }
      diffCtx.fillStyle = grad;
      diffCtx.fillRect(wx, wy, ww, wh);

      // Glossy glass roughness value
      roughCtx.fillStyle = variant === 'glass' ? '#1E1E1E' : '#2C2C2C';
      roughCtx.fillRect(wx, wy, ww, wh);

      // Night window illumination pattern
      const litChance = variant === 'glass' ? 0.44 : variant === 'midrise' ? 0.36 : 0.28;
      if (rand() < litChance) {
        const warmPick = rand();
        let litColor = '#FDE68A'; // warm office/home amber
        if (variant === 'glass') {
          litColor = warmPick > 0.52 ? '#E0F2FE' : warmPick > 0.2 ? '#FEF3C7' : '#FCD34D';
        } else {
          litColor = warmPick > 0.35 ? '#FCD34D' : '#FEF3C7';
        }
        const alpha = 0.65 + rand() * 0.35;
        emisCtx.save();
        emisCtx.globalAlpha = alpha;
        emisCtx.fillStyle = litColor;
        // Slight interior blind split for realism
        if (rand() > 0.65) {
          emisCtx.fillRect(wx + 1, wy + Math.round(wh * 0.28), ww - 2, Math.round(wh * 0.72) - 1);
        } else {
          emisCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
        }
        emisCtx.restore();
      }
    }
  }

  // Subtle concrete/stone micro-grain on midrise & lowrise
  if (variant !== 'glass') {
    for (let i = 0; i < 650; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      diffCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      diffCtx.fillRect(gx, gy, 2, 2);
    }
  }

  const configureTex = (canvas: HTMLCanvasElement, isSrgb: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    // ExtrudeGeometry uses world-meter UVs (1 UV unit = 1m). Each tile covers 16m x 16m.
    tex.repeat.set(1 / 16, 1 / 16);
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configureTex(diffCanvas, true),
    roughnessMap: configureTex(roughCanvas, false),
    emissiveMap: configureTex(emisCanvas, true),
  };
}

function buildRoofTexture(): THREE.CanvasTexture {
  const size = 256;
  const rand = seededRand(9021);
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#4E5B6B';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural concrete slab grid + gravel variation
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let p = 0; p < size; p += 32) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.08)';
    ctx.fillRect(rand() * size, rand() * size, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / 16, 1 / 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an image data bitmap for MapLibre mid-zoom fill-extrusion-pattern
 * so distant/mid-zoom boxes also exhibit architectural texture instead of flat plastic.
 */
export function createMapLibreFacadeImageData(): ImageData {
  const size = 64;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#708094';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#4B5B6E';
  for (let y = 4; y < size; y += 16) {
    ctx.fillRect(0, y - 3, size, 3);
    for (let x = 4; x < size; x += 12) {
      ctx.fillStyle = '#33465D';
      ctx.fillRect(x, y, 8, 9);
    }
  }
  return ctx.getImageData(0, 0, size, size);
}

export function createBuildingMaterialSet(initialPhase: 'day' | 'sunset' | 'night'): BuildingMaterialSet {
  const glass = buildFacadeTextures('glass', 101);
  const midrise = buildFacadeTextures('midrise', 202);
  const lowrise = buildFacadeTextures('lowrise', 303);
  const roofTex = buildRoofTexture();

  const textures = [
    glass.map,
    glass.roughnessMap,
    glass.emissiveMap,
    midrise.map,
    midrise.roughnessMap,
    midrise.emissiveMap,
    lowrise.map,
    lowrise.roughnessMap,
    lowrise.emissiveMap,
    roofTex,
  ];

  const getEmissiveStrength = (phase: 'day' | 'sunset' | 'night') => {
    if (phase === 'night') return { glass: 1.45, mid: 1.3, low: 1.05, roof: 0.0 };
    if (phase === 'sunset') return { glass: 0.48, mid: 0.42, low: 0.3, roof: 0.0 };
    return { glass: 0.0, mid: 0.0, low: 0.0, roof: 0.0 };
  };

  const str = getEmissiveStrength(initialPhase);

  const glassTowerWall = new THREE.MeshStandardMaterial({
    map: glass.map,
    roughnessMap: glass.roughnessMap,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: glass.emissiveMap,
    emissiveIntensity: str.glass,
    metalness: 0.55,
    roughness: 0.55,
    envMapIntensity: 1.25,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const midriseUrbanWall = new THREE.MeshStandardMaterial({
    map: midrise.map,
    roughnessMap: midrise.roughnessMap,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: midrise.emissiveMap,
    emissiveIntensity: str.mid,
    metalness: 0.18,
    roughness: 0.85,
    envMapIntensity: 0.7,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const lowriseUrbanWall = new THREE.MeshStandardMaterial({
    map: lowrise.map,
    roughnessMap: lowrise.roughnessMap,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: lowrise.emissiveMap,
    emissiveIntensity: str.low,
    metalness: 0.1,
    roughness: 0.9,
    envMapIntensity: 0.5,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const roofDeck = new THREE.MeshStandardMaterial({
    map: roofTex,
    metalness: 0.12,
    roughness: 0.86,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const landmarkEmissiveMaterials: THREE.MeshStandardMaterial[] = [];

  const updateLighting = (phase: 'day' | 'sunset' | 'night') => {
    const next = getEmissiveStrength(phase);
    glassTowerWall.emissiveIntensity = next.glass;
    midriseUrbanWall.emissiveIntensity = next.mid;
    lowriseUrbanWall.emissiveIntensity = next.low;
    for (const mat of landmarkEmissiveMaterials) {
      mat.emissiveIntensity = phase === 'night' ? 1.35 : phase === 'sunset' ? 0.65 : 0.18;
    }
  };

  const dispose = () => {
    glassTowerWall.dispose();
    midriseUrbanWall.dispose();
    lowriseUrbanWall.dispose();
    roofDeck.dispose();
    for (const tex of textures) {
      tex.dispose();
    }
  };

  return {
    glassTowerWall,
    midriseUrbanWall,
    lowriseUrbanWall,
    roofDeck,
    landmarkEmissiveMaterials,
    textures,
    updateLighting,
    dispose,
  };
}
