import test from 'node:test';
import assert from 'node:assert/strict';
import { dampAngle } from './animation';
import { BED_MATTRESS_TOP_Y, DEFAULT_SAVE_DATA, HOUSE_BOUNDS, PERSONALIZATION_TEXT, WORLD_SPOTS } from './config';
import {
  computeSwingSeatWorldPos,
  findPath,
  getGroundHeightAt,
  getZoneAt,
  isInsideHouse,
  isWalkablePoint,
} from './pathfinding';
import {
  advanceGameClock,
  checkMotherInvitation,
  computeLightingState,
  computeWallCutaway,
  formatGameClock,
  isBedtimeHour,
  loadLocalSave,
  resolveAyahRoutine,
  resolveIbuRoutine,
  saveLocalData,
} from './simulation';

test('house dimensions adhere strictly to 6m width x 10m length ratio', () => {
  const width = HOUSE_BOUNDS.maxX - HOUSE_BOUNDS.minX;
  const length = HOUSE_BOUNDS.maxZ - HOUSE_BOUNDS.minZ;
  assert.equal(width, 6.0);
  assert.equal(length, 10.0);
  assert.equal(width / length, 0.6);
});

test('room zone mapping matches Rumah Aizah 6x10 floor plan', () => {
  assert.equal(getZoneAt(0, 3.0), 'halaman_depan');
  assert.equal(getZoneAt(0, 0.8), 'teras');
  assert.equal(getZoneAt(0, -1.5), 'ruang_tamu');
  assert.equal(getZoneAt(-1.5, -4.2), 'dapur');
  assert.equal(getZoneAt(1.5, -4.2), 'kamar_mandi');
  assert.equal(getZoneAt(0, -4.5), 'koridor');
  assert.equal(getZoneAt(-1.5, -8.0), 'kamar_aizah');
  assert.equal(getZoneAt(1.5, -8.0), 'kamar_ortu');
  assert.equal(isInsideHouse(0, -5), true);
  assert.equal(isInsideHouse(0, 2), false);
});

test('A* pathfinding routes through open doors, smooths straight segments, and blocks when front door is closed', () => {
  const openDoors = { ...DEFAULT_SAVE_DATA.doorsOpen, pintu_depan: true, pintu_kamar_aizah: true };
  const routeIn = findPath({ x: 0, z: 2.5 }, { x: -1.1, z: -7.5 }, openDoors);
  assert.equal(routeIn.reachable, true);
  assert.ok(routeIn.points.length >= 2);

  // Straight unobstructed walk in the yard should string-pull to minimal waypoints (smooth, non-jagged)
  const straightYard = findPath({ x: -1.5, z: 6.2 }, { x: 2.2, z: 6.2 }, openDoors);
  assert.equal(straightYard.reachable, true);
  assert.ok(straightYard.points.length <= 3);

  const closedFront = { ...openDoors, pintu_depan: false };
  const blockedRoute = findPath({ x: 0, z: 2.5 }, { x: 0, z: -1.8 }, closedFront);
  assert.equal(blockedRoute.reachable, false);
});

test('dampAngle interpolates smoothly across the +/-PI wrap boundary', () => {
  const current = Math.PI - 0.1;
  const target = -Math.PI + 0.1;
  const stepped = dampAngle(current, target, 10, 0.05);
  // Shortest arc moves in the positive direction across +PI rather than spinning backwards through 0
  assert.ok(stepped > current);
});

test('outdoorOnly vehicle pathfinding stays outside house walls', () => {
  const route = findPath(
    { x: -2.4, z: 4.3 },
    { x: 2.0, z: 5.8 },
    DEFAULT_SAVE_DATA.doorsOpen,
    { outdoorOnly: true },
  );
  assert.equal(route.reachable, true);
  for (const pt of route.points) {
    assert.equal(isInsideHouse(pt.x, pt.z), false);
  }
});

test('clock advances accurately and wraps across midnight', () => {
  assert.equal(formatGameClock(9 * 60 + 15), '09:15');
  const next = advanceGameClock(1435, 1, 10, 24); // 1 game min per real sec at 24m/day
  assert.equal(next.dayNumber, 2);
  assert.ok(next.gameMinutes >= 4.9 && next.gameMinutes <= 5.1);
});

test('Ayah switches to work outfit while working, eats in living room, prays on internal schedule, and shelters in rain', () => {
  const work = resolveAyahRoutine(10 * 60, 'cerah', null);
  assert.equal(work.activity, 'working');
  assert.equal(work.outfit, 'work');
  assert.equal(work.offMap, true);

  const dinner = resolveAyahRoutine(19 * 60 + 20, 'cerah', null);
  assert.equal(dinner.activity, 'eating');
  assert.equal(getZoneAt(dinner.targetX, dinner.targetZ), 'ruang_tamu');

  const prayer = resolveAyahRoutine(18 * 60 + 10, 'cerah', null);
  assert.equal(prayer.activity, 'praying');
  assert.ok(prayer.label.includes('Maghrib'));

  const coffeeSun = resolveAyahRoutine(15 * 60, 'cerah', null);
  assert.equal(coffeeSun.activity, 'coffee');
  const coffeeRain = resolveAyahRoutine(15 * 60, 'hujan', null);
  assert.equal(coffeeRain.activity, 'sheltering');
});

