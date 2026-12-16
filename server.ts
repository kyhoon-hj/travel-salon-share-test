import 'dotenv/config';
import { mountMyShares } from './server/my-shares.ts';
import { mountPreviewAccess } from './server/preview-access.ts';
import { mountMarkerRecommendations } from './server/marker-recommendations.ts';
import { listObjects, mountObjects, pointBalance } from './server/community-objects.ts';
import { ledger } from './server/event-offers.ts';
import { travelerKey } from './server/moderation.ts';
import { mountBusinesses } from './server/businesses.ts';
import { mountBusinessRequests } from './server/business-requests.ts';
import { mountTossAuth, type AuthConfig } from './server/toss-auth.ts';
import type { TossExchange } from './server/toss-provider.ts';
import { mountOperations } from './server/operations.ts';
import { mountModeration } from './server/moderation.ts';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import multer from 'multer';
import { MARKER_SHARE_POINTS,validCoord } from './src/mobile/types.ts';
import {isRegisteredPlaceKind,REGISTERED_PLACE_LABELS,type RegisteredPlaceKind} from './src/mobile/registeredPlaces.ts';
import { createServer as createViteServer } from 'vite';
import {
  awardStampPoints,
  getDb,
  getPhotoById,
  getPlaceById,
  getTravelerRewards,
  hasOwnerRecordedPlace,
  hasOwnerStampedPlace,
  listExplorationProgress,
  listPlaces,
  listTravelFeed,
  listVisiblePhotos,
  ratePhoto,
  recomputePlaceProgress,
  recordTravelEvent,
} from './server/db.ts';
import type { ClimateStatus, RecognizedSpotReward } from './src/types/world.ts';
import { inferSpotTheme, inferSpotType } from './src/utils/themes.ts';
import { getDiscover } from './server/discover.ts';
import { getPointWeather, parseForecastPoint } from './server/point-weather.ts';
import { mountTravelDiaries } from './server/travel-diaries.ts';
import { stopTranslationWorker } from './server/content-translation.ts';
import { serveBuiltAssets } from './server/static-assets.ts';
import { mountCameras } from './server/cameras.ts';
import { mountAircraft } from './server/aircraft.ts';
import { mountWorldTools } from './server/world-tools.ts';
import { CAMPUS_PLACES,type StoryPlace } from './src/mobile/travelPlaces.ts';
import { getTourismPlace, mountTourism } from './server/tourism.ts';
import {addressRegion,canonicalProvince} from './server/tourism-normalize.ts';
import { listPlaceCoverPhotos,mountPlaceRecommendations } from './server/place-recommendations.ts';
import {openDiningCatalog} from './server/dining-catalog.ts';

