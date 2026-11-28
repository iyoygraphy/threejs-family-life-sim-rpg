import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { gameAudio } from './game/audio';
import { DEFAULT_SETTINGS } from './game/config';
import type { GameScreenState, GameSettings, HudSnapshot, InvitationKind, WeatherType } from './game/types';
import { INITIAL_HUD_SNAPSHOT, WorldEngine } from './game/WorldEngine';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WorldEngine | null>(null);

  const [screenState, setScreenState] = useState<GameScreenState>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'playing';
    }
    return 'title';
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsFromTitle, setSettingsFromTitle] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD_SNAPSHOT);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [isNarrowPortrait, setIsNarrowPortrait] = useState(false);

  // Sync game state to document.body.dataset.state immediately
  useEffect(() => {
    document.body.dataset.state = screenState;
  }, [screenState]);

  // Try locking screen orientation to landscape when supported by Android WebView / PWA
  useEffect(() => {
    const orientation = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
    orientation?.lock?.('landscape').catch(() => {
      // Orientation lock is ignored in desktop browsers; handled by AndroidManifest in APK
    });

    const checkOrientation = () => {
      setIsNarrowPortrait(window.innerWidth < 640 && window.innerHeight > window.innerWidth * 1.15);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  // Mount Three.js WorldEngine strictly ONCE inside isolated canvas container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new WorldEngine(mount, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    setSettings(engine.getSettings());

    // Honor ?autostart=1 immediately
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.setScreenState('playing');
      document.body.dataset.state = 'playing';
    } else {
      engine.setScreenState('title');
      document.body.dataset.state = 'title';
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
      gameAudio.dispose();
    };
  }, []);

  const handleStartGame = useCallback(() => {
    document.body.dataset.state = 'playing';
    setSettingsOpen(false);
    setScreenState('playing');
    engineRef.current?.setScreenState('playing');
  }, []);

  const handleOpenSettings = useCallback((fromTitle: boolean) => {
    setSettingsFromTitle(fromTitle);
    setSettingsOpen(true);
    if (!fromTitle) {
      document.body.dataset.state = 'paused';
      setScreenState('paused');
      engineRef.current?.setScreenState('paused');
    }
  }, []);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    if (!settingsFromTitle) {
      document.body.dataset.state = 'playing';
      setScreenState('playing');
      engineRef.current?.setScreenState('playing');
    }
  }, [settingsFromTitle]);

  const handleReturnToTitle = useCallback(() => {
    setSettingsOpen(false);
    document.body.dataset.state = 'title';
    setScreenState('title');
    engineRef.current?.setScreenState('title');
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const next: GameSettings = {
        ...prev,
        audio: { ...prev.audio, muted: !prev.audio.muted },
      };
      engineRef.current?.updateSettings(next);
      return next;
    });
  }, []);

  // Global keyboard shortcuts (Escape / P for Pause/Settings, M for Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (settingsOpen) {
          handleCloseSettings();
        } else if (hud.wardrobeOpen !== 'none') {
          engineRef.current?.closeWardrobe();
        } else if (screenState === 'playing') {
          handleOpenSettings(false);
        }
      } else if (e.code === 'KeyM' && screenState === 'playing') {
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, screenState, hud.wardrobeOpen, handleCloseSettings, handleOpenSettings, handleToggleMute]);

  const handleSetWeather = useCallback((w: WeatherType) => {
    engineRef.current?.setWeather(w);
  }, []);

  const handleJumpTime = useCallback((minutes: number) => {
    engineRef.current?.setGameTimeMinutes(minutes);
  }, []);

  const handleTestInvitation = useCallback((kind: InvitationKind) => {
    engineRef.current?.triggerTestInvitation(kind);
  }, []);

  const handleQuickRelease = useCallback((kind: 'cat' | 'parent' | 'vehicle' | 'activity') => {
    if (kind === 'cat') engineRef.current?.releaseCarriedCat();
    else if (kind === 'parent') engineRef.current?.releaseLeadingParent();
    else if (kind === 'vehicle') engineRef.current?.exitVehicleIfDriving();
    else engineRef.current?.stopCurrentActivity();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#231915] safe-viewport">
      {/* Isolated WebGL 3D Scene Mount (never re-rendered by React HUD updates) */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {/* Title / Intro Screen */}
      {screenState === 'title' && !settingsOpen && (
        <TitleScreen
          onStart={handleStartGame}
          onOpenSettings={() => handleOpenSettings(true)}
        />
      )}

      {/* Active Playing HUD */}
      {screenState === 'playing' && (
        <GameHUD
          hud={hud}
          muted={settings.audio.muted}
          onToggleMute={handleToggleMute}
          onOpenSettings={() => handleOpenSettings(false)}
          onToggleRoof={() => engineRef.current?.toggleRoofCutaway()}
          onToggleScenePage={() => engineRef.current?.toggleScenePage()}
          onResetCamera={() => engineRef.current?.resetCamera()}
          onExecuteAction={(actionId) => engineRef.current?.executeAction(actionId)}
          onCloseSelection={() => engineRef.current?.closeSelection()}
          onRespondInvitation={(choice) => engineRef.current?.respondInvitation(choice)}
          onSelectAizahOutfit={(id) => engineRef.current?.setAizahOutfit(id)}
          onSelectAyahOutfit={(id) => engineRef.current?.setAyahOutfit(id)}
          onSelectIbuOutfit={(id) => engineRef.current?.setIbuOutfit(id)}
          onCloseWardrobe={() => engineRef.current?.closeWardrobe()}
          onQuickRelease={handleQuickRelease}
        />
      )}

      {/* Settings / Pause Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        fromTitle={settingsFromTitle}
        settings={settings}
        weather={hud.weather}
        onUpdateSettings={handleUpdateSettings}
        onSetWeather={handleSetWeather}
        onJumpTime={handleJumpTime}
        onTestInvitation={handleTestInvitation}
        onClose={handleCloseSettings}
        onReturnToTitle={handleReturnToTitle}
      />

      {/* Friendly Portrait Orientation Prompt for Vertical Mobile Screens */}
      {isNarrowPortrait && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#2A1A12] text-center text-[#FFF6EA]">
          <div className="max-w-xs rounded-3xl bg-[#3D261A] border-2 border-[#D89B5E] p-6 shadow-2xl">
            <div className="text-3xl mb-3">📱↻</div>
            <h2 className="text-lg font-black text-[#FFE29A]">Putar Layar ke Landscape</h2>
            <p className="text-sm font-semibold text-[#F2DFCA] mt-2">
              Rumah Aizah dirancang untuk dimainkan dalam posisi mendatar (landscape) agar lebih nyaman untuk Aizah.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
