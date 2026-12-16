export type SpotThemeId = 'landmark' | 'heritage' | 'nature' | 'ocean' | 'lifestyle';

export type SpotTypeId =
  | 'festival'
  | 'beach'
  | 'mountain'
  | 'museum'
  | 'heritage'
  | 'landmark'
  | 'promo';

export interface SpotTypeMeta {
  id: SpotTypeId;
  label: string;
  shortLabel: string;
  markerHex: number;
  accentText: string;
  description: string;
}

export const SPOT_TYPES: SpotTypeMeta[] = [
  {
    id: 'festival',
    label: '행사 · 축제',
    shortLabel: '행사·축제',
    markerHex: 0xf43f5e,
    accentText: 'text-rose-300',
    description: '계절별 지역 축제, 불꽃·벚꽃·전통 문화 행사 현장',
  },
  {
    id: 'beach',
    label: '해수욕장 · 해안',
    shortLabel: '해수욕장',
    markerHex: 0x06b6d4,
    accentText: 'text-cyan-300',
    description: '에메랄드빛 백사장, 서핑 비치, 서해·동해·남해 해변 명소',
  },
  {
    id: 'mountain',
    label: '산 · 국립공원',
    shortLabel: '산·공원',
    markerHex: 0x10b981,
    accentText: 'text-emerald-300',
    description: '국립공원 명산 능선, 호수 둘레길, 고산 절경 코스',
  },
  {
    id: 'museum',
    label: '박물관 · 미술관',
    shortLabel: '박물관',
    markerHex: 0xa78bfa,
    accentText: 'text-violet-300',
    description: '역사·철도·해양·미술 전시를 만나는 문화 박물관',
  },
  {
    id: 'heritage',
    label: '고궁 · 문화유산',
    shortLabel: '고궁·유산',
    markerHex: 0xf59e0b,
    accentText: 'text-amber-300',
    description: '고궁과 성곽, 천년 사찰, 세계유산이 살아 있는 장소',
  },
  {
    id: 'landmark',
    label: '도시 · 랜드마크',
    shortLabel: '랜드마크',
    markerHex: 0x38bdf8,
    accentText: 'text-sky-300',
    description: '국내외 대도시 스카이라인과 야경을 대표하는 3D 명소',
  },
  {
    id: 'promo',
    label: '커뮤니티 홍보 · 숨은 명소',
    shortLabel: '커뮤니티 홍보',
    markerHex: 0x34d399,
    accentText: 'text-emerald-300',
    description: '여행자와 지역 커뮤니티가 직접 추천·홍보하는 스팟',
  },
];

export interface SpotThemeMeta {
  id: SpotThemeId;
  label: string;
  shortLabel: string;
  accentText: string;
  accentBar: string;
  description: string;
}

export const SPOT_THEMES: SpotThemeMeta[] = [
  {
    id: 'landmark',
    label: '도시 · 야경 랜드마크',
    shortLabel: '도시·야경',
    accentText: 'text-sky-300',
    accentBar: 'bg-sky-400',
    description: '초고층 타워, 대교, 스카이라인이 빛나는 도심 대표 명소',
  },
  {
    id: 'heritage',
    label: '역사 · 고궁 · 문화유산',
    shortLabel: '역사·유산',
    accentText: 'text-amber-300',
    accentBar: 'bg-amber-400',
    description: '천년 사찰과 고궁, 조선 성곽과 전통 마을이 살아 있는 문화 거점',
  },
  {
    id: 'nature',
    label: '산 · 호수 · 숲길',
    shortLabel: '산·호수·숲',
    accentText: 'text-emerald-300',
    accentBar: 'bg-emerald-400',
    description: '화강암 능선, 고요한 호수 데크, 울창한 수목원 자연 힐링 코스',
  },
  {
    id: 'ocean',
    label: '바다 · 섬 · 해안',
    shortLabel: '바다·해안',
    accentText: 'text-cyan-300',
    accentBar: 'bg-cyan-400',
    description: '동해 일출, 서해 낙조, 해수욕장과 화산 해안 절경',
  },
  {
    id: 'lifestyle',
    label: '축제 · 박물관 · 커뮤니티',
    shortLabel: '축제·박물관',
    accentText: 'text-rose-300',
    accentBar: 'bg-rose-400',
    description: '지역 축제 행사, 박물관 전시, 커뮤니티 홍보 핫스팟',
  },
];

