import React from 'react';
import { AIZAH_OUTFITS, AYAH_OUTFITS, IBU_OUTFITS } from '../game/config';
import { formatGameClock, getDayPhaseLabel, getWeatherLabel } from '../game/simulation';
import type { AizahOutfitId, AyahOutfitId, HudSnapshot, IbuOutfitId } from '../game/types';
import { ActionSvgIcon, WeatherIcon } from './GameIcons';

interface GameHUDProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onToggleRoof: () => void;
  onToggleScenePage: () => void;
  onResetCamera: () => void;
  onExecuteAction: (actionId: string) => void;
  onCloseSelection: () => void;
  onRespondInvitation: (choice: 'accept' | 'snooze' | 'decline') => void;
  onSelectAizahOutfit: (id: AizahOutfitId) => void;
  onSelectAyahOutfit: (id: AyahOutfitId) => void;
  onSelectIbuOutfit: (id: IbuOutfitId) => void;
  onCloseWardrobe: () => void;
  onQuickRelease: (kind: 'cat' | 'parent' | 'vehicle' | 'activity') => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  muted,
  onToggleMute,
  onOpenSettings,
  onToggleRoof,
  onToggleScenePage,
  onResetCamera,
  onExecuteAction,
  onCloseSelection,
  onRespondInvitation,
  onSelectAizahOutfit,
  onSelectAyahOutfit,
  onSelectIbuOutfit,
  onCloseWardrobe,
  onQuickRelease,
}) => {
  const phase = getDayPhaseLabel(hud.gameMinutes);
  const isNight = phase === 'Malam';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* TOP ROW: Compact Left Status Cluster + Compact Right Utility Buttons (>= 85% viewport stays clear) */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left World-Matched Time / Weather / Zone Plaque */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="flex items-center gap-3 rounded-2xl bg-[rgba(255,247,236,0.94)] border-2 border-[#D4A676] px-3.5 py-2 shadow-[0_4px_14px_rgba(45,26,14,0.28)] text-[#3E271A]">
            <WeatherIcon weather={hud.weather} isNight={isNight} className="w-7 h-7 shrink-0" />
            <div className="leading-tight">
              <div className="flex items-baseline gap-2">
                <span
                  data-testid="hud-clock"
                  className="text-xl font-black tabular-nums text-[#46291A]"
                >
                  {formatGameClock(hud.gameMinutes)}
                </span>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#8C5B38]">
                  Hari {hud.dayNumber} · {phase}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#634431]">
                <span data-testid="hud-zone">{hud.zoneLabel}</span>
                <span>•</span>
                <span data-testid="hud-weather">{getWeatherLabel(hud.weather)}</span>
              </div>
            </div>
          </div>

          {/* Active State Quick-Release Strip (Only shown when carrying cat / leading parent / driving / sitting) */}
          {(hud.carriedCat || hud.leadingParent || hud.drivingVehicle || hud.playerActivity === 'watching_tv' || hud.playerActivity === 'eating_tv' || hud.playerActivity === 'swinging' || hud.playerActivity === 'sleeping_aizah' || hud.playerActivity === 'sleeping_ortu') && (
            <div className="flex flex-wrap gap-2">
              {hud.carriedCat && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onQuickRelease('cat');
                  }}
                  className="min-h-[46px] px-4 rounded-xl bg-[#F4A261] hover:bg-[#E78F49] text-[#3B2112] font-extrabold text-sm border-2 border-[#FFF3DF] shadow-md cursor-pointer"
                >
                  Turunkan {hud.carriedCat === 'kucing_oren' ? 'Kucing Oren' : 'Kucing Putih'}
                </button>
              )}
              {hud.leadingParent && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onQuickRelease('parent');
                  }}
                  className="min-h-[46px] px-4 rounded-xl bg-[#F2849E] hover:bg-[#E46F8B] text-white font-extrabold text-sm border-2 border-[#FFF3DF] shadow-md cursor-pointer"
                >
                  Lepaskan Gandengan {hud.leadingParent === 'ayah' ? 'Ayah' : 'Ibu'}
                </button>
              )}
              {hud.drivingVehicle && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onQuickRelease('vehicle');
                  }}
                  className="min-h-[46px] px-4 rounded-xl bg-[#4E7A72] hover:bg-[#3E645D] text-white font-extrabold text-sm border-2 border-[#FFF3DF] shadow-md cursor-pointer"
                >
                  Turun dari {hud.drivingVehicle === 'mobil_polisi' ? 'Mobil Polisi' : 'Ambulans'}
                </button>
              )}
              {(hud.playerActivity === 'watching_tv' || hud.playerActivity === 'eating_tv' || hud.playerActivity === 'swinging' || hud.playerActivity === 'sleeping_aizah' || hud.playerActivity === 'sleeping_ortu') && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onQuickRelease('activity');
                  }}
                  className="min-h-[46px] px-4 rounded-xl bg-[#E76F51] hover:bg-[#D65B3D] text-white font-extrabold text-sm border-2 border-[#FFF3DF] shadow-md cursor-pointer"
                >
                  {hud.playerActivity === 'eating_tv'
                    ? 'Selesai Makan & Berdiri'
                    : hud.playerActivity === 'watching_tv'
                      ? 'Berdiri dari Sofa'
                      : hud.playerActivity === 'swinging'
                        ? 'Turun dari Ayunan'
                        : 'Bangun dari Kasur'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Top-Center Gentle Non-Blocking Mother Invitation Banner */}
        {hud.activeInvitation && (
          <div
            role="status"
            aria-label="Ajakan Ibu"
            className="pointer-events-auto max-w-md rounded-2xl bg-[#FFF6EB] border-3 border-[#F2849E] px-4 py-3 shadow-[0_10px_28px_rgba(38,18,10,0.35)] text-[#3E271A]"
          >
            <div className="flex items-start gap-3">
              <div
                className="w-12 h-12 rounded-full border-2 border-[#95B6D4] bg-[#EDF3F8] bg-no-repeat shrink-0"
                style={{
                  backgroundImage:
                    "url('/assets/aistudio/Ibu_Character_Sheet_Baby_Blue_Outfit_ef339b8e.png')",
                  backgroundSize: '675% auto',
                  backgroundPosition: '73% 3.5%',
                }}
              />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-black text-[#A13654]">{hud.activeInvitation.title}</div>
                <p className="text-xs sm:text-sm font-semibold text-[#4B3123] mt-0.5">
                  {hud.activeInvitation.message}
                </p>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  <button
                    type="button"
                    onClick={() => onRespondInvitation('accept')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#E76F51] hover:bg-[#D55C3E] text-white font-extrabold text-xs cursor-pointer"
                  >
                    Ayo, Bu!
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondInvitation('snooze')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#F5E2CB] hover:bg-[#ECD2B5] text-[#553624] font-bold text-xs border border-[#D4B08C] cursor-pointer"
                  >
                    Nanti dulu
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondInvitation('decline')}
                    className="min-h-[40px] px-3 rounded-xl bg-transparent hover:bg-[#F5E2CB] text-[#7D5C48] font-bold text-xs cursor-pointer"
                  >
                    Tidak sekarang
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Top-Right Compact Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            data-testid="scene-page-toggle"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleScenePage();
            }}
            aria-label={hud.sceneMode === 'interior' ? 'Keluar Halaman' : 'Masuk Rumah'}
            title={hud.sceneMode === 'interior' ? 'Pindah ke Halaman Depan' : 'Masuk ke Dalam Rumah'}
            className={`min-h-[48px] px-3.5 rounded-2xl border-2 font-extrabold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer ${
              hud.sceneMode === 'interior'
                ? 'bg-[#E76F51] hover:bg-[#D55C3E] text-white border-[#FFE29A]'
                : 'bg-[#5E8D85] hover:bg-[#4C7870] text-white border-[#FFF2DC]'
            }`}
          >
            {hud.sceneMode === 'interior' ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none">
                <path d="M14 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M7 12h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none">
                <path d="M3.5 11L12 4l8.5 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M6 10.5V19h12v-8.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10.5 19v-5h3v5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
            <span>{hud.sceneMode === 'interior' ? 'Keluar Halaman' : 'Masuk Rumah'}</span>
          </button>

          {hud.sceneMode === 'exterior' && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleRoof();
              }}
              aria-label={hud.roofHidden ? 'Tampilkan Atap Rumah' : 'Lihat Dalam Rumah'}
              title={hud.roofHidden ? 'Tampilkan Atap' : 'Lihat Dalam Rumah'}
              className={`min-h-[48px] px-3.5 rounded-2xl border-2 font-extrabold text-xs shadow-md transition cursor-pointer ${
                hud.roofHidden
                  ? 'bg-[#769F98] text-white border-[#FFF2DC]'
                  : 'bg-[rgba(255,247,236,0.94)] text-[#4A2E1E] border-[#D4A676]'
              }`}
            >
              {hud.roofHidden ? 'Atap: Buka' : 'Atap: Tutup'}
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onResetCamera();
            }}
            aria-label="Reset Posisi Kamera"
            title="Reset Kamera"
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-2xl bg-[rgba(255,247,236,0.94)] border-2 border-[#D4A676] text-[#4A2E1E] shadow-md cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
              <path d="M4 12a8 8 0 1 1 2.3 5.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M4 17v-5h5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
            title={muted ? 'Nyalakan Suara [M]' : 'Bisukan [M]'}
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-2xl bg-[rgba(255,247,236,0.94)] border-2 border-[#D4A676] text-[#4A2E1E] shadow-md cursor-pointer"
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
                <path d="M5 9h4l5-4v14l-5-4H5V9Z" fill="#D96B43" stroke="#3B281E" strokeWidth="1.8" />
                <path d="M17 9l4 6M21 9l-4 6" stroke="#B83B28" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
                <path d="M5 9h4l5-4v14l-5-4H5V9Z" fill="#769F98" stroke="#3B281E" strokeWidth="1.8" />
                <path d="M17 9.5a4 4 0 0 1 0 5M19.5 7a7.5 7.5 0 0 1 0 10" stroke="#3B281E" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            aria-label="Buka Pengaturan"
            title="Pengaturan [Esc]"
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-2xl bg-[#E76F51] hover:bg-[#D55C3E] border-2 border-[#FFE29A] text-white shadow-md cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
              <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2.2" />
              <path
                d="M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* BOTTOM AREA: Dialogue Subtitle + Contextual Action Dock (ONLY shown when object/NPC tapped!) */}
      <div className="flex flex-col items-center gap-2.5 pb-1">
        {hud.dialogue && (
          <div
            data-testid="dialogue-bar"
            className="max-w-xl rounded-2xl bg-[rgba(54,32,20,0.92)] border-2 border-[#E6BE8A] px-4 py-2 text-center shadow-lg"
          >
            <span className="inline-block mr-2 rounded-lg bg-[#E76F51] px-2 py-0.5 text-xs font-black text-white">
              {hud.dialogue.speaker}
            </span>
            <span className="text-sm sm:text-base font-bold text-[#FFF6EB]">{hud.dialogue.text}</span>
          </div>
        )}

        {hud.selectedTarget && (
          <div
            data-testid="action-dock"
            className="pointer-events-auto w-full max-w-2xl rounded-3xl bg-[rgba(255,247,236,0.97)] border-3 border-[#D89B5E] p-3.5 shadow-[0_14px_34px_rgba(32,16,8,0.42)]"
          >
            <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
              <div>
                <h3 className="text-base sm:text-lg font-black text-[#452819]">
                  {hud.selectedTarget.title}
                </h3>
                {hud.selectedTarget.subtitle && (
                  <p className="text-xs font-bold text-[#7C5943]">{hud.selectedTarget.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onCloseSelection}
                aria-label="Tutup Pilihan Aksi"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F0DFCB] hover:bg-[#E4CCB0] text-[#4E301F] font-black text-base cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {hud.selectedTarget.actions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onExecuteAction(act.id);
                  }}
                  className={`flex items-center gap-2.5 min-h-[56px] px-4 sm:px-5 rounded-2xl font-extrabold text-sm sm:text-base transition cursor-pointer ${
                    act.primary
                      ? 'bg-[#E76F51] hover:bg-[#D55C3E] text-white border-2 border-[#FFD99C] shadow-[0_4px_0_#9B3D24]'
                      : 'bg-[#F6E6D4] hover:bg-[#ECD5BC] text-[#452819] border-2 border-[#D4B08C]'
                  }`}
                >
                  <ActionSvgIcon icon={act.icon} className="w-6 h-6 shrink-0" />
                  <span>{act.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* RESPECTFUL BATHROOM PRIVACY OVERLAY (Zero explicit visuals per PRD) */}
      {hud.privacyMode !== 'none' && (
        <div
          data-testid="privacy-overlay"
          className="fixed inset-0 z-30 pointer-events-auto flex items-center justify-center bg-[rgba(195,222,238,0.96)]"
        >
          <div className="rounded-3xl bg-[#FFF9F2] border-4 border-[#89B9D4] px-8 py-7 text-center shadow-2xl max-w-sm">
            <div className="mx-auto w-16 h-16 rounded-full bg-[#DCEFF9] flex items-center justify-center mb-3">
              <ActionSvgIcon icon="bath" className="w-10 h-10" />
            </div>
            <h3 className="text-xl font-black text-[#38586E]">
              {hud.privacyMode === 'shower' ? 'Aizah Sedang Mandi...' : 'Di Kamar Mandi...'}
            </h3>
            <p className="text-sm font-bold text-[#5E7C90] mt-1.5">
              {hud.privacyMode === 'shower'
                ? 'Byur... byur... wangi sabun dan segar!'
                : 'Sebentar ya, selesai jangan lupa cuci tangan!'}
            </p>
          </div>
        </div>
      )}

      {/* WARDROBE MODAL (Aizah's Closet OR Parents' Closet) */}
      {hud.wardrobeOpen !== 'none' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Lemari Pakaian"
          className="fixed inset-0 z-30 pointer-events-auto flex items-center justify-center p-4 bg-[rgba(30,19,13,0.72)]"
        >
          <div className="w-full max-w-xl rounded-3xl bg-[#FFF7EC] border-4 border-[#D89B5E] p-5 shadow-2xl text-[#3E271A]">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#ECD5BC]">
              <h3 className="text-xl font-black text-[#4A2B1A]">
                {hud.wardrobeOpen === 'aizah' ? 'Lemari Baju Aizah' : 'Lemari Baju Ayah & Ibu'}
              </h3>
              <button
                type="button"
                onClick={onCloseWardrobe}
                aria-label="Tutup Lemari"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#E76F51] text-white font-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            {hud.wardrobeOpen === 'aizah' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
                {AIZAH_OUTFITS.map((o) => {
                  const active = hud.aizahOutfit === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onSelectAizahOutfit(o.id)}
                      className={`p-3.5 rounded-2xl text-left border-3 transition cursor-pointer ${
                        active
                          ? 'bg-[#FCE3EA] border-[#E46C8C] shadow-md'
                          : 'bg-[#F8EBDC] border-[#DFC2A2] hover:bg-[#F3DFCA]'
                      }`}
                    >
                      <div
                        className="w-10 h-10 rounded-xl border-2 border-[#5A3928] mb-2"
                        style={{ backgroundColor: o.swatch }}
                      />
                      <div className="font-extrabold text-sm">{o.name}</div>
                      <div className="text-xs font-semibold text-[#6F4E37] mt-0.5">{o.desc}</div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4 mt-4">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-[#7A5138] mb-2">
                    Outfit Ayah
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {AYAH_OUTFITS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => onSelectAyahOutfit(o.id)}
                        className={`p-3 rounded-2xl text-left border-2 cursor-pointer ${
                          hud.ayahOutfit === o.id
                            ? 'bg-[#DFECF7] border-[#4A76A8]'
                            : 'bg-[#F8EBDC] border-[#DFC2A2]'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className="w-5 h-5 rounded-md border border-[#3E271A]"
                            style={{ backgroundColor: o.swatch }}
                          />
                          <span className="font-extrabold text-xs">{o.name}</span>
                        </div>
                        <div className="text-[11px] font-semibold text-[#6F4E37]">{o.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-[#7A5138] mb-2">
                    Outfit Ibu
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {IBU_OUTFITS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => onSelectIbuOutfit(o.id)}
                        className={`p-3 rounded-2xl text-left border-2 cursor-pointer ${
                          hud.ibuOutfit === o.id
                            ? 'bg-[#DFECF7] border-[#6694BA]'
                            : 'bg-[#F8EBDC] border-[#DFC2A2]'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className="w-5 h-5 rounded-md border border-[#3E271A]"
                            style={{ backgroundColor: o.swatch }}
                          />
                          <span className="font-extrabold text-xs">{o.name}</span>
                        </div>
                        <div className="text-[11px] font-semibold text-[#6F4E37]">{o.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onCloseWardrobe}
                className="min-h-[48px] px-6 rounded-2xl bg-[#769F98] hover:bg-[#5E867F] text-white font-extrabold cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
      {/* SMOOTH INTERIOR / EXTERIOR PAGE TRANSITION CURTAIN */}
      {hud.sceneTransition && (
        <div
          data-testid="scene-transition-overlay"
          className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-[#2A1C15]/95 transition-opacity duration-200"
        >
          <div className="rounded-3xl bg-[#FFF6EB] border-4 border-[#D89B5E] px-8 py-6 text-center shadow-2xl max-w-sm">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#F4E1CA] border-2 border-[#D89B5E] flex items-center justify-center mb-3 text-[#4A2B1A]">
              <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none">
                <path d="M3.5 11L12 4l8.5 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M6 10.5V19h12v-8.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10.5 19v-5h3v5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="text-lg font-black text-[#452819]">{hud.sceneTransition.label}</div>
            <div className="text-xs font-bold text-[#7C5943] mt-1">{hud.sceneTransition.sublabel}</div>
          </div>
        </div>
      )}
    </div>
  );
};
