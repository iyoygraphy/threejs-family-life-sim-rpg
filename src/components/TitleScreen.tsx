import React, { useEffect } from 'react';
import { gameAudio } from '../game/audio';
import { AizahTitleLockup } from './GameIcons';

interface TitleScreenProps {
  onStart: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ onStart, onOpenSettings }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        gameAudio.playIntroChime();
        onStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStart]);

  const handleStart = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    gameAudio.playIntroChime();
    onStart();
  };

  const handleSettings = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    gameAudio.playSfx('tap');
    onOpenSettings();
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-7 pointer-events-none"
      style={{
        background:
          'linear-gradient(95deg, rgba(42, 24, 14, 0.62) 0%, rgba(42, 24, 14, 0.28) 38%, rgba(42, 24, 14, 0.0) 64%)',
      }}
    >
      {/* Main Left-Third Composition over calm framed backdrop so 3D House & Yard shine on the right */}
      <div className="flex-1 flex items-center">
        <div className="pointer-events-auto flex flex-col items-center sm:items-start max-w-sm pl-2 sm:pl-6">
          {/* Aizah Portrait Frame (Direct tight crop of Aizah's smiling close-up from character sheet per AC-09) */}
          <div className="flex items-center gap-4 mb-2">
            <div
              className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-4 border-[#FFE29A] shadow-[0_10px_28px_rgba(38,20,10,0.48)] bg-[#FFF5EA] shrink-0"
              aria-label="Wajah Aizah"
            >
              <div
                className="w-full h-full bg-no-repeat"
                style={{
                  backgroundImage:
                    "url('/assets/aistudio/Aizah_Character_Sheet_Princess_Outfit_2f49b816.png')",
                  backgroundSize: '675% auto',
                  backgroundPosition: '73.5% 4.5%',
                }}
              />
            </div>

            <AizahTitleLockup className="w-48 sm:w-56 h-auto drop-shadow-[0_6px_14px_rgba(38,20,10,0.55)]" />
          </div>

          <div className="flex flex-wrap items-center gap-3 mt-4">
            <button
              type="button"
              data-start="true"
              onClick={handleStart}
              className="min-h-[58px] px-8 rounded-2xl bg-[#E76F51] hover:bg-[#DC5D3E] active:translate-y-0.5 text-[#FFF9F0] font-extrabold text-lg tracking-wide border-2 border-[#FFE29A] shadow-[0_6px_0_#9B3D24,0_12px_24px_rgba(36,18,8,0.45)] transition cursor-pointer"
            >
              Mulai Bermain
            </button>

            <button
              type="button"
              onClick={handleSettings}
              className="min-h-[58px] px-5 rounded-2xl bg-[#FFF6EA] hover:bg-[#FCEAD5] active:translate-y-0.5 text-[#4A2E1E] font-bold text-base border-2 border-[#D4B08C] shadow-[0_5px_0_#B48A64] transition cursor-pointer"
            >
              Pengaturan
            </button>
          </div>
        </div>
      </div>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <div className="text-center sm:text-left pl-2 sm:pl-6 text-xs sm:text-sm font-semibold text-[#FFF4E6] drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]">
        Tap Lantai Jalan · Tap Objek atau Keluarga Interaksi · Geser Kanan Putar Kamera · Esc Pengaturan
      </div>
    </div>
  );
};