const PORT = Number(process.env.PORT || 5232);
const HOST = process.env.HOST || '127.0.0.1';
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}
const UPLOADS_DIR = path.resolve(process.cwd(), process.env.UPLOADS_DIR || 'uploads');
const SEED_IMAGES_DIR = path.resolve(process.cwd(), 'src/assets/images');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic'].includes(ext) ? ext : '.jpg';
    cb(null, `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 18 * 1024 * 1024 },
});

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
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

function getWorldClimate(): ClimateStatus {
  const nowUtc = new Date();
  const kstHours = (nowUtc.getUTCHours() + 9 + nowUtc.getUTCMinutes() / 60) % 24;
  let phase: ClimateStatus['phase'] = 'day';
  let label = '맑은 낮';

  if (kstHours >= 17.5 && kstHours < 19.5) {
    phase = 'sunset';
    label = '황혼 노을';
  } else if (kstHours >= 19.5 || kstHours < 5.5) {
    phase = 'night';
    label = '야경 밤';
  }

  return {
    phase,
    label,
    progress: kstHours / 24,
    season: '전세계 · 대한민국 여행 지도',
  };
}

function inferProvinceFromCoord(lat: number, lng: number): string {
  if (lat < 32.8 || lat > 39.0 || lng < 124.0 || lng > 132.0) return '해외 여행지';
  if (lat < 33.8) return '제주특별자치도';
  if (lat > 37.4 && lat < 37.75 && lng > 126.75 && lng < 127.2) return '서울';
  if (lng > 127.8 && lat > 37.0) return '강원특별자치도';
  if (lat < 35.4 && lng > 128.8) return '부산';
  if (lat > 36.8 && lng < 127.8) return '경기도';
  if (lng < 127.6) return '전라·충청권';
  return '경상권';
}

type ServerOptions = { port?: number; auth?: AuthConfig; exchange?: TossExchange; app?: express.Express };

export async function startServer({ port = PORT, auth, exchange, app = express() }: ServerOptions = {}) {
  const db = getDb();
  const dining=await openDiningCatalog(path.resolve(process.env.DATA_DIR||'data'));
  const getCatalogPlace=(id:string)=>getTourismPlace(id)||dining?.find(id);
  mountPreviewAccess(app,process.env.PREVIEW_ACCESS_PIN);
  app.use(express.json({ limit: '6mb' }));
  mountTossAuth(app,db,auth,exchange);
  mountModeration(app,db,UPLOADS_DIR,SEED_IMAGES_DIR);
  mountTravelDiaries(app,db);
  mountObjects(app,db);
  mountBusinesses(app,db);
  const stopRequestExpiry=mountBusinessRequests(app,db,{schedule:true});
  mountOperations(app,db);
  mountCameras(app);
  mountAircraft(app);
  mountWorldTools(app);
  mountTourism(app,()=>[...listPlaces(db),...CAMPUS_PLACES],(viewer,bounds)=>{
    const objects=(listObjects(db,viewer,bounds,false,undefined,-1) as unknown as StoryPlace[]).map(p=>{
      const region=inferProvinceFromCoord(p.lat,p.lng);
      return {...p,province:canonicalProvince(region)||'',cityName:'',
        country:region==='해외 여행지'?'해외':'대한민국'};
    });
    const markers=listVisiblePhotos(db,viewer||undefined,true).flatMap((p):StoryPlace[]=>{
      if(!p.registeredPlaceKind||!validCoord(p.lat,p.lng))return [];
      const region=addressRegion(p.regionName),nearby=inferProvinceFromCoord(p.lat,p.lng);
      const category=REGISTERED_PLACE_LABELS[p.registeredPlaceKind];
      return [{id:p.id,name:p.title,description:p.memo,category,specialtyMaterial:'',cityId:region.district,
        cityName:region.district,province:region.province||canonicalProvince(nearby),district:region.district,neighborhood:region.neighborhood,
        country:nearby==='해외 여행지'?'해외':'대한민국',address:p.regionName,isFeatured:0,isUserCreated:true,lat:p.lat,lng:p.lng,
        registeredMarker:{id:p.id,title:p.title,memo:p.memo,category:p.registeredPlaceKind==='food'?'맛집':'여행',photoUrl:p.photoUrl,
          registeredPlaceKind:p.registeredPlaceKind,markerGrowth:p.markerGrowth,ownsShare:!!p.ownerKey,
          lat:p.lat,lng:p.lng,location:p.regionName,takenAt:p.takenAt||p.createdAt,gps:p.hasExifGps,local:false,author:p.authorName}}];
    });
    return [...objects,...markers];
  },dining,ids=>listPlaceCoverPhotos(db,ids));
  mountPlaceRecommendations(app,db,id=>!!getPlaceById(db,id)||CAMPUS_PLACES.some(p=>p.id===id)||!!getCatalogPlace(id));

  app.use('/uploads', express.static(UPLOADS_DIR));
  if (fs.existsSync(SEED_IMAGES_DIR)) {
    app.use('/seed-images', express.static(SEED_IMAGES_DIR));
  }

  app.get('/api/v2/health', (_req, res) => {
    res.json({ ok: true, service: 'korea-travel-3d' });
  });

  app.get('/api/v2/weather/forecast', async (req, res) => {
    const point = parseForecastPoint(req.query.lat,req.query.lng);
    if (!point) return res.status(400).json({error:'날씨를 확인할 위치를 다시 골라 주세요.'});
    res.set('Cache-Control','private, no-store');
    try {
      const hours = await getPointWeather(point.lat,point.lng);
      if (hours.length) return res.json({hours});
    } catch { /* The UI shows an unavailable state for this place only. */ }
    return res.status(503).json({error:'이 지역의 예보를 지금은 불러올 수 없어요.'});
  });

  app.get('/api/v2/discover', async (req, res) => {
    try {
      const region=String(req.query.region || 'seoul');
      let point;
      if(region==='map' && typeof req.query.lat==='string' && typeof req.query.lng==='string'){
        const lat=Number(req.query.lat),lng=Number(req.query.lng);
        if(!req.query.lat.trim()||!req.query.lng.trim()||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>85||Math.abs(lng)>180)throw Error();
        point={lat,lng};
      }
      res.setHeader('Cache-Control','no-store');res.json(await getDiscover(region,point,region==='map'&&req.query.eventsOnly==='1'));
    }
    catch { res.status(400).json({ error: '지역을 다시 선택해 주세요.' }); }
  });

  // World Overview
  app.get('/api/v2/world/overview', (req, res) => {
    try {
      const viewerKey =
        typeof req.query.viewerKey === 'string' && req.query.viewerKey
          ? req.query.viewerKey
          : 'local-traveler';
      res.set('Cache-Control','no-store').json({
        places: listPlaces(db),
        photos: listVisiblePhotos(db, viewerKey),
        exploration: listExplorationProgress(db, viewerKey),
        rewards: getTravelerRewards(db, viewerKey),
        feed: listTravelFeed(db),
        climate: getWorldClimate(),
      });
    } catch (err) {
      console.error('World overview error:', err);
      res.status(500).json({ error: '여행 지도 데이터를 불러오지 못했습니다.' });
    }
  });

  // Places & Shared Community Spots
  app.get('/api/v2/places', (_req, res) => {
    res.json({ places: listPlaces(db) });
  });

  app.post('/api/v2/places', upload.single('photo'), (req, res) => {
    try {
      const body = req.body as Record<string, string | undefined>;
      if(res.locals.accountMode==='toss')body.ownerKey=res.locals.authOwner;
      const name = (body.name || '').trim();
      const category = (body.category || '커뮤니티 홍보').trim();
      const spotType = body.spotType ? body.spotType : inferSpotType(category, name, true);
      const theme = body.theme ? body.theme : inferSpotTheme(category, name);
      const description = (body.description || '').trim();
      const originStory = (body.originStory || '').trim();
      const eventInfo = (body.eventInfo || '').trim();
      const isPromoted = body.isPromoted === 'true' || body.isPromoted === '1' || spotType === 'promo' ? 1 : 0;
      const specialtyMaterial = (body.specialtyMaterial || '여행자 추천 스팟').trim();
      const createdBy = (body.authorName || '여행자').trim() || '여행자';
      const ownerKey = (body.ownerKey || 'local-traveler').trim() || 'local-traveler';
      const lat = Number(body.lat);
      const lng = Number(body.lng);

      if (!name || Number.isNaN(lat) || Number.isNaN(lng)) {
        res.status(400).json({ error: '공유 스팟 이름과 유효한 지도 위치가 필요합니다.' });
        return;
      }

      const inferredProv = inferProvinceFromCoord(lat, lng);
      const country = (body.country || '').trim() || (inferredProv === '해외 여행지' ? '해외' : '대한민국');
      const province = (body.province || '').trim() || inferredProv;
      const cityName = (body.cityName || '').trim() || province;
      const placeId = `spot-user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const now = new Date().toISOString();
      const pointValue = 120;

      db.prepare(`
        INSERT INTO places (
          id, cityId, cityName, province, country, name, category, spotType, theme, pointValue, lat, lng,
          specialtyMaterial, description, originStory, eventInfo, isFeatured, isPromoted, isUserCreated, createdBy, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)
      `).run(
        placeId,
        cityName.toLowerCase().replace(/\s+/g, '-'),
        cityName,
        province,
        country,
        name,
        category,
        spotType,
        theme,
        pointValue,
        lat,
        lng,
        specialtyMaterial,
        description || `${createdBy}님이 커뮤니티에 소개한 여행 스팟입니다.`,
        originStory,
        eventInfo,
        isPromoted,
        createdBy,
        now,
      );

      recomputePlaceProgress(db, placeId);

      let earnedPoints = 80;
      awardStampPoints(db, {
        ownerKey,
        placeId,
        stampType: 'SPOT_DISCOVERY',
        pointsEarned: 80,
        distanceMeters: 0,
      });

      if (req.file) {
        const photoId = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const photoUrl = `/uploads/${req.file.filename}`;
        const hasExifGps = body.hasExifGps === 'true' || body.hasExifGps === '1';
        db.prepare(`
          INSERT INTO human_events (
            id, title, memo, lat, lng, elevation, placeId, regionName, sourceType,
            privacyScope, visibility, authorName, ownerKey, photoUrl, cameraModel,
            exifIso, exifAperture, exifFocalLength, takenAt, hasExifGps, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLIC', 'PUBLIC', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          photoId,
          `${name} 첫 번째 공유 사진`,
          description || `${name} 방문 기록`,
          lat,
          lng,
          Number(body.elevation || 0),
          placeId,
          `${province} ${cityName}`.trim(),
          hasExifGps ? 'EXIF_VERIFIED' : 'MAP_PINNED',
          createdBy,
          ownerKey,
          photoUrl,
          body.cameraModel || null,
          body.exifIso ? Number(body.exifIso) : null,
          body.exifAperture || null,
          body.exifFocalLength || null,
          body.takenAt || now,
          hasExifGps ? 1 : 0,
          now,
          now,
        );
        recomputePlaceProgress(db, placeId);
        earnedPoints += 40;
        awardStampPoints(db, {
          ownerKey,
          placeId,
          photoId,
          stampType: 'PHOTO_SHARE',
          pointsEarned: 40,
          distanceMeters: 0,
        });
      }

      recordTravelEvent(db, 'SPOT_REGISTERED', ownerKey, 'Place', placeId, 'PUBLIC', {
        name,
        cityName,
        province,
        regionName: `${province} ${cityName}`.trim(),
        createdBy,
      });

      res.status(201).json({
        place: getPlaceById(db, placeId),
        places: listPlaces(db),
        exploration: listExplorationProgress(db, ownerKey),
        rewards: getTravelerRewards(db, ownerKey),
        rewardSummary: {
          totalPointsEarned: earnedPoints,
          recognizedSpots: [
            {
              placeId,
              placeName: name,
              points: earnedPoints,
              isFirstStamp: true,
              isGpsVerified: false,
              distanceMeters: 0,
            },
          ],
        },
      });
    } catch (err) {
      console.error('Create shared spot error:', err);
      res.status(500).json({ error: '공유 마커 등록 중 오류가 발생했습니다.' });
    }
  });

  mountMyShares(app,db);
  mountMarkerRecommendations(app,db);
  // Travel Photos (Single & Batch) with Automatic GPS Spot Recognition & Point Rewards
  app.get('/api/v2/photos', (req, res) => {
    const viewerKey = typeof req.query.viewerKey === 'string' ? req.query.viewerKey : undefined;
    res.json({ photos: listVisiblePhotos(db, viewerKey) });
  });

  const insertSinglePhotoRecord = (
    file: Express.Multer.File | undefined,
    body: Record<string, string | undefined>,
    paidId?: string,
    registeredPlaceKind?: RegisteredPlaceKind,
  ): { photo: ReturnType<typeof getPhotoById>; reward: RecognizedSpotReward | null } => {
    const title = (body.title || '').trim() || '여행 순간 기록';
    const memo = (body.memo || '').trim();
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const elevation = Number(body.elevation || 0);

    if (!body.lat?.trim() || !body.lng?.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) {
      throw new Error('유효한 위도/경도 좌표가 필요합니다.');
    }

    if(!file && !registeredPlaceKind)throw new Error('공유할 사진을 선택해 주세요.');
    const photoUrl = file ? `/uploads/${file.filename}` : '';

    const places = [...listPlaces(db),...CAMPUS_PLACES];
    const catalogPlace=body.placeId?getCatalogPlace(body.placeId):undefined;
    if(catalogPlace)places.push(catalogPlace);
    const communityPlace=body.placeId?getPlaceById(db,body.placeId):null;if(communityPlace&&!places.some(p=>p.id===communityPlace.id))places.push(communityPlace);
    if(body.context==='place-community'){
      if(!file||!body.placeId||!places.some(p=>p.id===body.placeId))throw new Error('사진과 공유할 명소를 확인해 주세요.');
      if(memo.length>300)throw new Error('짧은 글은 300자까지 남길 수 있어요.');
      if(body.visibility!=='PUBLIC')throw new Error('공개 확인 후 공유해 주세요.');
    }
    const hasExifGps = body.hasExifGps === 'true' || body.hasExifGps === '1';

    // Find nearest registered spot / landmark
    let nearestPlace = null as (typeof places)[number] | null;
    let nearestDistKm = Infinity;
    for (const p of places) {
      const d = haversineKm(lat, lng, p.lat, p.lng);
      if (d < nearestDistKm) {
        nearestDistKm = d;
        nearestPlace = p;
      }
    }

    let placeId = body.placeId && body.placeId !== 'none' ? body.placeId : null;
    let regionName = (body.regionName || '').trim();
    let matchedSpot = placeId ? places.find((p) => p.id === placeId) || null : null;
    let spotDistMeters: number | null = matchedSpot
      ? Math.round(haversineKm(lat, lng, matchedSpot.lat, matchedSpot.lng) * 1000)
      : null;

    if (!matchedSpot && nearestPlace && nearestDistKm <= 1.5) {
      // Automatic GPS spot recognition within 1.5km radius!
      matchedSpot = nearestPlace;
      placeId = nearestPlace.id;
      spotDistMeters = Math.round(nearestDistKm * 1000);
      if (!regionName) regionName = `${nearestPlace.province} ${nearestPlace.cityName}`;
    } else if (!matchedSpot && nearestPlace && nearestDistKm <= 10) {
      placeId = nearestPlace.id;
      matchedSpot = nearestPlace;
      spotDistMeters = Math.round(nearestDistKm * 1000);
      if (!regionName) regionName = `${nearestPlace.province} ${nearestPlace.cityName}`;
    } else if (matchedSpot && !regionName) {
      regionName = `${matchedSpot.province} ${matchedSpot.cityName}`;
    } else if (nearestPlace && !regionName) {
      regionName = `${nearestPlace.province} ${nearestPlace.cityName} 인근`;
    }

    if (!regionName) regionName = inferProvinceFromCoord(lat, lng);
    if (registeredPlaceKind) {placeId=null;matchedSpot=null;}

    const sourceType = hasExifGps || body.sourceType === 'EXIF_VERIFIED' ? 'EXIF_VERIFIED' : 'MAP_PINNED';
    const visibility = body.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';
    const authorName = (body.authorName || '여행자').trim() || '여행자';
    const ownerKey = (body.ownerKey || 'local-traveler').trim() || 'local-traveler';
    const id = paidId ?? (body.clientRecordId ? `photo-client-${createHash('sha256').update(`${ownerKey}\n${body.clientRecordId}`).digest('hex')}` : `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    const existing = body.clientRecordId ? getPhotoById(db, id, ownerKey) : null;
    if (existing) return { photo: existing, reward: null };
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO human_events (
        id, title, memo, lat, lng, elevation, placeId, regionName, sourceType,
        privacyScope, visibility, authorName, ownerKey, photoUrl, cameraModel,
        exifIso, exifAperture, exifFocalLength, takenAt, hasExifGps, createdAt, updatedAt, registeredPlaceKind
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      title,
      memo,
      lat,
      lng,
      Number.isFinite(elevation) ? elevation : 0,
      placeId,
      regionName,
      sourceType,
      visibility,
      visibility,
      authorName,
      ownerKey,
      photoUrl,
      body.cameraModel || null,
      body.exifIso ? Number(body.exifIso) : null,
      body.exifAperture || null,
      body.exifFocalLength || null,
      body.takenAt || now,
      hasExifGps ? 1 : 0,
      now,
      now,
      registeredPlaceKind ?? null,
    );

    let reward: RecognizedSpotReward | null = null;
    if (matchedSpot) recomputePlaceProgress(db, matchedSpot.id);
    if (matchedSpot && !paidId) {
      const isOnsiteGps = hasExifGps && spotDistMeters !== null && spotDistMeters <= 1500;
      const alreadyGpsStamped = hasOwnerStampedPlace(db, ownerKey, matchedSpot.id);
      const alreadyRecorded = hasOwnerRecordedPlace(db, ownerKey, matchedSpot.id);
      const basePts = matchedSpot.pointValue ?? 100;

      let pointsEarned = 30;
      let stampType: 'GPS_STAMP' | 'PHOTO_SHARE' = 'PHOTO_SHARE';
      let isFirstStamp = false;

      if (isOnsiteGps && !alreadyGpsStamped) {
        pointsEarned = basePts + 50; // Spot base points + 50P EXIF GPS verification bonus
        stampType = 'GPS_STAMP';
        isFirstStamp = true;
      } else if (isOnsiteGps) {
        pointsEarned = 40;
        stampType = 'GPS_STAMP';
      } else if (!alreadyRecorded) {
        pointsEarned = Math.round(basePts * 0.6); // First photo share at spot without GPS
        isFirstStamp = true;
      }

      awardStampPoints(db, {
        ownerKey,
        placeId: matchedSpot.id,
        photoId: id,
        stampType,
        pointsEarned,
        distanceMeters: spotDistMeters,
      });

      reward = {
        placeId: matchedSpot.id,
        placeName: matchedSpot.name,
        points: pointsEarned,
        isFirstStamp,
        isGpsVerified: isOnsiteGps,
        distanceMeters: spotDistMeters,
      };
    }

    if (visibility === 'PUBLIC') {
      recordTravelEvent(db, placeId ? 'PHOTO_SHARED' : 'PHOTO_RECORDED', ownerKey, 'TravelPhoto', id, sourceType, {
        title,
        placeId,
        regionName,
        authorName,
      });
    }

    return {
      photo: getPhotoById(db, id),
      reward,
    };
  };

  app.get('/api/v2/marker-shares/quote', (req, res) => {
    const owner = travelerKey(req.get('X-Traveler-Key'));
    if (!owner) {res.status(401).json({error: '여행 계정을 확인해 주세요.'});return;}
    res.set('Cache-Control', 'no-store').json({enabled:true, points:MARKER_SHARE_POINTS, balance:pointBalance(db,owner)});
  });

  app.post('/api/v2/marker-shares', upload.single('photo'), (req, res) => {
    const owner = travelerKey(req.get('X-Traveler-Key'));
    const {requestId, title, memo, lat, lng, registeredPlaceKind} = req.body || {};
    let keepUpload = false;
    let transaction = false;
    try {
      if (!owner) {res.status(401).json({error:'여행 계정을 확인해 주세요.'});return;}
      if (typeof requestId!=='string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requestId) || typeof title!=='string' || !title.trim() || title.length>64 || typeof memo!=='string' || memo.length>1000
        || (registeredPlaceKind !== undefined && !isRegisteredPlaceKind(registeredPlaceKind)) || (!req.file && !registeredPlaceKind)) {
        res.status(400).json({error:'장소 이름, 유형, 위치를 확인해 주세요.'});return;
      }
      if (req.file) {
        const header=Buffer.alloc(3), file=fs.openSync(req.file.path,'r');
        try {fs.readSync(file,header);} finally {fs.closeSync(file);}
        if (req.file.mimetype!=='image/jpeg'||path.extname(req.file.filename)!=='.jpg'||!header.equals(Buffer.from([0xff,0xd8,0xff]))) {
          res.status(400).json({error:'JPG 사진을 다시 골라 주세요.'});return;
        }
      }
      const id = 'photo-flag-'+createHash('sha256').update(`${owner}\n${requestId.toLowerCase()}`).digest('hex');
      const reference = 'marker-share:'+id;
      db.exec('BEGIN IMMEDIATE');
      transaction = true;
      if (db.prepare('SELECT 1 FROM point_ledger WHERE ownerKey=? AND reference=?').get(owner,reference)) {
        const photo = getPhotoById(db,id,owner);
        if (photo) res.json({photo, points:MARKER_SHARE_POINTS, duplicate:true});
        else res.status(409).json({error:'이미 처리한 공유예요. 새 기록으로 등록해 주세요.'});
        return;
      }
      if (pointBalance(db,owner)<MARKER_SHARE_POINTS) {res.status(402).json({error:`마커 공유에 ${MARKER_SHARE_POINTS}P가 필요해요.`});return;}
      const {photo} = insertSinglePhotoRecord(req.file,{title,memo,lat,lng,ownerKey:owner,visibility:'PUBLIC',authorName:'여행자',takenAt:new Date().toISOString()},id,registeredPlaceKind);
      if (!photo) throw Error('공유 마커를 저장하지 못했어요.');
      ledger(db,owner,-MARKER_SHARE_POINTS,'marker_share',reference);
      db.exec('COMMIT');
      transaction = false;
      keepUpload = true;
      res.status(201).json({photo,points:MARKER_SHARE_POINTS});
    } catch (error) {
      res.status(400).json({error:error instanceof Error ? error.message : '마커를 공유하지 못했어요.'});
    } finally {
      if (transaction) db.exec('ROLLBACK');
      if (!keepUpload && req.file) fs.unlink(req.file.path, () => {});
    }
  });

  app.post('/api/v2/photos', (req,res,next) => {
    // A retry after a lost response must not upload or publish the same selected marker twice.
    const clientRecord=req.get('X-Photo-Record'), owner=req.get('X-Traveler-Key');
    if(clientRecord&&owner){
      try{const id=`photo-client-${createHash('sha256').update(`${owner}\n${decodeURIComponent(clientRecord)}`).digest('hex')}`;
        const photo=getPhotoById(db,id,owner);if(photo&&photo.ownerKey===owner){res.json({photo});return;}
      }catch{res.status(400).json({error:'공유 기록 정보를 확인해 주세요.'});return;}
    }
    next();
  }, upload.single('photo'), (req, res) => {
    try {
      const body = req.body as Record<string, string | undefined>;
      if(res.locals.accountMode==='toss')body.ownerKey=res.locals.authOwner;
      const ownerKey = (body.ownerKey || 'local-traveler').trim() || 'local-traveler';
      const { photo, reward } = insertSinglePhotoRecord(req.file, body);
      res.status(201).json({
        photo,
        exploration: listExplorationProgress(db, ownerKey),
        rewards: getTravelerRewards(db, ownerKey),
        rewardSummary: {
          totalPointsEarned: reward ? reward.points : 0,
          recognizedSpots: reward ? [reward] : [],
        },
      });
    } catch (err) {
      console.error('Create photo error:', err);
      res.status(400).json({ error: err instanceof Error ? err.message : '사진 기록 저장 중 오류가 발생했습니다.' });
    }
  });

  app.post('/api/v2/photos/batch', upload.array('photos', 20), (req, res) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      const rawItems = (req.body as { itemsJson?: string }).itemsJson;
      if (!rawItems) {
        res.status(400).json({ error: '일괄 등록할 사진 메타데이터가 필요합니다.' });
        return;
      }
      const items = JSON.parse(rawItems) as Record<string, string | undefined>[];
      if(!Array.isArray(items)||items.length>20||items.some(item=>!item||typeof item!=='object'))throw Error('사진 목록을 확인해 주세요.');
      if(res.locals.accountMode==='toss')for(const item of items)item.ownerKey=res.locals.authOwner;
      const ownerKey = (items[0]?.ownerKey || 'local-traveler').trim() || 'local-traveler';
      const createdPhotos = [];
      const recognizedSpots: RecognizedSpotReward[] = [];
      let totalPointsEarned = 0;

      for (let i = 0; i < items.length; i++) {
        const { photo, reward } = insertSinglePhotoRecord(files[i], items[i] || {});
        if (photo) createdPhotos.push(photo);
        if (reward) {
          recognizedSpots.push(reward);
          totalPointsEarned += reward.points;
        }
      }
      res.status(201).json({
        photos: createdPhotos,
        exploration: listExplorationProgress(db, ownerKey),
        rewards: getTravelerRewards(db, ownerKey),
        rewardSummary: {
          totalPointsEarned,
          recognizedSpots,
        },
      });
    } catch (err) {
      console.error('Batch upload error:', err);
      res.status(400).json({ error: err instanceof Error ? err.message : '사진 일괄 업로드 중 오류가 발생했습니다.' });
    }
  });

  const ownsPhoto:express.RequestHandler=(req,res,next)=>{
    const photo=getPhotoById(db,String(req.params.id));
    if(!photo){res.sendStatus(404);return;}
    if(req.get('X-Traveler-Key')!==photo.ownerKey){res.status(403).json({error:'내 사진만 수정하거나 삭제할 수 있어요.'});return;}
    const state=db.prepare('SELECT moderationStatus FROM human_events WHERE id=?').get(photo.id) as {moderationStatus:string};
    if(state.moderationStatus!=='visible'){res.status(409).json({error:'신고 검토 중이거나 차단된 사진은 관리자 검토 후 변경할 수 있어요.'});return;}
    next();
  };
  app.patch('/api/v2/photos/:id', ownsPhoto, (req, res) => {
    const existing = getPhotoById(db, req.params.id);
    if (!existing) {
      res.status(404).json({ error: '사진 기록을 찾을 수 없습니다.' });
      return;
    }

    const body = req.body as {
      title?: string;
      memo?: string;
      visibility?: 'PUBLIC' | 'PRIVATE';
    };

    const nextTitle = body.title !== undefined ? body.title.trim() : existing.title;
    const nextMemo = body.memo !== undefined ? body.memo.trim() : existing.memo;
    const nextVis =
      body.visibility === 'PRIVATE'
        ? 'PRIVATE'
        : body.visibility === 'PUBLIC'
          ? 'PUBLIC'
          : existing.visibility;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE human_events SET title = ?, memo = ?, visibility = ?, privacyScope = ?, updatedAt = ? WHERE id = ?
    `).run(nextTitle, nextMemo, nextVis, nextVis, now, existing.id);

    if (existing.placeId) {
      recomputePlaceProgress(db, existing.placeId);
    }

    res.json({
      photo: getPhotoById(db, existing.id),
      exploration: listExplorationProgress(db, existing.ownerKey),
    });
  });

  app.post('/api/v2/photos/:id/rate', (req, res) => {
    try {
      const existing = getPhotoById(db, req.params.id);
      if (!existing) {
        res.status(404).json({ error: '별점을 남길 사진 기록을 찾을 수 없습니다.' });
        return;
      }
      if(!db.prepare("SELECT id FROM human_events WHERE id=? AND visibility='PUBLIC' AND moderationStatus='visible'").get(existing.id)){res.sendStatus(404);return;}
      const body = req.body as { raterKey?: string; stars?: number };
      if(res.locals.accountMode==='toss')body.raterKey=res.locals.authOwner;
      const raterKey = (body.raterKey || 'local-traveler').trim() || 'local-traveler';
      const stars = Math.round(Number(body.stars));
      if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
        res.status(400).json({ error: '별점은 1점부터 5점 사이여야 합니다.' });
        return;
      }
      const { photo, bonusEarned } = ratePhoto(db, existing.id, raterKey, stars);
      res.json({
        photo:photo?{...photo,ownerKey:photo.ownerKey===raterKey?raterKey:''}:null,
        photos: listVisiblePhotos(db, raterKey),
        rewards: getTravelerRewards(db, raterKey),
        bonusEarned,
      });
    } catch (err) {
      console.error('Rate photo error:', err);
      res.status(500).json({ error: '별점 저장 중 오류가 발생했습니다.' });
    }
  });

  app.delete('/api/v2/photos/:id', ownsPhoto, (req, res) => {
    const existing = getPhotoById(db, req.params.id);
    if (!existing) {
      res.status(404).json({ error: '사진 기록을 찾을 수 없습니다.' });
      return;
    }

    db.prepare('DELETE FROM photo_ratings WHERE photoId = ?').run(existing.id);
    db.prepare('DELETE FROM spot_stamps WHERE photoId = ?').run(existing.id);
    db.prepare('DELETE FROM human_events WHERE id = ?').run(existing.id);

    if (existing.photoUrl.startsWith('/uploads/')) {
      const filePath = path.join(UPLOADS_DIR, path.basename(existing.photoUrl));
      if (fs.existsSync(filePath)) {
        fs.unlink(filePath, () => {});
      }
    }

    if (existing.placeId) {
      recomputePlaceProgress(db, existing.placeId);
    }

    recordTravelEvent(db, 'PHOTO_DELETED', existing.ownerKey, 'TravelPhoto', existing.id, existing.sourceType, {
      title: existing.title,
      regionName: existing.regionName,
      authorName: existing.authorName,
    });

    res.json({
      deletedId: existing.id,
      exploration: listExplorationProgress(db, existing.ownerKey),
      rewards: getTravelerRewards(db, existing.ownerKey),
    });
  });

  app.get('/api/v2/exploration/progress', (req, res) => {
    const viewerKey = typeof req.query.viewerKey === 'string' ? req.query.viewerKey : 'local-traveler';
    res.json({
      exploration: listExplorationProgress(db, viewerKey),
      rewards: getTravelerRewards(db, viewerKey),
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: '요청한 API 경로를 찾을 수 없습니다.' });
  });

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api')) {
      console.error('API error:', err);
      res.status(500).json({ error: '서버 요청 처리 중 오류가 발생했습니다.' });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use('/assets', serveBuiltAssets(path.join(distDir, 'assets')));
    app.use(express.static(distDir, { setHeaders(res, file) {
      if (file.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
    } }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return new Promise<ReturnType<typeof app.listen>>((resolve, reject) => {
    const server = app.listen(port, HOST);
    server.once('close',()=>{stopRequestExpiry();stopTranslationWorker();dining?.close();});
    server.once('error', reject);
    server.once('listening', () => {
      server.off('error', reject);
      const bound = server.address();
      console.log(`ONE WORLD Korea 3D Travel server listening on http://${HOST}:${typeof bound === 'object' ? bound?.port : port}`);
      resolve(server);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