test('Ibu wears baby blue hijab while shopping, eats in living room, and shelters when raining', () => {
  const shop = resolveIbuRoutine(14 * 60 + 45, 'cerah', null);
  assert.equal(shop.activity, 'shopping');
  assert.equal(shop.outfit, 'shopping');

  const breakfast = resolveIbuRoutine(7 * 60 + 15, 'cerah', null);
  assert.equal(breakfast.activity, 'eating');
  assert.equal(getZoneAt(breakfast.targetX, breakfast.targetZ), 'ruang_tamu');

  const rain = resolveIbuRoutine(14 * 60 + 45, 'hujan', null);
  assert.equal(rain.activity, 'sheltering');
});

test('Mother invitations trigger living-room dining at mealtimes and respect snooze/dismiss without locking', () => {
  const dismissed = new Set<string>();
  const snoozed = new Map<string, number>();

  const lunch = checkMotherInvitation(12 * 60 + 10, 1, dismissed, snoozed);
  assert.ok(lunch);
  assert.equal(lunch.kind, 'makan');
  assert.equal(lunch.targetAction, 'eat_and_watch_tv');
  assert.equal(getZoneAt(lunch.targetX, lunch.targetZ), 'ruang_tamu');

  // Snooze for 30 game minutes
  snoozed.set(lunch.id, 1 * 1440 + 12 * 60 + 40);
  const duringSnooze = checkMotherInvitation(12 * 60 + 20, 1, dismissed, snoozed);
  assert.equal(duringSnooze, null);

  // Dismiss permanently for the day
  dismissed.add(lunch.id);
  const afterDismiss = checkMotherInvitation(12 * 60 + 50, 1, dismissed, snoozed);
  assert.equal(afterDismiss, null);

  const bedtime = checkMotherInvitation(20 * 60 + 30, 1, dismissed, snoozed);
  assert.ok(bedtime);
  assert.equal(bedtime.kind, 'tidur');
});

test('lighting responds to day/night and weather', () => {
  const noonClear = computeLightingState(12 * 60, 'cerah');
  const noonRain = computeLightingState(12 * 60, 'hujan');
  const night = computeLightingState(22 * 60, 'cerah');
  assert.ok(noonClear.sunIntensity > noonRain.sunIntensity);
  assert.equal(night.isNight, true);
  assert.ok(night.indoorLightIntensity > noonClear.indoorLightIntensity);
});

test('local save persistence round-trips cleanly and personalization matches brief', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  const custom = {
    ...DEFAULT_SAVE_DATA,
    aizahOutfit: 'pyjama' as const,
    weather: 'hujan' as const,
  };
  assert.equal(saveLocalData(custom, mockStorage), true);
  const loaded = loadLocalSave(mockStorage);
  assert.equal(loaded.aizahOutfit, 'pyjama');
  assert.equal(loaded.weather, 'hujan');
  assert.equal(PERSONALIZATION_TEXT, 'Game ini dibuat khusus untuk Aizah Nadziratul Azmi');
});

test('computeWallCutaway keeps walls solid outdoors and drops obstructing walls across 360° interior angles', () => {
  const exterior = computeWallCutaway(3.5, 4.5, 0, -2.0, false);
  assert.deepEqual(exterior, { front: 1, back: 1, left: 1, right: 1, interior: 1 });

  // Camera orbiting front-right indoors should drop front, right, and interior partitions while keeping back & left intact
  const frontRight = computeWallCutaway(3.2, 2.2, 0, -2.5, true);
  assert.equal(frontRight.front, 0.06);
  assert.equal(frontRight.right, 0.06);
  assert.equal(frontRight.back, 1.0);
  assert.equal(frontRight.left, 1.0);
  assert.equal(frontRight.interior, 0.16);

  // Camera orbiting back-left indoors should drop back, left, and interior partitions while keeping front & right intact
  const backLeft = computeWallCutaway(-3.5, -11.5, 0, -6.5, true);
  assert.equal(backLeft.back, 0.06);
  assert.equal(backLeft.left, 0.06);
  assert.equal(backLeft.front, 1.0);
  assert.equal(backLeft.right, 1.0);
  assert.equal(backLeft.interior, 0.16);
});

test('open-concept kitchen is directly reachable from living room without any kitchen wall or door', () => {
  const closedInteriorDoors = {
    ...DEFAULT_SAVE_DATA.doorsOpen,
    pintu_kamar_mandi: false,
    pintu_kamar_aizah: false,
    pintu_kamar_ortu: false,
  };
  const route = findPath({ x: -1.1, z: -2.4 }, { x: -1.55, z: -4.45 }, closedInteriorDoors);
  assert.equal(route.reachable, true);
  assert.equal('pintu_dapur' in DEFAULT_SAVE_DATA.doorsOpen, false);
});

