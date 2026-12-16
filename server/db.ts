import fs from 'node:fs';
import { initializeObjects, pointBalance } from './community-objects.ts';
import { initializeModeration } from './moderation.ts';
import { initializeBusinesses,withBusiness,businessVisibleSql } from './businesses.ts';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  ExplorationEntry,
  Place,
  SpotStampItem,
  TravelFeedItem,
  TravelPhoto,
  TravelerRewards,
} from '../src/types/world.ts';
import { inferSpotTheme, inferSpotType, type SpotThemeId, type SpotTypeId } from '../src/utils/themes.ts';
import { SEED_PLACES } from './seedData.ts';
import { realPhotoSql } from './photo-provenance.ts';
import { enrichOriginalPlace } from './tourism-public.ts';
import {isRegisteredPlaceKind,markerGrowth} from '../src/mobile/registeredPlaces.ts';
import {initializeMarkerRecommendations} from './marker-recommendations.ts';

const DATA_DIR = path.resolve(process.cwd(), process.env.DATA_DIR || 'data');
const DB_PATH = path.join(DATA_DIR, 'oneworld.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  migrateLegacySchema(db);
  initializeModeration(db);
  initializeMarkerRecommendations(db);
  initializeObjects(db);
  initializeBusinesses(db);
  seedInitialData(db);
  dbInstance = db;
  return db;
}

