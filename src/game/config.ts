import type {
  AizahOutfitId,
  AyahOutfitId,
  DoorId,
  GameSettings,
  IbuOutfitId,
  NpcScheduleSlot,
  SaveData,
  ZoneId,
} from './types';

/**
 * Exact 6m x 10m house footprint (outer dimensions) matching Rumah_Aizah_6x10_Design_Sheet.svg
 * Coordinate convention:
 *   X: -3.0 .. +3.0 (6.0m front facade width)
 *   Z: -10.0 .. 0.0 (10.0m front-to-back length; Z=0 is front facade, Z=-10 is back wall)
 *   Yard extends forward to Z=+8.4 and sides X=-5.6 .. +6.8 (playground on right side per v2 sheet)
 */
export const HOUSE_BOUNDS = {
  minX: -3.0,
  maxX: 3.0,
  minZ: -10.0,
  maxZ: 0.0,
  wallHeight: 2.8,
  wallThickness: 0.15,
  corridorHalfWidth: 0.45, // 0.90m corridor
} as const;

export const YARD_BOUNDS = {
  minX: -5.4,
  maxX: 6.6,
  minZ: -10.2,
  maxZ: 8.2,
} as const;

export const ZONE_LABELS: Record<ZoneId, string> = {
  halaman_depan: 'Halaman Depan',
  teras: 'Teras Rumah',
  ruang_tamu: 'Ruang Tamu',
  koridor: 'Koridor',
  dapur: 'Dapur',
  kamar_mandi: 'Kamar Mandi',
  kamar_aizah: 'Kamar Aizah',
  kamar_ortu: 'Kamar Ayah & Ibu',
};

export interface DoorDefinition {
  id: DoorId;
  label: string;
  x: number;
  z: number;
  width: number;
  orientation: 'horizontal' | 'vertical'; // horizontal wall runs along X, vertical wall runs along Z
  hingeSide: -1 | 1;
  swingDir: -1 | 1;
  isDouble?: boolean;
  defaultOpen: boolean;
}

export const DOOR_DEFINITIONS: DoorDefinition[] = [
  {
    id: 'pintu_depan',
    label: 'Pintu Depan',
    x: 0.0,
    z: 0.0,
    width: 1.24,
    orientation: 'horizontal',
    hingeSide: -1,
    swingDir: -1,
    isDouble: true,
    defaultOpen: true,
  },
  {
    id: 'pintu_kamar_mandi',
    label: 'Pintu Kamar Mandi',
    x: 0.45,
    z: -3.75,
    width: 0.85,
    orientation: 'vertical',
    hingeSide: -1,
    swingDir: 1,
    defaultOpen: true,
  },
  {
    id: 'pintu_kamar_aizah',
    label: 'Pintu Kamar Aizah',
    x: -0.45,
    z: -6.35,
    width: 0.85,
    orientation: 'vertical',
    hingeSide: 1,
    swingDir: -1,
    defaultOpen: true,
  },
  {
    id: 'pintu_kamar_ortu',
    label: 'Pintu Kamar Ayah & Ibu',
    x: 0.45,
    z: -6.35,
    width: 0.85,
    orientation: 'vertical',
    hingeSide: 1,
    swingDir: 1,
    defaultOpen: true,
  },
  {
    id: 'gerbang_halaman',
    label: 'Gerbang Halaman',
    x: 0.0,
    z: 8.2,
    width: 1.5,
    orientation: 'horizontal',
    hingeSide: -1,
    swingDir: -1,
    isDouble: true,
    defaultOpen: false,
  },
];

/**
 * Automatic family bedtime hour: 21:00 (9 PM) to 05:30 AM.
 */
export const BEDTIME_START_MIN = 21 * 60; // 1260 (21:00)
export const BEDTIME_END_MIN = 5 * 60 + 30; // 330 (05:30)
export const HOUSE_FLOOR_Y = 0.1;
export const BED_MATTRESS_TOP_Y = 0.54;

/**
 * Tunable simulation defaults (easy to adjust per PRD section 5).
 * Default day duration: 24 real minutes (1 game hour = 1 real minute) so cycles are observable
 * in prototype playtests while still tunable up to 60–75 minutes in Settings.
 */
export const DEFAULT_SETTINGS: GameSettings = {
  audio: {
    dialogVolume: 0.85,
    musicVolume: 0.45,
    sfxVolume: 0.75,
    muted: false,
    subtitlesEnabled: true,
  },
  cameraSensitivity: 1.0,
  dayDurationMinutes: 24,
  autoRoofCutaway: true,
};