test('getGroundHeightAt returns exact surface top Y for interior, porch, walkway, playground mat, and lawn', () => {
  assert.equal(getGroundHeightAt(0, -2.0), 0.1);
  assert.equal(getGroundHeightAt(0, 0.7), 0.155);
  assert.equal(getGroundHeightAt(0, 4.0), 0.035);
  assert.equal(getGroundHeightAt(4.15, 3.35), 0.026);
  assert.equal(getGroundHeightAt(-3.5, 4.0), 0.002);
});

test('automatic 21:00 bedtime triggers at 21:00 and sends Ayah and Ibu to sleep', () => {
  assert.equal(isBedtimeHour(20 * 60 + 59), false);
  assert.equal(isBedtimeHour(21 * 60), true);
  assert.equal(isBedtimeHour(23 * 60 + 30), true);
  assert.equal(isBedtimeHour(5 * 60), true);
  assert.equal(isBedtimeHour(6 * 60), false);

  const ayahNight = resolveAyahRoutine(21 * 60 + 5, 'cerah', null);
  const ibuNight = resolveIbuRoutine(21 * 60 + 5, 'cerah', null);
  assert.equal(ayahNight.activity, 'sleeping');
  assert.equal(ibuNight.activity, 'sleeping');
});

test('computeSwingSeatWorldPos matches right-hand-rule swingPivot.rotation.x without inverting direction', () => {
  const rest = computeSwingSeatWorldPos(0);
  assert.equal(rest.x, 5.0);
  assert.ok(Math.abs(rest.y - 0.63) < 0.001);
  assert.ok(Math.abs(rest.z - 3.15) < 0.001);

  // Negative rotation around +X swings the lower seat FORWARD (+Z) and lifts Y cleanly
  const forward = computeSwingSeatWorldPos(-0.5);
  assert.ok(forward.z > rest.z + 0.6, 'negative swingAngle must swing seat forward (+Z)');
  assert.ok(forward.y > rest.y + 0.1, 'swinging forward must raise seat height');

  // Positive rotation around +X swings the lower seat BACKWARD (-Z) symmetrically
  const backward = computeSwingSeatWorldPos(0.5);
  assert.ok(backward.z < rest.z - 0.6, 'positive swingAngle must swing seat backward (-Z)');
  assert.ok(Math.abs(backward.y - forward.y) < 0.001, 'forward/backward swing heights must be symmetric');
});

test('isWalkablePoint blocks interior walls and closed doors while allowing open passages and open kitchen', () => {
  const closedDoors = {
    ...DEFAULT_SAVE_DATA.doorsOpen,
    pintu_depan: false,
    pintu_kamar_mandi: false,
    pintu_kamar_aizah: false,
    pintu_kamar_ortu: false,
  };
  // Divider wall between bedrooms at x = 0, z = -8.5 must be blocked
  assert.equal(isWalkablePoint(0.0, -8.5, closedDoors), false);
  // Closed front door threshold at (0, 0) must be blocked
  assert.equal(isWalkablePoint(0.0, 0.0, closedDoors), false);
  // Open-concept kitchen lane at (-1.55, -4.45) must be walkable even with doors closed
  assert.equal(isWalkablePoint(-1.55, -4.45, closedDoors), true);
  // Open front doorway becomes walkable once opened
  assert.equal(isWalkablePoint(0.0, 0.0, { ...closedDoors, pintu_depan: true }), true);
});

test('sleeping anchors position Aizah, Ayah, and Ibu cleanly on top of mattresses and pillows without sinking', () => {
  const sleepCases = [
    { name: 'Aizah on own bed', spot: WORLD_SPOTS.aizahBedSleep, backDepth: 0.12, headLocalY: 0.94 },
    { name: 'Aizah on parents bed', spot: WORLD_SPOTS.ortuBedSleepAizah, backDepth: 0.12, headLocalY: 0.94 },
    { name: 'Ayah on parents bed', spot: WORLD_SPOTS.ortuBedSleepAyah, backDepth: 0.13, headLocalY: 1.56 },
    { name: 'Ibu on parents bed', spot: WORLD_SPOTS.ortuBedSleepIbu, backDepth: 0.12, headLocalY: 1.45 },
  ];

  const blanketTopY = BED_MATTRESS_TOP_Y + 0.028; // mattress (0.54) + blanket/duvet fold (~0.568)
  for (const c of sleepCases) {
    const lowestBackY = c.spot.y - c.backDepth;
    assert.ok(
      lowestBackY >= blanketTopY + 0.005,
      `${c.name} back surface (${lowestBackY.toFixed(3)}) must stay cleanly above mattress & blanket (${blanketTopY.toFixed(3)})`,
    );
    const headWorldZ = c.spot.z - c.headLocalY;
    assert.ok(
      headWorldZ >= -9.75 && headWorldZ <= -9.25,
      `${c.name} head Z (${headWorldZ.toFixed(2)}) should rest on the pillow zone (-9.75..-9.25)`,
    );
    assert.ok(
      c.spot.z <= -8.04,
      `${c.name} feet Z (${c.spot.z.toFixed(2)}) must stay inside bed footboard`,
    );
  }
});