export function inferSpotType(category: string, name = '', isUserCreated = false): SpotTypeId {
  const c = `${category} ${name}`.toLowerCase();
  if (
    c.includes('축제') ||
    c.includes('행사') ||
    c.includes('군항제') ||
    c.includes('불꽃') ||
    c.includes('페스티벌') ||
    c.includes('머드') ||
    c.includes('산천어') ||
    c.includes('탈춤')
  ) {
    return 'festival';
  }
  if (
    c.includes('박물관') ||
    c.includes('미술관') ||
    c.includes('전시') ||
    c.includes('루브르')
  ) {
    return 'museum';
  }
  if (
    c.includes('해수욕장') ||
    c.includes('해변') ||
    c.includes('비치') ||
    c.includes('와이키키') ||
    c.includes('항구') ||
    c.includes('해안') ||
    c.includes('섬')
  ) {
    if (c.includes('광안대교')) return 'landmark';
    if (c.includes('향일암')) return 'heritage';
    return 'beach';
  }
  if (
    c.includes('산') ||
    c.includes('백록담') ||
    c.includes('울산바위') ||
    c.includes('백운대') ||
    c.includes('노고단') ||
    c.includes('천황봉') ||
    c.includes('융프라우') ||
    c.includes('호수')
  ) {
    if (c.includes('산성') || c.includes('불국사') || c.includes('성산')) return 'heritage';
    return 'mountain';
  }
  if (
    c.includes('고궁') ||
    c.includes('성곽') ||
    c.includes('유산') ||
    c.includes('전통') ||
    c.includes('사찰') ||
    c.includes('행궁') ||
    c.includes('민속촌') ||
    c.includes('콜로세움') ||
    c.includes('울루와뚜') ||
    c.includes('불국사')
  ) {
    return 'heritage';
  }
  if (isUserCreated || c.includes('홍보') || c.includes('커뮤니티') || c.includes('카페')) {
    return 'promo';
  }
  return 'landmark';
}

export function getSpotTypeMeta(spotTypeId: string): SpotTypeMeta {
  return SPOT_TYPES.find((t) => t.id === spotTypeId) || SPOT_TYPES[5];
}

export function inferSpotTheme(category: string, name = ''): SpotThemeId {
  const c = `${category} ${name}`.toLowerCase();
  if (
    c.includes('해수욕장') ||
    c.includes('해안') ||
    c.includes('바다') ||
    c.includes('섬') ||
    c.includes('항구') ||
    c.includes('일출') ||
    c.includes('해변') ||
    c.includes('와이키키') ||
    c.includes('광안대교')
  ) {
    return 'ocean';
  }
  if (
    c.includes('랜드마크') ||
    c.includes('야경') ||
    c.includes('타워') ||
    c.includes('스카이라인') ||
    c.includes('에펠탑') ||
    c.includes('타임스퀘어') ||
    c.includes('테크노')
  ) {
    return 'landmark';
  }
  if (
    c.includes('유산') ||
    c.includes('고궁') ||
    c.includes('성곽') ||
    c.includes('전통') ||
    c.includes('역사') ||
    c.includes('사찰') ||
    c.includes('행궁') ||
    c.includes('장안문') ||
    c.includes('근정전') ||
    c.includes('불국사') ||
    c.includes('콜로세움') ||
    c.includes('울루와뚜')
  ) {
    return 'heritage';
  }
  if (
    c.includes('축제') ||
    c.includes('행사') ||
    c.includes('박물관') ||
    c.includes('미술') ||
    c.includes('카페') ||
    c.includes('홍보') ||
    c.includes('커뮤니티')
  ) {
    return 'lifestyle';
  }
  return 'nature';
}

export function getThemeMeta(themeId: string): SpotThemeMeta {
  return SPOT_THEMES.find((t) => t.id === themeId) || SPOT_THEMES[2];
}

export function getTravelerLevel(points: number): {
  level: number;
  title: string;
  nextThreshold: number;
} {
  if (points >= 1500) return { level: 5, title: '글로벌 마스터 컬렉터', nextThreshold: 2500 };
  if (points >= 800) return { level: 4, title: '월드 랜드마크 헌터', nextThreshold: 1500 };
  if (points >= 400) return { level: 3, title: '로드트래블 탐험가', nextThreshold: 800 };
  if (points >= 150) return { level: 2, title: '지역 스팟 수집가', nextThreshold: 400 };
  return { level: 1, title: '첫 여정 여행자', nextThreshold: 150 };
}