export const DAY_DURATION_PRESETS = [
  { label: 'Cepat (12 mnt/hari)', minutes: 12 },
  { label: 'Sedang (24 mnt/hari)', minutes: 24 },
  { label: 'Santai (60 mnt/hari)', minutes: 60 },
];

export const DEFAULT_SAVE_DATA: SaveData = {
  settings: DEFAULT_SETTINGS,
  aizahOutfit: 'princess',
  ayahOutfit: 'plaid',
  ibuOutfit: 'home',
  gameMinutes: 9 * 60 + 15, // 09:15 bright friendly morning
  dayNumber: 1,
  weather: 'cerah',
  tvOn: true,
  tvChannel: 0,
  doorsOpen: {
    pintu_depan: true,
    pintu_kamar_mandi: true,
    pintu_kamar_aizah: true,
    pintu_kamar_ortu: true,
    gerbang_halaman: false,
  },
};

/**
 * Ayah's 5 internal game-clock prayer times (no device clock or location permission used).
 */
export const AYAH_PRAYER_TIMES: Array<{ name: string; startMin: number; endMin: number }> = [
  { name: 'Sholat Subuh', startMin: 4 * 60 + 45, endMin: 5 * 60 + 10 },
  { name: 'Sholat Dzuhur', startMin: 12 * 60 + 10, endMin: 12 * 60 + 35 },
  { name: 'Sholat Ashar', startMin: 15 * 60 + 25, endMin: 15 * 60 + 50 },
  { name: 'Sholat Maghrib', startMin: 18 * 60 + 5, endMin: 18 * 60 + 30 },
  { name: 'Sholat Isya', startMin: 19 * 60 + 25, endMin: 19 * 60 + 50 },
];

export const PRAYER_SPOT = { x: 0.68, z: -7.85 };

/**
 * Key named anchor points in world space (used by NPC schedules, invitations, and interactions)
 */
export const WORLD_SPOTS = {
  spawnAizah: { x: 0.0, z: 2.8 },
  livingRoomSofa: { x: -1.45, z: -1.65 },
  livingRoomWatchTv: { x: -1.25, z: -1.65 },
  livingRoomDining: { x: -1.25, z: -1.65 },
  livingRoomDiningAyah: { x: -1.25, z: -2.25 },
  livingRoomDiningIbu: { x: -1.25, z: -1.08 },
  livingRoomCenter: { x: 0.55, z: -1.55 },
  kitchenStove: { x: -1.55, z: -4.45 },
  kitchenEat: { x: -1.25, z: -1.65 },
  bathroomShower: { x: 2.05, z: -4.75 },
  bathroomToilet: { x: 1.25, z: -4.65 },
  aizahBed: { x: -1.25, z: -8.15 },
  aizahBedSleep: { x: -2.18, y: 0.715, z: -8.56 },
  aizahWardrobe: { x: -0.62, z: -8.65 },
  ortuBed: { x: 1.15, z: -7.35 },
  ortuBedSleepAizah: { x: 1.98, y: 0.715, z: -8.56 },
  ortuBedSleepAyah: { x: 1.56, y: 0.705, z: -8.06 },
  ortuBedSleepIbu: { x: 2.4, y: 0.71, z: -8.14 },
  ortuWardrobe: { x: 0.62, z: -8.65 },
  porchCoffee: { x: -1.85, z: 1.15 },
  laundryYard: { x: -4.05, z: 1.2 },
  playgroundSlide: { x: 3.15, z: 4.1 },
  playgroundSwing: { x: 4.95, z: 3.35 },
  shadeTree: { x: 4.95, z: -2.1 },
  catIndoorNap: { x: 2.25, z: -0.52 },
  catHouseOutdoor: { x: 1.85, z: 1.85 },
  catHouseIndoor: { x: 2.35, z: -0.52 },
  catFoodBowls: { x: 1.15, z: 1.88 },
  policeCarStart: { x: -2.45, z: 4.35 },
  ambulanceStart: { x: -3.85, z: 5.55 },
  gateInside: { x: 0.0, z: 7.2 },
  gateOutside: { x: 0.0, z: 9.6 },
} as const;

