import {
  AYAH_PRAYER_TIMES,
  AYAH_SCHEDULE,
  BEDTIME_END_MIN,
  BEDTIME_START_MIN,
  DEFAULT_SAVE_DATA,
  IBU_SCHEDULE,
  INVITATION_WINDOWS,
  PRAYER_SPOT,
  WORLD_SPOTS,
} from './config';
import type {
  AyahOutfitId,
  IbuOutfitId,
  InvitationKind,
  MotherInvitation,
  NpcScheduleSlot,
  SaveData,
  WeatherType,
} from './types';

export const SAVE_STORAGE_KEY = 'rumah_aizah_save_v1';

export function formatGameClock(gameMinutes: number): string {
  const wrapped = ((Math.floor(gameMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isBedtimeHour(gameMinutes: number): boolean {
  const m = ((gameMinutes % 1440) + 1440) % 1440;
  return m >= BEDTIME_START_MIN || m < BEDTIME_END_MIN;
}

export function getDayPhaseLabel(gameMinutes: number): 'Pagi' | 'Siang' | 'Sore' | 'Malam' {
  const m = ((gameMinutes % 1440) + 1440) % 1440;
  if (m >= 330 && m < 660) return 'Pagi';
  if (m >= 660 && m < 930) return 'Siang';
  if (m >= 930 && m < 1110) return 'Sore';
  return 'Malam';
}

export function getWeatherLabel(weather: WeatherType): string {
  switch (weather) {
    case 'cerah':
      return 'Cerah';
    case 'mendung':
      return 'Mendung';
    case 'hujan':
      return 'Hujan';
  }
}

export function advanceGameClock(
  currentMinutes: number,
  currentDay: number,
  deltaSeconds: number,
  dayDurationMinutes: number,
): { gameMinutes: number; dayNumber: number } {
  const safeDuration = Math.max(2, dayDurationMinutes);
  const gameMinutesPerRealSecond = 1440 / (safeDuration * 60);
  let nextMin = currentMinutes + deltaSeconds * gameMinutesPerRealSecond;
  let nextDay = currentDay;
  while (nextMin >= 1440) {
    nextMin -= 1440;
    nextDay += 1;
  }
  return { gameMinutes: nextMin, dayNumber: nextDay };
}

/**
 * Deterministic lighting parameters computed from internal game clock & weather.
 */
export interface LightingState {
  skyHex: number;
  fogHex: number;
  sunColorHex: number;
  sunIntensity: number;
  hemiIntensity: number;
  indoorLightIntensity: number;
  sunElevationRad: number;
  sunAzimuthRad: number;
  isNight: boolean;
}

export function computeLightingState(gameMinutes: number, weather: WeatherType): LightingState {
  const hour = (((gameMinutes % 1440) + 1440) % 1440) / 60;
  // Smooth solar arc: sunrise ~5.5, noon 12, sunset ~18.5
  const dayFactor = Math.max(0, Math.sin(((hour - 5.5) / 13) * Math.PI));
  const isNight = hour < 5.5 || hour >= 18.8;
  const isGolden = (hour >= 5.2 && hour < 7.5) || (hour >= 16.5 && hour < 19.0);

  let skyHex = 0x8ccaf2;
  let fogHex = 0xb4dcf5;
  let sunColorHex = 0xffeed0;
  let sunIntensity = 1.08;
  let hemiIntensity = 0.52;
  let indoorLightIntensity = 0.2;

  if (isNight) {
    skyHex = 0x18233c;
    fogHex = 0x1e2c4a;
    sunColorHex = 0x90b0e4; // soft moonlight
    sunIntensity = 0.34;
    hemiIntensity = 0.28;
    indoorLightIntensity = 1.35;
  } else if (isGolden) {
    skyHex = 0xee9e72;
    fogHex = 0xebbb98;
    sunColorHex = 0xffad66;
    sunIntensity = 0.92;
    hemiIntensity = 0.46;
    indoorLightIntensity = 0.85;
  } else {
    skyHex = 0x7fc4f0;
    fogHex = 0xb2daf4;
    sunColorHex = 0xfff0d4;
    sunIntensity = 1.08;
    hemiIntensity = 0.54;
    indoorLightIntensity = 0.22;
  }

  if (weather === 'mendung') {
    skyHex = isNight ? 0x151e30 : 0x8fa3b4;
    fogHex = isNight ? 0x1b2438 : 0xa4b6c4;
    sunIntensity *= 0.55;
    hemiIntensity *= 0.82;
    indoorLightIntensity = Math.max(indoorLightIntensity, 0.7);
  } else if (weather === 'hujan') {
    skyHex = isNight ? 0x101726 : 0x5c7185;
    fogHex = isNight ? 0x151d2e : 0x6f8496;
    sunIntensity *= 0.36;
    hemiIntensity *= 0.68;
    indoorLightIntensity = Math.max(indoorLightIntensity, 1.05);
  }

  const sunElevationRad = isNight
    ? 0.45
    : 0.22 + dayFactor * 0.95;
  const sunAzimuthRad = ((hour - 6) / 12) * Math.PI - Math.PI * 0.25;

  return {
    skyHex,
    fogHex,
    sunColorHex,
    sunIntensity,
    hemiIntensity,
    indoorLightIntensity,
    sunElevationRad,
    sunAzimuthRad,
    isNight,
  };
}

/**
 * Resolve Ayah's active schedule slot including internal-clock 5-times prayer and rain shelter.
 */
export function resolveAyahRoutine(
  gameMinutes: number,
  weather: WeatherType,
  manualOutfitOverride: AyahOutfitId | null,
): {
  activity: NpcScheduleSlot['activity'];
  label: string;
  targetX: number;
  targetZ: number;
  outfit: AyahOutfitId;
  offMap: boolean;
} {
  const m = ((gameMinutes % 1440) + 1440) % 1440;

  // Check 5 internal prayer windows first (when Ayah is not away at work)
  const baseSlot =
    AYAH_SCHEDULE.find((s) => m >= s.startMin && m < s.endMin) ?? AYAH_SCHEDULE[0];

  if (!baseSlot.offMap) {
    const prayer = AYAH_PRAYER_TIMES.find((p) => m >= p.startMin && m < p.endMin);
    if (prayer) {
      return {
        activity: 'praying',
        label: `${prayer.name} di kamar`,
        targetX: PRAYER_SPOT.x,
        targetZ: PRAYER_SPOT.z,
        outfit: manualOutfitOverride ?? 'plaid',
        offMap: false,
      };
    }
  }

  // Seek shelter indoors if raining and scheduled outdoors (porch coffee)
  if (weather === 'hujan' && !baseSlot.offMap && baseSlot.targetZ > 0) {
    return {
      activity: 'sheltering',
      label: 'Berteduh di ruang tamu saat hujan',
      targetX: WORLD_SPOTS.livingRoomCenter.x + 0.5,
      targetZ: WORLD_SPOTS.livingRoomCenter.z,
      outfit: manualOutfitOverride ?? ((baseSlot.outfit as AyahOutfitId) || 'plaid'),
      offMap: false,
    };
  }

  return {
    activity: baseSlot.activity,
    label: baseSlot.label,
    targetX: baseSlot.targetX,
    targetZ: baseSlot.targetZ,
    outfit: manualOutfitOverride ?? ((baseSlot.outfit as AyahOutfitId) || 'plaid'),
    offMap: Boolean(baseSlot.offMap),
  };
}

/**
 * Resolve Ibu's active schedule slot including baby-blue shopping outfit and rain shelter.
 */
export function resolveIbuRoutine(
  gameMinutes: number,
  weather: WeatherType,
  manualOutfitOverride: IbuOutfitId | null,
): {
  activity: NpcScheduleSlot['activity'];
  label: string;
  targetX: number;
  targetZ: number;
  outfit: IbuOutfitId;
} {
  const m = ((gameMinutes % 1440) + 1440) % 1440;
  const baseSlot =
    IBU_SCHEDULE.find((s) => m >= s.startMin && m < s.endMin) ?? IBU_SCHEDULE[0];

  if (weather === 'hujan' && baseSlot.targetZ > 0) {
    return {
      activity: 'sheltering',
      label: 'Berteduh di dalam rumah saat hujan',
      targetX: WORLD_SPOTS.livingRoomCenter.x - 0.5,
      targetZ: WORLD_SPOTS.livingRoomCenter.z,
      outfit: manualOutfitOverride ?? ((baseSlot.outfit as IbuOutfitId) || 'home'),
    };
  }

  return {
    activity: baseSlot.activity,
    label: baseSlot.label,
    targetX: baseSlot.targetX,
    targetZ: baseSlot.targetZ,
    outfit: manualOutfitOverride ?? ((baseSlot.outfit as IbuOutfitId) || 'home'),
  };
}

/**
 * Check if Ibu should offer a gentle non-blocking invitation (eat, bath, sleep).
 */
export function checkMotherInvitation(
  gameMinutes: number,
  dayNumber: number,
  dismissedKeys: Set<string>,
  snoozedUntilMap: Map<string, number>,
): MotherInvitation | null {
  const m = ((gameMinutes % 1440) + 1440) % 1440;
  const absMinute = dayNumber * 1440 + m;

  for (let i = 0; i < INVITATION_WINDOWS.length; i++) {
    const win = INVITATION_WINDOWS[i];
    if (m >= win.startMin && m < win.endMin) {
      const key = `${dayNumber}-${win.kind}-${win.startMin}`;
      if (dismissedKeys.has(key)) continue;
      const snoozedUntil = snoozedUntilMap.get(key) ?? 0;
      if (absMinute < snoozedUntil) continue;
      return {
        id: key,
        kind: win.kind,
        title: win.title,
        message: win.message,
        targetX: win.targetX,
        targetZ: win.targetZ,
        targetAction: win.targetAction,
        triggeredAtDay: dayNumber,
      };
    }
  }
  return null;
}

export function createManualInvitation(kind: InvitationKind, dayNumber: number): MotherInvitation {
  const found = INVITATION_WINDOWS.find((w) => w.kind === kind) ?? INVITATION_WINDOWS[0];
  return {
    id: `manual-${kind}-${Date.now()}`,
    kind: found.kind,
    title: found.title,
    message: found.message,
    targetX: found.targetX,
    targetZ: found.targetZ,
    targetAction: found.targetAction,
    triggeredAtDay: dayNumber,
  };
}

export function loadLocalSave(storage?: Pick<Storage, 'getItem'>): SaveData {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return structuredClone(DEFAULT_SAVE_DATA);
    const raw = store.getItem(SAVE_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE_DATA);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...DEFAULT_SAVE_DATA,
      ...parsed,
      settings: {
        ...DEFAULT_SAVE_DATA.settings,
        ...(parsed.settings ?? {}),
        audio: {
          ...DEFAULT_SAVE_DATA.settings.audio,
          ...(parsed.settings?.audio ?? {}),
        },
      },
      doorsOpen: {
        ...DEFAULT_SAVE_DATA.doorsOpen,
        ...(parsed.doorsOpen ?? {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE_DATA);
  }
}

export function saveLocalData(data: SaveData, storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return false;
    store.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export interface WallCutawayState {
  front: number;
  back: number;
  left: number;
  right: number;
  interior: number;
}

/**
 * Computes Sims-style automatic wall cutaway heights (0.06 = low floorplan rim, 1.0 = full wall)
 * so no exterior or interior wall ever obstructs the camera's view of Aizah and the rooms.
 */
export function computeWallCutaway(
  camX: number,
  camZ: number,
  targetX: number,
  targetZ: number,
  interiorMode: boolean,
): WallCutawayState {
  if (!interiorMode) {
    return { front: 1, back: 1, left: 1, right: 1, interior: 1 };
  }

  const vx = camX - targetX;
  const vz = camZ - targetZ;
  const len = Math.max(0.001, Math.hypot(vx, vz));
  const nx = vx / len;
  const nz = vz / len;

  // Cut down any outer wall sitting between the camera and the room interior
  const cutFront = nz > 0.16 || camZ > -0.35;
  const cutBack = nz < -0.16 || camZ < -9.65;
  const cutLeft = nx < -0.16 || camX < -2.65;
  const cutRight = nx > 0.16 || camX > 2.65;

  return {
    front: cutFront ? 0.06 : 1.0,
    back: cutBack ? 0.06 : 1.0,
    left: cutLeft ? 0.06 : 1.0,
    right: cutRight ? 0.06 : 1.0,
    // Drop internal room partitions to a clean low architectural trim so every room stays unobstructed
    interior: 0.16,
  };
}
