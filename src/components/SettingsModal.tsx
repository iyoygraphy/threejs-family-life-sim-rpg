import React from 'react';
import { DAY_DURATION_PRESETS, PERSONALIZATION_TEXT } from '../game/config';
import type { GameSettings, InvitationKind, WeatherType } from '../game/types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface SettingsModalProps {
  isOpen: boolean;
  fromTitle: boolean;
  settings: GameSettings;
  weather: WeatherType;
  onUpdateSettings: (next: GameSettings) => void;
  onSetWeather: (w: WeatherType) => void;
  onJumpTime: (minutes: number) => void;
  onTestInvitation: (kind: InvitationKind) => void;
  onClose: () => void;
  onReturnToTitle: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  fromTitle,
  settings,
  weather,
  onUpdateSettings,
  onSetWeather,
  onJumpTime,
  onTestInvitation,
  onClose,
  onReturnToTitle,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  if (!isOpen) return null;

  const setAudioField = <K extends keyof GameSettings['audio']>(key: K, val: GameSettings['audio'][K]) => {
    onUpdateSettings({
      ...settings,
      audio: { ...settings.audio, [key]: val },
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[rgba(30,19,13,0.76)]"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Rumah Aizah"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#FFF7EC] border-4 border-[#D89B5E] shadow-[0_20px_48px_rgba(20,10,5,0.55)] p-5 sm:p-6 text-[#3E271A]">
        {/* Header + Required Personalization Banner */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-[#ECD5BC]">
          <div>
            <h2 className="text-2xl font-black text-[#4A2B1A] tracking-tight">Pengaturan</h2>
            <p
              data-testid="personalization-text"
              className="mt-1 inline-block rounded-xl bg-[#FCE3E9] border border-[#F2A7BA] px-3 py-1.5 text-sm font-bold text-[#8E2B48]"
            >
              {PERSONALIZATION_TEXT}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[48px] min-h-[48px] rounded-2xl bg-[#E76F51] hover:bg-[#D55C3E] text-white font-black text-lg shadow-[0_3px_0_#9B3D24] cursor-pointer"
            aria-label="Tutup Pengaturan"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
          {/* Audio Channels (Separate Dialog, Music, SFX per PRD AC-10) */}
          <section className="rounded-2xl bg-[#F9EBDC] border border-[#E6C9AB] p-4 space-y-3.5">
            <h3 className="font-extrabold text-base text-[#5A3520]">Audio &amp; Suara</h3>

            <label className="block text-sm font-bold">
              <div className="flex justify-between mb-1">
                <span>Volume Dialog</span>
                <span className="tabular-nums">{Math.round(settings.audio.dialogVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.audio.dialogVolume * 100)}
                onChange={(e) => setAudioField('dialogVolume', Number(e.target.value) / 100)}
                className="w-full accent-[#E76F51] h-2.5 cursor-pointer"
              />
            </label>

            <label className="block text-sm font-bold">
              <div className="flex justify-between mb-1">
                <span>Volume Musik</span>
                <span className="tabular-nums">{Math.round(settings.audio.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.audio.musicVolume * 100)}
                onChange={(e) => setAudioField('musicVolume', Number(e.target.value) / 100)}
                className="w-full accent-[#769F98] h-2.5 cursor-pointer"
              />
            </label>

            <label className="block text-sm font-bold">
              <div className="flex justify-between mb-1">
                <span>Volume Efek Suara</span>
                <span className="tabular-nums">{Math.round(settings.audio.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.audio.sfxVolume * 100)}
                onChange={(e) => setAudioField('sfxVolume', Number(e.target.value) / 100)}
                className="w-full accent-[#D89B5E] h-2.5 cursor-pointer"
              />
            </label>

            <div className="flex items-center justify-between pt-1">
              <span className="text-sm font-bold">Tampilkan Subtitle Dialog</span>
              <button
                type="button"
                onClick={() => setAudioField('subtitlesEnabled', !settings.audio.subtitlesEnabled)}
                className={`min-h-[40px] px-4 rounded-xl font-bold text-sm border cursor-pointer ${
                  settings.audio.subtitlesEnabled
                    ? 'bg-[#769F98] text-white border-[#577D76]'
                    : 'bg-[#FFF7EC] text-[#6B5141] border-[#D4B89B]'
                }`}
              >
                {settings.audio.subtitlesEnabled ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>
          </section>

          {/* Controls, Time & Weather Tuning (Easy to adjust per PRD) */}
          <section className="rounded-2xl bg-[#F9EBDC] border border-[#E6C9AB] p-4 space-y-3.5">
            <h3 className="font-extrabold text-base text-[#5A3520]">Kamera, Waktu &amp; Cuaca</h3>

            <label className="block text-sm font-bold">
              <div className="flex justify-between mb-1">
                <span>Sensitivitas Kamera</span>
                <span className="tabular-nums">{settings.cameraSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={5}
                max={20}
                value={Math.round(settings.cameraSensitivity * 10)}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, cameraSensitivity: Number(e.target.value) / 10 })
                }
                className="w-full accent-[#E76F51] h-2.5 cursor-pointer"
              />
            </label>

            <div>
              <div className="text-sm font-bold mb-1.5">Durasi 1 Hari Game</div>
              <div className="grid grid-cols-3 gap-1.5">
                {DAY_DURATION_PRESETS.map((p) => (
                  <button
                    key={p.minutes}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, dayDurationMinutes: p.minutes })}
                    className={`min-h-[40px] px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      settings.dayDurationMinutes === p.minutes
                        ? 'bg-[#E76F51] text-white border-[#A84429]'
                        : 'bg-[#FFF7EC] text-[#4E3323] border-[#D7BC9E]'
                    }`}
                  >
                    {p.label.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-sm font-bold mb-1.5">Cuaca Sekarang</div>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'cerah', label: 'Cerah' },
                  { id: 'mendung', label: 'Mendung' },
                  { id: 'hujan', label: 'Hujan' },
                ] as Array<{ id: WeatherType; label: string }>).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSetWeather(w.id)}
                    className={`min-h-[42px] rounded-xl text-xs font-extrabold border cursor-pointer ${
                      weather === w.id
                        ? 'bg-[#769F98] text-white border-[#52756F]'
                        : 'bg-[#FFF7EC] text-[#4E3323] border-[#D7BC9E]'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-sm font-bold mb-1.5">Ubah Waktu Cepat</div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Pagi', min: 7 * 60 + 30 },
                  { label: 'Siang', min: 12 * 60 + 15 },
                  { label: 'Sore', min: 16 * 60 + 40 },
                  { label: 'Malam 21:00', min: 21 * 60 },
                ].map((slot) => (
                  <button
                    key={slot.label}
                    type="button"
                    onClick={() => onJumpTime(slot.min)}
                    className="min-h-[40px] rounded-xl text-xs font-bold bg-[#FFF7EC] hover:bg-[#F3DFCA] border border-[#D7BC9E] cursor-pointer"
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Playtest / Quick Mother Invitations + Offline PWA Install */}
        {!fromTitle && (
          <div className="mt-4 rounded-2xl bg-[#F4E7D8] border border-[#E2C6A6] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#7A5138]">
              Coba Ajakan Ibu:
            </span>
            <div className="flex flex-wrap gap-2">
              {([
                { kind: 'makan', label: 'Ajak Makan' },
                { kind: 'mandi', label: 'Ajak Mandi' },
                { kind: 'tidur', label: 'Ajak Tidur' },
              ] as Array<{ kind: InvitationKind; label: string }>).map((btn) => (
                <button
                  key={btn.kind}
                  type="button"
                  onClick={() => {
                    onTestInvitation(btn.kind);
                    onClose();
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#FFF8EE] hover:bg-[#FCE7D2] border border-[#D7B591] text-xs font-bold cursor-pointer"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Footer Action Row */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="min-h-[48px] px-4 rounded-2xl bg-[#4E7A72] hover:bg-[#3F655E] text-white font-bold text-sm cursor-pointer"
              >
                Pasang Aplikasi Offline
              </button>
            )}
            {!isInstalled && isIOS && (
              <span className="text-xs font-semibold text-[#6F4E37]">
                Offline iOS: Bagikan → Tambah ke Layar Utama
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 ml-auto">
            {!fromTitle && (
              <button
                type="button"
                onClick={onReturnToTitle}
                className="min-h-[50px] px-5 rounded-2xl bg-[#EFE0CE] hover:bg-[#E5D1BA] text-[#4E3120] font-bold text-sm border border-[#CEAF8F] cursor-pointer"
              >
                Layar Awal
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[50px] px-7 rounded-2xl bg-[#E76F51] hover:bg-[#D65C3E] text-white font-extrabold text-base shadow-[0_4px_0_#9B3D24] cursor-pointer"
            >
              {fromTitle ? 'Simpan & Tutup' : 'Lanjutkan Bermain'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