export const AYAH_SCHEDULE: NpcScheduleSlot[] = [
  { startMin: 0, endMin: 360, activity: 'sleeping', label: 'Tidur di kamar', targetX: 1.15, targetZ: -7.35, outfit: 'casual' },
  { startMin: 360, endMin: 450, activity: 'eating', label: 'Sarapan bersama sambil nonton TV', targetX: -1.25, targetZ: -2.25, outfit: 'plaid' },
  { startMin: 450, endMin: 510, activity: 'coffee', label: 'Minum kopi di teras', targetX: -1.75, targetZ: 1.35, outfit: 'plaid' },
  { startMin: 510, endMin: 840, activity: 'working', label: 'Sedang bekerja (baju kerja)', targetX: 0.0, targetZ: 9.8, outfit: 'work', offMap: true },
  { startMin: 840, endMin: 960, activity: 'coffee', label: 'Pulang & minum kopi di depan rumah', targetX: -1.75, targetZ: 1.35, outfit: 'plaid' },
  { startMin: 960, endMin: 1020, activity: 'bathing', label: 'Mandi sore', targetX: 1.6, targetZ: -4.45, outfit: 'casual' },
  { startMin: 1020, endMin: 1110, activity: 'watching_tv', label: 'Menonton TV di ruang tamu', targetX: -1.25, targetZ: -2.2, outfit: 'plaid' },
  { startMin: 1110, endMin: 1185, activity: 'eating', label: 'Makan malam bersama sambil nonton TV', targetX: -1.25, targetZ: -2.25, outfit: 'plaid' },
  { startMin: 1185, endMin: 1260, activity: 'watching_tv', label: 'Bersantai menonton TV', targetX: -1.25, targetZ: -2.2, outfit: 'plaid' },
  { startMin: 1260, endMin: 1440, activity: 'sleeping', label: 'Tidur malam (jam 21:00)', targetX: 1.15, targetZ: -7.35, outfit: 'casual' },
];

export const IBU_SCHEDULE: NpcScheduleSlot[] = [
  { startMin: 0, endMin: 345, activity: 'sleeping', label: 'Tidur di kamar', targetX: 1.35, targetZ: -7.35, outfit: 'home' },
  { startMin: 345, endMin: 420, activity: 'cooking', label: 'Memasak sarapan di dapur', targetX: -1.65, targetZ: -4.45, outfit: 'home' },
  { startMin: 420, endMin: 480, activity: 'eating', label: 'Sarapan bersama sambil nonton TV', targetX: -1.25, targetZ: -1.08, outfit: 'home' },
  { startMin: 480, endMin: 600, activity: 'sweeping', label: 'Menyapu rumah', targetX: 0.65, targetZ: -1.15, outfit: 'home' },
  { startMin: 600, endMin: 675, activity: 'washing', label: 'Mencuci pakaian', targetX: -3.85, targetZ: 1.3, outfit: 'home' },
  { startMin: 675, endMin: 740, activity: 'cooking', label: 'Menyiapkan makan siang', targetX: -1.65, targetZ: -4.45, outfit: 'home' },
  { startMin: 740, endMin: 785, activity: 'eating', label: 'Makan siang di ruang tamu', targetX: -1.25, targetZ: -1.08, outfit: 'home' },
  { startMin: 785, endMin: 860, activity: 'drying', label: 'Menjemur pakaian di halaman', targetX: -4.05, targetZ: 1.35, outfit: 'home' },
  { startMin: 860, endMin: 970, activity: 'shopping', label: 'Berbelanja (jilbab baby blue)', targetX: 0.45, targetZ: 6.4, outfit: 'shopping' },
  { startMin: 970, endMin: 1030, activity: 'bathing', label: 'Mandi sore', targetX: 1.65, targetZ: -4.45, outfit: 'home' },
  { startMin: 1030, endMin: 1120, activity: 'watching_tv', label: 'Menonton TV di ruang tamu', targetX: -1.25, targetZ: -1.1, outfit: 'home' },
  { startMin: 1120, endMin: 1165, activity: 'cooking', label: 'Menyiapkan makan malam', targetX: -1.65, targetZ: -4.45, outfit: 'home' },
  { startMin: 1165, endMin: 1215, activity: 'eating', label: 'Makan malam bersama sambil nonton TV', targetX: -1.25, targetZ: -1.08, outfit: 'home' },
  { startMin: 1215, endMin: 1260, activity: 'watching_tv', label: 'Menemani keluarga di ruang tamu', targetX: -1.25, targetZ: -1.1, outfit: 'home' },
  { startMin: 1260, endMin: 1440, activity: 'sleeping', label: 'Tidur malam (jam 21:00)', targetX: 1.35, targetZ: -7.35, outfit: 'home' },
];

