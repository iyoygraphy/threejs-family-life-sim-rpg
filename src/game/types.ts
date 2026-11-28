export type GameScreenState = 'title' | 'playing' | 'paused';

export type WeatherType = 'cerah' | 'mendung' | 'hujan';

export type ZoneId =
  | 'halaman_depan'
  | 'teras'
  | 'ruang_tamu'
  | 'koridor'
  | 'dapur'
  | 'kamar_mandi'
  | 'kamar_aizah'
  | 'kamar_ortu';

export type AizahOutfitId = 'princess' | 'pyjama' | 'play';
export type AyahOutfitId = 'plaid' | 'casual' | 'work';
export type IbuOutfitId = 'home' | 'shopping';

export type DoorId =
  | 'pintu_depan'
  | 'pintu_kamar_mandi'
  | 'pintu_kamar_aizah'
  | 'pintu_kamar_ortu'
  | 'gerbang_halaman';

export type VehicleId = 'mobil_polisi' | 'mobil_ambulans';
export type CatId = 'kucing_oren' | 'kucing_putih';
export type ParentId = 'ayah' | 'ibu';

export type InteractableType =
  | 'tv'
  | 'dining_tv'
  | 'bed_aizah'
  | 'bed_ortu'
  | 'stove'
  | 'shower'
  | 'toilet'
  | 'wardrobe_aizah'
  | 'wardrobe_ortu'
  | 'door'
  | 'slide'
  | 'swing'
  | 'vehicle'
  | 'cat'
  | 'cat_house'
  | 'parent'
  | 'coffee_table_porch'
  | 'laundry';

export interface ActionOption {
  id: string;
  label: string;
  icon: string;
  primary?: boolean;
}

export interface SelectedTargetInfo {
  id: string;
  type: InteractableType;
  title: string;
  subtitle?: string;
  actions: ActionOption[];
}

export type InvitationKind = 'makan' | 'mandi' | 'tidur';

export interface MotherInvitation {
  id: string;
  kind: InvitationKind;
  title: string;
  message: string;
  targetX: number;
  targetZ: number;
  targetAction: string;
  triggeredAtDay: number;
}

export type PlayerActivity =
  | 'free'
  | 'walking'
  | 'watching_tv'
  | 'eating_tv'
  | 'sleeping_aizah'
  | 'sleeping_ortu'
  | 'cooking'
  | 'bathing'
  | 'toilet'
  | 'sliding'
  | 'swinging'
  | 'driving_police'
  | 'driving_ambulance';

export interface DialogueMessage {
  speaker: 'Aizah' | 'Ibu' | 'Ayah' | 'Kucing Oren' | 'Kucing Putih' | 'Sistem';
  text: string;
  expiresAt: number;
}

export interface AudioSettings {
  dialogVolume: number; // 0..1
  musicVolume: number;  // 0..1
  sfxVolume: number;    // 0..1
  muted: boolean;
  subtitlesEnabled: boolean;
}

export interface GameSettings {
  audio: AudioSettings;
  cameraSensitivity: number; // 0.5..2.0
  dayDurationMinutes: number; // tunable real-time minutes for 24h game day
  autoRoofCutaway: boolean;
}

export interface SaveData {
  settings: GameSettings;
  aizahOutfit: AizahOutfitId;
  ayahOutfit: AyahOutfitId;
  ibuOutfit: IbuOutfitId;
  gameMinutes: number; // 0..1440
  dayNumber: number;
  weather: WeatherType;
  tvOn: boolean;
  tvChannel: number;
  doorsOpen: Record<DoorId, boolean>;
}

export type NpcActivityId =
  | 'idle'
  | 'cooking'
  | 'eating'
  | 'sweeping'
  | 'washing'
  | 'drying'
  | 'shopping'
  | 'working'
  | 'bathing'
  | 'watching_tv'
  | 'praying'
  | 'coffee'
  | 'sleeping'
  | 'sheltering'
  | 'following_aizah'
  | 'reacting';

export interface NpcScheduleSlot {
  startMin: number;
  endMin: number;
  activity: NpcActivityId;
  label: string;
  targetX: number;
  targetZ: number;
  outfit?: AyahOutfitId | IbuOutfitId;
  offMap?: boolean;
}

export interface CatRoutineState {
  id: CatId;
  name: string;
  activity:
    | 'sleeping_indoor'
    | 'sleeping_tree'
    | 'sleeping_cat_house'
    | 'eating'
    | 'running'
    | 'playing_critter'
    | 'carried'
    | 'sheltering'
    | 'petted';
  targetX: number;
  targetZ: number;
  timer: number;
}

export interface HudSnapshot {
  gameMinutes: number;
  dayNumber: number;
  weather: WeatherType;
  zone: ZoneId;
  zoneLabel: string;
  playerActivity: PlayerActivity;
  carriedCat: CatId | null;
  leadingParent: ParentId | null;
  drivingVehicle: VehicleId | null;
  roofHidden: boolean;
  tvOn: boolean;
  ayahStatus: string;
  ibuStatus: string;
  aizahOutfit: AizahOutfitId;
  ayahOutfit: AyahOutfitId;
  ibuOutfit: IbuOutfitId;
  selectedTarget: SelectedTargetInfo | null;
  activeInvitation: MotherInvitation | null;
  dialogue: DialogueMessage | null;
  privacyMode: 'none' | 'shower' | 'toilet';
  wardrobeOpen: 'none' | 'aizah' | 'ortu';
  cookingMealReady: boolean;
  sceneMode: 'exterior' | 'interior';
  sceneTransition: { label: string; sublabel: string } | null;
}