function getColumns(db: DatabaseSync, tableName: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all() as { name: string }[];
  return new Set(rows.map((r) => r.name));
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS places (
      id TEXT PRIMARY KEY,
      cityId TEXT NOT NULL,
      cityName TEXT NOT NULL,
      province TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT '대한민국',
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      spotType TEXT NOT NULL DEFAULT 'landmark',
      theme TEXT NOT NULL DEFAULT 'nature',
      pointValue INTEGER NOT NULL DEFAULT 100,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      specialtyMaterial TEXT NOT NULL,
      description TEXT NOT NULL,
      originStory TEXT NOT NULL DEFAULT '',
      eventInfo TEXT NOT NULL DEFAULT '',
      isFeatured INTEGER NOT NULL DEFAULT 0,
      isPromoted INTEGER NOT NULL DEFAULT 0,
      isUserCreated INTEGER NOT NULL DEFAULT 0,
      createdBy TEXT NOT NULL DEFAULT '공식 추천',
      createdAt TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS human_events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      memo TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      elevation REAL NOT NULL DEFAULT 0,
      placeId TEXT,
      regionName TEXT NOT NULL,
      sourceType TEXT NOT NULL DEFAULT 'MAP_PINNED',
      privacyScope TEXT NOT NULL DEFAULT 'PUBLIC',
      visibility TEXT NOT NULL DEFAULT 'PUBLIC',
      authorName TEXT NOT NULL DEFAULT '여행자',
      ownerKey TEXT NOT NULL DEFAULT 'community',
      photoUrl TEXT NOT NULL,
      cameraModel TEXT,
      exifIso INTEGER,
      exifAperture TEXT,
      exifFocalLength TEXT,
      takenAt TEXT,
      hasExifGps INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS photo_ratings (
      id TEXT PRIMARY KEY,
      photoId TEXT NOT NULL,
      raterKey TEXT NOT NULL,
      stars INTEGER NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      UNIQUE(photoId, raterKey)
    );

    CREATE TABLE IF NOT EXISTS spot_stamps (
      id TEXT PRIMARY KEY,
      ownerKey TEXT NOT NULL,
      placeId TEXT NOT NULL,
      photoId TEXT,
      stampType TEXT NOT NULL,
      pointsEarned INTEGER NOT NULL,
      distanceMeters INTEGER,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exploration_progress (
      placeId TEXT PRIMARY KEY,
      discovered INTEGER NOT NULL DEFAULT 0,
      humanRecorded INTEGER NOT NULL DEFAULT 0,
      humanVerified INTEGER NOT NULL DEFAULT 0,
      aiExplored INTEGER NOT NULL DEFAULT 0,
      shared INTEGER NOT NULL DEFAULT 0,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS world_events (
      eventId TEXT PRIMARY KEY,
      eventType TEXT NOT NULL,
      actorId TEXT NOT NULL,
      aggregateType TEXT NOT NULL,
      aggregateId TEXT NOT NULL,
      sourceType TEXT NOT NULL,
      payloadJson TEXT NOT NULL,
      occurredAt TEXT NOT NULL
    );
  `);
}

function defaultPointValueForPlace(placeId: string, isFeatured: number): number {
  if (
    placeId === 'place-seoul-namsan' ||
    placeId === 'place-seoul-lotte-tower' ||
    placeId === 'place-seoul-gyeongbokgung' ||
    placeId === 'place-suwon-janganmun' ||
    placeId === 'place-busan-gwangan-bridge' ||
    placeId === 'place-jeju-hallasan' ||
    placeId === 'place-world-paris-eiffel' ||
    placeId === 'place-world-tokyo-tower'
  ) {
    return 150;
  }
  return isFeatured ? 120 : 100;
}

function migrateLegacySchema(db: DatabaseSync): void {
  // Legacy AI tables may belong to another ONE WORLD generation. Preserve them
  // even when this travel app does not expose AI-life features.

  const placeCols = getColumns(db, 'places');
  if (!placeCols.has('isUserCreated')) {
    db.exec(`ALTER TABLE places ADD COLUMN isUserCreated INTEGER NOT NULL DEFAULT 0;`);
  }
  if (!placeCols.has('createdBy')) {
    db.exec(`ALTER TABLE places ADD COLUMN createdBy TEXT NOT NULL DEFAULT '공식 추천';`);
  }
  if (!placeCols.has('createdAt')) {
    db.exec(`ALTER TABLE places ADD COLUMN createdAt TEXT NOT NULL DEFAULT '';`);
  }
  if (!placeCols.has('theme')) {
    db.exec(`ALTER TABLE places ADD COLUMN theme TEXT NOT NULL DEFAULT 'nature';`);
  }
  if (!placeCols.has('pointValue')) {
    db.exec(`ALTER TABLE places ADD COLUMN pointValue INTEGER NOT NULL DEFAULT 100;`);
  }
  if (!placeCols.has('country')) {
    db.exec(`ALTER TABLE places ADD COLUMN country TEXT NOT NULL DEFAULT '대한민국';`);
  }
  if (!placeCols.has('spotType')) {
    db.exec(`ALTER TABLE places ADD COLUMN spotType TEXT NOT NULL DEFAULT 'landmark';`);
  }
  if (!placeCols.has('originStory')) {
    db.exec(`ALTER TABLE places ADD COLUMN originStory TEXT NOT NULL DEFAULT '';`);
  }
  if (!placeCols.has('eventInfo')) {
    db.exec(`ALTER TABLE places ADD COLUMN eventInfo TEXT NOT NULL DEFAULT '';`);
  }
  if (!placeCols.has('isPromoted')) {
    db.exec(`ALTER TABLE places ADD COLUMN isPromoted INTEGER NOT NULL DEFAULT 0;`);
  }

  const seedById = new Map(SEED_PLACES.map((s) => [s.id, s]));
  const existingPlaces = db
    .prepare(
      'SELECT id, name, category, isFeatured, isUserCreated, theme, pointValue, country, spotType, originStory, eventInfo FROM places',
    )
    .all() as {
    id: string;
    name: string;
    category: string;
    isFeatured: number;
    isUserCreated: number;
    theme: string;
    pointValue: number;
    country: string;
    spotType: string;
    originStory: string;
    eventInfo: string;
  }[];

  const updatePlaceMeta = db.prepare(`
    UPDATE places
    SET category = ?, theme = ?, pointValue = ?, country = ?, spotType = ?, originStory = ?, eventInfo = ?, description = COALESCE(NULLIF(?, ''), description)
    WHERE id = ?
  `);

  for (const row of existingPlaces) {
    const seedMatch = seedById.get(row.id);
    const nextCategory = seedMatch ? seedMatch.category : row.category;
    const nextName = seedMatch ? seedMatch.name : row.name;
    const inferredTheme = inferSpotTheme(nextCategory, nextName);
    const inferredType =
      seedMatch?.spotType || inferSpotType(nextCategory, nextName, Boolean(row.isUserCreated));
    const nextCountry = seedMatch?.country || row.country || '대한민국';
    const nextOrigin = row.originStory || seedMatch?.originStory || '';
    const nextEvent = row.eventInfo || seedMatch?.eventInfo || '';
    const pts = row.id.startsWith('business-') ? 0 :
      row.pointValue && row.pointValue > 100
        ? row.pointValue
        : defaultPointValueForPlace(row.id, row.isFeatured);

    updatePlaceMeta.run(
      nextCategory,
      inferredTheme,
      pts,
      nextCountry,
      inferredType,
      nextOrigin,
      nextEvent,
      seedMatch?.description || '',
      row.id,
    );
  }

  const photoCols = getColumns(db, 'human_events');
  if (!photoCols.has('registeredPlaceKind')) db.exec('ALTER TABLE human_events ADD COLUMN registeredPlaceKind TEXT');
  let addedVisibility = false;
  if (!photoCols.has('visibility')) {
    db.exec(`ALTER TABLE human_events ADD COLUMN visibility TEXT NOT NULL DEFAULT 'PUBLIC';`);
    addedVisibility = true;
  }
  if (!photoCols.has('authorName')) {
    db.exec(`ALTER TABLE human_events ADD COLUMN authorName TEXT NOT NULL DEFAULT '여행자';`);
  }
  if (!photoCols.has('ownerKey')) {
    db.exec(`ALTER TABLE human_events ADD COLUMN ownerKey TEXT NOT NULL DEFAULT 'community';`);
  }

  if (addedVisibility && photoCols.has('privacyScope')) {
    db.exec(`
      UPDATE human_events
      SET visibility = CASE
        WHEN privacyScope = 'PRIVATE' AND id NOT LIKE 'human-evt-%' THEN 'PRIVATE'
        ELSE 'PUBLIC'
      END;
    `);
  }

  // Unsupported event types remain stored; visibility is a read-model concern.
}

function seedInitialData(db: DatabaseSync): void {
  const now = new Date().toISOString();
  const insertPlace = db.prepare(`
    INSERT OR IGNORE INTO places (
      id, cityId, cityName, province, country, name, category, spotType, theme, pointValue, lat, lng,
      specialtyMaterial, description, originStory, eventInfo, isFeatured, isPromoted, isUserCreated, createdBy, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '공식 추천', ?)
  `);
  const insertProgress = db.prepare(`
    INSERT OR IGNORE INTO exploration_progress (placeId, discovered, humanRecorded, humanVerified, aiExplored, shared, updatedAt)
    VALUES (?, ?, 0, 0, 0, 0, ?)
  `);

  for (const p of SEED_PLACES) {
    const theme = inferSpotTheme(p.category, p.name);
    const spotType = p.spotType || inferSpotType(p.category, p.name, false);
    const pointValue = defaultPointValueForPlace(p.id, p.isFeatured);
    insertPlace.run(
      p.id,
      p.cityId,
      p.cityName,
      p.province,
      p.country || '대한민국',
      p.name,
      p.category,
      spotType,
      theme,
      pointValue,
      p.lat,
      p.lng,
      p.specialtyMaterial,
      p.description,
      p.originStory || '',
      p.eventInfo || '',
      p.isFeatured,
      p.isPromoted ? 1 : 0,
      now,
    );
    insertProgress.run(p.id, p.isFeatured ? 1 : 0, now);
  }

  // Community posts and ratings start empty. Legacy fixtures are retained in storage
  // and excluded at read time by realPhotoSql, never recreated on startup.
}

function mapPlaceRow(r: Record<string, unknown>): Place {
  const category = String(r.category);
  const name = String(r.name);
  const isUserCreated = Boolean(r.isUserCreated);
  const theme = (r.theme ? String(r.theme) : inferSpotTheme(category, name)) as SpotThemeId;
  const spotType = (r.spotType ? String(r.spotType) : inferSpotType(category, name, isUserCreated)) as SpotTypeId;
  return {
    id: String(r.id),
    cityId: String(r.cityId),
    cityName: String(r.cityName),
    province: String(r.province),
    country: String(r.country || '대한민국'),
    name,
    category,
    spotType,
    theme,
    pointValue: Number(r.pointValue ?? 100),
    lat: Number(r.lat),
    lng: Number(r.lng),
    specialtyMaterial: String(r.specialtyMaterial),
    description: String(r.description),
    originStory: String(r.originStory || ''),
    eventInfo: String(r.eventInfo || ''),
    isFeatured: Number(r.isFeatured),
    isPromoted: Boolean(r.isPromoted),
    isUserCreated,
    createdBy: String(r.createdBy || '공식 추천'),
    createdAt: String(r.createdAt || ''),
    photoCount: Number(r.photoCount ?? 0),
  };
}

export function listPlaces(db: DatabaseSync): Place[] {
  const rows = db
    .prepare(`
      SELECT p.*,
        (SELECT COUNT(*) FROM human_events he WHERE he.placeId = p.id AND he.visibility = 'PUBLIC' AND he.moderationStatus = 'visible' AND ${realPhotoSql('he')}) as photoCount
      FROM places p
      WHERE NOT EXISTS(SELECT 1 FROM community_objects c WHERE c.placeId=p.id)
        AND ${businessVisibleSql}
      ORDER BY p.isPromoted DESC, p.isUserCreated DESC, p.isFeatured DESC, p.country ASC, p.cityName ASC, p.name ASC
    `)
    .all() as Record<string, unknown>[];

  return rows.map(row=>withBusiness(db,enrichOriginalPlace(mapPlaceRow(row))));
}

export function getPlaceById(db: DatabaseSync, id: string): Place | null {
  const row = db
    .prepare(`
      SELECT p.*,
        (SELECT COUNT(*) FROM human_events he WHERE he.placeId = p.id AND he.visibility = 'PUBLIC' AND he.moderationStatus = 'visible' AND ${realPhotoSql('he')}) as photoCount
      FROM places p
      WHERE p.id = ? AND ${businessVisibleSql}
    `)
    .get(id) as Record<string, unknown> | undefined;
  return row ? withBusiness(db,enrichOriginalPlace(mapPlaceRow(row))) : null;
}

export function listVisiblePhotos(db: DatabaseSync, viewerKey?: string, markersOnly=false): TravelPhoto[] {
  const key = viewerKey || 'local-traveler';
  const placeFilter=markersOnly?"AND he.visibility = 'PUBLIC' AND he.registeredPlaceKind IS NOT NULL":'';
  const rows = (
    viewerKey
      ? db
          .prepare(`
            SELECT he.*,
              CASE WHEN he.registeredPlaceKind IS NOT NULL THEN (SELECT COUNT(*) FROM marker_votes m WHERE m.markerId=he.id) END AS markerVotes,
              CASE WHEN he.registeredPlaceKind IS NOT NULL THEN EXISTS(SELECT 1 FROM marker_votes m WHERE m.markerId=he.id AND m.travelerKey=?) END AS markerVoted,
              COALESCE((SELECT AVG(pr.stars) FROM photo_ratings pr WHERE pr.photoId = he.id), 0) as ratingAvg,
              COALESCE((SELECT COUNT(*) FROM photo_ratings pr WHERE pr.photoId = he.id), 0) as ratingCount,
              COALESCE((SELECT SUM(pr.stars) FROM photo_ratings pr WHERE pr.photoId = he.id), 0) as ratingSum,
              (SELECT pr.stars FROM photo_ratings pr WHERE pr.photoId = he.id AND pr.raterKey = ? LIMIT 1) as myRating
            FROM human_events he
            WHERE (he.visibility = 'PUBLIC' OR he.ownerKey = ?) AND he.moderationStatus = 'visible' ${placeFilter} AND ${realPhotoSql('he')}
            ORDER BY ratingSum DESC, ratingAvg DESC, COALESCE(he.takenAt, he.createdAt) DESC
          `)
          .all(key, key, key)
      : db
          .prepare(`
            SELECT he.*,
              CASE WHEN he.registeredPlaceKind IS NOT NULL THEN (SELECT COUNT(*) FROM marker_votes m WHERE m.markerId=he.id) END AS markerVotes,
              COALESCE((SELECT AVG(pr.stars) FROM photo_ratings pr WHERE pr.photoId = he.id), 0) as ratingAvg,
              COALESCE((SELECT COUNT(*) FROM photo_ratings pr WHERE pr.photoId = he.id), 0) as ratingCount,
              COALESCE((SELECT SUM(pr.stars) FROM photo_ratings pr WHERE pr.photoId = he.id), 0) as ratingSum,
              NULL as myRating
            FROM human_events he
            WHERE he.visibility = 'PUBLIC' AND he.moderationStatus = 'visible' ${placeFilter} AND ${realPhotoSql('he')}
            ORDER BY ratingSum DESC, ratingAvg DESC, COALESCE(he.takenAt, he.createdAt) DESC
          `)
          .all()
  ) as Record<string, unknown>[];
  return rows.map(r=>{const photo=mapPhotoRow(r);return {...photo,ownerKey:photo.ownerKey===viewerKey?photo.ownerKey:''}});
}

export function getPhotoById(db: DatabaseSync, id: string, viewerKey?: string): TravelPhoto | null {
  const key = viewerKey || 'local-traveler';
  const row = db
    .prepare(`
      SELECT he.*,
        COALESCE((SELECT AVG(pr.stars) FROM photo_ratings pr WHERE pr.photoId = he.id), 0) as ratingAvg,
        COALESCE((SELECT COUNT(*) FROM photo_ratings pr WHERE pr.photoId = he.id), 0) as ratingCount,
        COALESCE((SELECT SUM(pr.stars) FROM photo_ratings pr WHERE pr.photoId = he.id), 0) as ratingSum,
        (SELECT pr.stars FROM photo_ratings pr WHERE pr.photoId = he.id AND pr.raterKey = ? LIMIT 1) as myRating
      FROM human_events he
      WHERE he.id = ? AND ${realPhotoSql('he')}
    `)
    .get(key, id) as Record<string, unknown> | undefined;
  return row ? mapPhotoRow(row) : null;
}

function mapPhotoRow(r: Record<string, unknown>): TravelPhoto {
  const rawSource = String(r.sourceType || '');
  const sourceType: TravelPhoto['sourceType'] =
    rawSource === 'EXIF_VERIFIED' || rawSource === 'HUMAN_VERIFIED' || Boolean(r.hasExifGps)
      ? 'EXIF_VERIFIED'
      : 'MAP_PINNED';

  const visRaw = String(r.visibility || r.privacyScope || 'PUBLIC');
  const visibility: TravelPhoto['visibility'] = visRaw === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';

  const ratingCount = Number(r.ratingCount ?? 0);
  const ratingSum = Number(r.ratingSum ?? 0);
  const ratingAvg = ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : 0;

  return {
    id: String(r.id),
    title: String(r.title),
    memo: String(r.memo),
    ...(isRegisteredPlaceKind(r.registeredPlaceKind) ? {registeredPlaceKind:r.registeredPlaceKind,
      ...(visibility==='PUBLIC'&&r.markerVotes!=null?{markerGrowth:markerGrowth(Number(r.markerVotes),Boolean(r.markerVoted))}:{})} : {}),
    lat: Number(r.lat),
    lng: Number(r.lng),
    elevation: Number(r.elevation ?? 0),
    placeId: r.placeId ? String(r.placeId) : null,
    regionName: String(r.regionName),
    sourceType,
    visibility,
    authorName: String(r.authorName || '여행자'),
    ownerKey: String(r.ownerKey || 'community'),
    photoUrl: String(r.photoUrl),
    cameraModel: r.cameraModel ? String(r.cameraModel) : null,
    exifIso: r.exifIso !== null && r.exifIso !== undefined ? Number(r.exifIso) : null,
    exifAperture: r.exifAperture ? String(r.exifAperture) : null,
    exifFocalLength: r.exifFocalLength ? String(r.exifFocalLength) : null,
    takenAt: r.takenAt ? String(r.takenAt) : null,
    hasExifGps: Boolean(r.hasExifGps),
    ratingAvg,
    ratingCount,
    ratingSum,
    myRating: r.myRating !== null && r.myRating !== undefined ? Number(r.myRating) : null,
    createdAt: String(r.createdAt),
    updatedAt: String(r.updatedAt),
  };
}

export function ratePhoto(
  db: DatabaseSync,
  photoId: string,
  raterKey: string,
  stars: number,
): { photo: TravelPhoto | null; bonusEarned: number } {
  const existing = db
    .prepare('SELECT id FROM photo_ratings WHERE photoId = ? AND raterKey = ?')
    .get(photoId, raterKey) as { id: string } | undefined;

  const now = new Date().toISOString();
  let bonusEarned = 0;

  if (existing) {
    db.prepare('UPDATE photo_ratings SET stars = ?, updatedAt = ? WHERE id = ?').run(stars, now, existing.id);
  } else {
    const id = `rate-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    db.prepare(`
      INSERT INTO photo_ratings (id, photoId, raterKey, stars, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, photoId, raterKey, stars, now, now);

    const photo = getPhotoById(db, photoId, raterKey);
    if (photo && photo.ownerKey !== raterKey) {
      bonusEarned = 5;
      awardStampPoints(db, {
        ownerKey: raterKey,
        placeId: photo.placeId || 'community-rating',
        photoId,
        stampType: 'RATING_BONUS',
        pointsEarned: bonusEarned,
        distanceMeters: null,
      });
    }
  }

  return {
    photo: getPhotoById(db, photoId, raterKey),
    bonusEarned,
  };
}

export function awardStampPoints(
  db: DatabaseSync,
  params: {
    ownerKey: string;
    placeId: string;
    photoId?: string | null;
    stampType: 'GPS_STAMP' | 'PHOTO_SHARE' | 'SPOT_DISCOVERY' | 'RATING_BONUS';
    pointsEarned: number;
    distanceMeters: number | null;
  },
): void {
  const id = `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  db.prepare(`
    INSERT INTO spot_stamps (id, ownerKey, placeId, photoId, stampType, pointsEarned, distanceMeters, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.ownerKey,
    params.placeId,
    params.photoId || null,
    params.stampType,
    params.pointsEarned,
    params.distanceMeters,
    new Date().toISOString(),
  );
}

export function hasOwnerStampedPlace(db: DatabaseSync, ownerKey: string, placeId: string): boolean {
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM spot_stamps WHERE ownerKey = ? AND placeId = ? AND stampType = 'GPS_STAMP'`,
    )
    .get(ownerKey, placeId) as { cnt: number };
  return (row?.cnt ?? 0) > 0;
}

export function hasOwnerRecordedPlace(db: DatabaseSync, ownerKey: string, placeId: string): boolean {
  const row = db
    .prepare(`SELECT COUNT(*) as cnt FROM spot_stamps WHERE ownerKey = ? AND placeId = ?`)
    .get(ownerKey, placeId) as { cnt: number };
  return (row?.cnt ?? 0) > 0;
}

export function getTravelerRewards(db: DatabaseSync, ownerKey: string): TravelerRewards {
  const totals = db
    .prepare(`
      SELECT
        COALESCE(SUM(pointsEarned), 0) as totalPoints,
        COUNT(DISTINCT CASE WHEN stampType != 'RATING_BONUS' THEN placeId END) as stampedCount,
        COUNT(DISTINCT CASE WHEN stampType = 'GPS_STAMP' THEN placeId END) as gpsVerifiedCount
      FROM spot_stamps
      WHERE ownerKey = ?
    `)
    .get(ownerKey) as {
    totalPoints: number;
    stampedCount: number;
    gpsVerifiedCount: number;
  };

  const recentRows = db
    .prepare(`
      SELECT s.id, s.placeId, COALESCE(p.name, '사진 별점 참여') as placeName,
             s.stampType, s.pointsEarned, s.distanceMeters, s.createdAt
      FROM spot_stamps s
      LEFT JOIN places p ON p.id = s.placeId
      WHERE s.ownerKey = ?
      ORDER BY s.createdAt DESC
      LIMIT 12
    `)
    .all(ownerKey) as Record<string, unknown>[];

  const recentStamps: SpotStampItem[] = recentRows.map((r) => ({
    id: String(r.id),
    placeId: String(r.placeId),
    placeName: String(r.placeName),
    stampType: String(r.stampType) as SpotStampItem['stampType'],
    pointsEarned: Number(r.pointsEarned),
    distanceMeters:
      r.distanceMeters !== null && r.distanceMeters !== undefined ? Number(r.distanceMeters) : null,
    createdAt: String(r.createdAt),
  }));

  return {
    totalPoints: pointBalance(db,ownerKey),
    stampedCount: Number(totals?.stampedCount ?? 0),
    gpsVerifiedCount: Number(totals?.gpsVerifiedCount ?? 0),
    recentStamps,
  };
}

export function listExplorationProgress(db: DatabaseSync, viewerKey?: string): ExplorationEntry[] {
  const key = viewerKey || 'local-traveler';
  const rows = db
    .prepare(`
      SELECT
        p.id as placeId, p.name as placeName, p.cityName, p.province, p.country, p.category,
        p.spotType, p.theme, p.pointValue, p.specialtyMaterial, p.description, p.originStory, p.eventInfo,
        p.lat, p.lng, p.isPromoted, p.isUserCreated, p.createdBy,
        COALESCE(ep.discovered, 0) as discovered,
        EXISTS(SELECT 1 FROM human_events he WHERE he.placeId=p.id AND he.visibility='PUBLIC' AND he.moderationStatus='visible' AND he.hasExifGps=1 AND ${realPhotoSql('he')}) as humanVerified,
        COALESCE(ep.updatedAt, p.createdAt) as updatedAt,
        (SELECT COUNT(*) FROM human_events he WHERE he.placeId = p.id AND he.visibility = 'PUBLIC' AND he.moderationStatus = 'visible' AND ${realPhotoSql('he')}) as photoCount,
        (
          SELECT he.photoUrl
          FROM human_events he
          LEFT JOIN (
            SELECT photoId, SUM(stars) as sSum
            FROM photo_ratings
            GROUP BY photoId
          ) pr ON pr.photoId = he.id
          WHERE he.placeId = p.id AND he.visibility = 'PUBLIC' AND he.moderationStatus = 'visible' AND ${realPhotoSql('he')}
          ORDER BY COALESCE(pr.sSum, 0) DESC, COALESCE(he.takenAt, he.createdAt) DESC
          LIMIT 1
        ) as latestPhotoUrl,
        (SELECT COALESCE(SUM(ss.pointsEarned), 0) FROM spot_stamps ss WHERE ss.placeId = p.id AND ss.ownerKey = ?) as myPointsFromSpot
      FROM places p
      LEFT JOIN exploration_progress ep ON ep.placeId = p.id
      ORDER BY myPointsFromSpot DESC, p.isPromoted DESC, p.isUserCreated DESC, photoCount DESC, p.isFeatured DESC, p.country ASC, p.cityName ASC, p.name ASC
    `)
    .all(key) as Record<string, unknown>[];

  return rows.map((r) => {
    const category = String(r.category);
    const placeName = String(r.placeName);
    const isUserCreated = Boolean(r.isUserCreated);
    const myPts = Number(r.myPointsFromSpot ?? 0);
    return {
      placeId: String(r.placeId),
      placeName,
      cityName: String(r.cityName),
      province: String(r.province),
      country: String(r.country || '대한민국'),
      category,
      spotType: (r.spotType ? String(r.spotType) : inferSpotType(category, placeName, isUserCreated)) as SpotTypeId,
      theme: (r.theme ? String(r.theme) : inferSpotTheme(category, placeName)) as SpotThemeId,
      pointValue: Number(r.pointValue ?? 100),
      specialtyMaterial: String(r.specialtyMaterial),
      description: String(r.description),
      originStory: String(r.originStory || ''),
      eventInfo: String(r.eventInfo || ''),
      lat: Number(r.lat),
      lng: Number(r.lng),
      isPromoted: Boolean(r.isPromoted),
      isUserCreated,
      createdBy: String(r.createdBy || '공식 추천'),
      discovered: Boolean(r.discovered),
      humanVerified: Boolean(r.humanVerified),
      stampedByMe: myPts > 0,
      myPointsFromSpot: myPts,
      photoCount: Number(r.photoCount ?? 0),
      latestPhotoUrl: r.latestPhotoUrl ? String(r.latestPhotoUrl) : null,
      updatedAt: String(r.updatedAt || ''),
    };
  });
}

export function recomputePlaceProgress(db: DatabaseSync, placeId: string): void {
  const now = new Date().toISOString();
  const stats = db
    .prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN hasExifGps = 1 THEN 1 ELSE 0 END) as verifiedCount
      FROM human_events
      WHERE placeId = ? AND ${realPhotoSql()}
    `)
    .get(placeId) as { total: number; verifiedCount: number | null };

  const placeRow = db.prepare('SELECT isFeatured, isUserCreated FROM places WHERE id = ?').get(placeId) as
    | { isFeatured: number; isUserCreated: number }
    | undefined;

  const humanRecorded = (stats?.total ?? 0) > 0 ? 1 : 0;
  const humanVerified = (stats?.verifiedCount ?? 0) > 0 ? 1 : 0;
  const discovered =
    humanRecorded || humanVerified || (placeRow?.isFeatured ?? 0) || (placeRow?.isUserCreated ?? 0) ? 1 : 0;

  db.prepare(`
    INSERT INTO exploration_progress (placeId, discovered, humanRecorded, humanVerified, aiExplored, shared, updatedAt)
    VALUES (?, ?, ?, ?, 0, 0, ?)
    ON CONFLICT(placeId) DO UPDATE SET
      discovered = excluded.discovered,
      humanRecorded = excluded.humanRecorded,
      humanVerified = excluded.humanVerified,
      updatedAt = excluded.updatedAt
  `).run(placeId, discovered, humanRecorded, humanVerified, now);
}

export function listTravelFeed(db: DatabaseSync, limit = 24): TravelFeedItem[] {
  const rows = db
    .prepare(`SELECT * FROM world_events w WHERE NOT EXISTS(SELECT 1 FROM human_events h WHERE h.id=w.aggregateId AND (h.moderationStatus!='visible' OR h.visibility!='PUBLIC' OR NOT ${realPhotoSql('h')})) ORDER BY occurredAt DESC LIMIT ?`)
    .all(limit) as Record<string, unknown>[];

  return rows.map((r) => {
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(String(r.payloadJson || '{}'));
    } catch {
      payload = {};
    }
    const rawType = String(r.eventType);
    const eventType: TravelFeedItem['eventType'] =
      rawType === 'SPOT_REGISTERED'
        ? 'SPOT_REGISTERED'
        : rawType === 'PHOTO_SHARED'
          ? 'PHOTO_SHARED'
          : rawType === 'HUMAN_EVENT_DELETED' || rawType === 'PHOTO_DELETED'
            ? 'PHOTO_DELETED'
            : 'PHOTO_RECORDED';

    return {
      eventId: String(r.eventId),
      eventType,
      actorName: String(payload.authorName || payload.createdBy || '여행자'),
      targetTitle: String(payload.title || payload.name || '새 여행 기록'),
      regionName: String(payload.regionName || payload.cityName || '세계'),
      occurredAt: String(r.occurredAt),
    };
  });
}

export function recordTravelEvent(
  db: DatabaseSync,
  eventType: TravelFeedItem['eventType'],
  actorId: string,
  aggregateType: string,
  aggregateId: string,
  sourceType: string,
  payload: Record<string, unknown>,
): void {
  const eventId = `wevt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(`
    INSERT INTO world_events (eventId, eventType, actorId, aggregateType, aggregateId, sourceType, payloadJson, occurredAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventId,
    eventType,
    actorId,
    aggregateType,
    aggregateId,
    sourceType,
    JSON.stringify(payload),
    new Date().toISOString(),
  );
}