export const INVITATION_WINDOWS: Array<{
  kind: 'makan' | 'mandi' | 'tidur';
  startMin: number;
  endMin: number;
  title: string;
  message: string;
  targetX: number;
  targetZ: number;
  targetAction: string;
}> = [
  {
    kind: 'makan',
    startMin: 7 * 60,
    endMin: 8 * 60,
    title: 'Waktunya Sarapan Bersama!',
    message: 'Aizah sayang, sarapan sudah Ibu sajikan di ruang tamu. Yuk makan bersama sambil nonton TV!',
    targetX: WORLD_SPOTS.livingRoomDining.x,
    targetZ: WORLD_SPOTS.livingRoomDining.z,
    targetAction: 'eat_and_watch_tv',
  },
  {
    kind: 'makan',
    startMin: 12 * 60,
    endMin: 13 * 60,
    title: 'Waktunya Makan Siang!',
    message: 'Aizah, makanan enak sudah siap di ruang tamu. Ayo makan siang bersama sambil nonton kartun!',
    targetX: WORLD_SPOTS.livingRoomDining.x,
    targetZ: WORLD_SPOTS.livingRoomDining.z,
    targetAction: 'eat_and_watch_tv',
  },
  {
    kind: 'mandi',
    startMin: 16 * 60 + 30,
    endMin: 17 * 60 + 30,
    title: 'Waktunya Mandi Sore!',
    message: 'Aizah, sudah sore nih. Yuk mandi biar segar dan wangi!',
    targetX: WORLD_SPOTS.bathroomShower.x,
    targetZ: WORLD_SPOTS.bathroomShower.z,
    targetAction: 'shower',
  },
  {
    kind: 'makan',
    startMin: 18 * 60 + 30,
    endMin: 19 * 60 + 30,
    title: 'Waktunya Makan Malam!',
    message: 'Makan malam sudah siap di ruang tamu, Aizah. Ayo kita makan bersama Ayah dan Ibu sambil nonton TV!',
    targetX: WORLD_SPOTS.livingRoomDining.x,
    targetZ: WORLD_SPOTS.livingRoomDining.z,
    targetAction: 'eat_and_watch_tv',
  },
  {
    kind: 'tidur',
    startMin: 20 * 60 + 15,
    endMin: 22 * 60,
    title: 'Waktunya Tidur Malam',
    message: 'Sudah malam, Aizah sayang. Yuk tidur supaya besok segar bermain lagi.',
    targetX: WORLD_SPOTS.aizahBed.x,
    targetZ: WORLD_SPOTS.aizahBed.z,
    targetAction: 'sleep_aizah',
  },
];

export const AIZAH_OUTFITS: Array<{ id: AizahOutfitId; name: string; desc: string; swatch: string }> = [
  { id: 'princess', name: 'Gaun Princess Pink', desc: 'Gaun merah muda bertingkat + mahkota', swatch: '#F29BB2' },
  { id: 'pyjama', name: 'Piyama Pink', desc: 'Baju tidur nyaman berkancing bunga', swatch: '#F6A6B2' },
  { id: 'play', name: 'Baju Main Cerah', desc: 'Setelan bermain kuning lembut', swatch: '#F7CE68' },
];

export const AYAH_OUTFITS: Array<{ id: AyahOutfitId; name: string; desc: string; swatch: string }> = [
  { id: 'plaid', name: 'Kemeja Kotak-Kotak', desc: 'Kemeja kotak biru-krem, celana hitam', swatch: '#3B4F7A' },
  { id: 'casual', name: 'Kaos Santai Hitam', desc: 'Kaos & celana pendek santai rumah', swatch: '#2C2E33' },
  { id: 'work', name: 'Outfit Kerja (Placeholder)', desc: 'Kemeja kantor biru muda + dasi', swatch: '#6D9DC5' },
];

export const IBU_OUTFITS: Array<{ id: IbuOutfitId; name: string; desc: string; swatch: string }> = [
  { id: 'home', name: 'Daster Rumah Krem', desc: 'Pakaian rumah santai berkancing', swatch: '#EAE0D5' },
  { id: 'shopping', name: 'Gamis & Jilbab Baby Blue', desc: 'Gamis bunga & jilbab biru muda belanja', swatch: '#9BBBD4' },
];

export const PERSONALIZATION_TEXT = 'Game ini dibuat khusus untuk Aizah Nadziratul Azmi';
