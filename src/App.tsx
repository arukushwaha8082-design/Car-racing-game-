import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Map as MapIcon,
  Moon,
  Play,
  RotateCcw,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Zap,
  Lightbulb,
  Megaphone,
} from 'lucide-react';
import { GarageModal } from './components/GarageModal';
import { LocationSelector } from './components/LocationSelector';
import { Minimap } from './components/Minimap';
import {
  getCarSpec,
  getLocationSpec,
  loadProgress,
  saveProgress,
} from './game/config';
import { OpenWorldEngine } from './game/engine';
import type {
  CameraMode,
  CarId,
  DiscoveryToast,
  HudSnapshot,
  LocationId,
  SavedProgress,
  ScreenMode,
  TimeOfDay,
  TouchInputState,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  gear: 1,
  rpmRatio: 0.14,
  nitro: 100,
  isBoosting: false,
  isDrifting: false,
  headlightsOn: true,
  distanceKm: 0,
  score: 0,
  coinsCollected: 0,
  coinsTotal: 24,
  discoveredIds: [],
  landmarksTotal: 5,
  nearestLandmark: 'Dal Lake Ghat',
  nearestLandmarkDistM: 0,
  onRoad: true,
  playerX: 0,
  playerZ: 178,
  playerHeading: 0,
  trafficPositions: [],
  coinPositions: [],
  landmarkPositions: [],
  roadOutline: [],
};

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  far: 'Far',
  hood: 'Hood',
  orbit: 'Orbit',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OpenWorldEngine | null>(null);
  const progressRef = useRef<SavedProgress>(loadProgress());
  const toastTimerRef = useRef<number | null>(null);

  const [progress, setProgress] = useState<SavedProgress>(progressRef.current);
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [locationId, setLocationId] = useState<LocationId>('kashmir');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('sunset');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [garageOpen, setGarageOpen] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [toast, setToast] = useState<DiscoveryToast | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const persistProgress = useCallback((updater: (prev: SavedProgress) => SavedProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      progressRef.current = next;
      saveProgress(next);
      return next;
    });
  }, []);

  useEffect(() => {
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window)
    );
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const p = progressRef.current;
    const engine = new OpenWorldEngine(
      container,
      {
        locationId: 'kashmir',
        carId: p.selectedCar,
        paintId: p.selectedPaint[p.selectedCar] ?? 'crimson',
        score: p.score,
        distanceKm: p.totalDistanceKm,
        discovered: p.discoveredLandmarks.kashmir,
        muted: p.muted,
      },
      {
        onHudUpdate: (snap) => {
          setHud(snap);
        },
        onToast: (t) => {
          setToast(t);
          if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
        },
        onContextLost: (lost) => {
          setContextLost(lost);
        },
        onProgressDelta: (scoreDelta, _distDelta, landmarkId) => {
          persistProgress((prev) => {
            const locList = prev.discoveredLandmarks[locationIdRef.current] ?? [];
            const nextList =
              landmarkId && !locList.includes(landmarkId)
                ? [...locList, landmarkId]
                : locList;
            return {
              ...prev,
              score: prev.score + scoreDelta,
              discoveredLandmarks: {
                ...prev.discoveredLandmarks,
                [locationIdRef.current]: nextList,
              },
            };
          });
        },
      }
    );

    engineRef.current = engine;

    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        setGarageOpen(false);
        setHelpOpen(false);
      } else if (e.code === 'KeyM') {
        setProgress((prev) => {
          const nextMuted = !prev.muted;
          engineRef.current?.setMuted(nextMuted);
          const next = { ...prev, muted: nextMuted };
          progressRef.current = next;
          saveProgress(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onGlobalKey);

    return () => {
      window.removeEventListener('keydown', onGlobalKey);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [persistProgress]);

  const locationIdRef = useRef<LocationId>(locationId);
  useEffect(() => {
    locationIdRef.current = locationId;
  }, [locationId]);

  const handleOpenLocations = () => {
    setGarageOpen(false);
    setHelpOpen(false);
    setScreen('locations');
    engineRef.current?.setScreenMode('locations');
    engineRef.current?.setGaragePreview(false);
  };

  const handleSelectLocation = (id: LocationId) => {
    setLocationId(id);
    const spec = getLocationSpec(id);
    setTimeOfDay(spec.defaultTime);
    setGarageOpen(false);
    setHelpOpen(false);
    engineRef.current?.loadWorld(id, progressRef.current.discoveredLandmarks[id] ?? []);
    setScreen('playing');
    engineRef.current?.setScreenMode('playing');
    engineRef.current?.setGaragePreview(false);
  };

  const handleQuickPlay = () => {
    setScreen('playing');
    engineRef.current?.setScreenMode('playing');
    engineRef.current?.setGaragePreview(false);
  };

  const handleToggleGarage = () => {
    setHelpOpen(false);
    setGarageOpen((prev) => {
      const next = !prev;
      engineRef.current?.setGaragePreview(next);
      return next;
    });
  };

  const handleSelectCar = (carId: CarId) => {
    const paintId = progressRef.current.selectedPaint[carId] ?? getCarSpec(carId).defaultPaintId;
    persistProgress((prev) => ({ ...prev, selectedCar: carId }));
    engineRef.current?.rebuildCar(carId, paintId);
  };

  const handleSelectPaint = (paintId: string) => {
    const carId = progressRef.current.selectedCar;
    persistProgress((prev) => ({
      ...prev,
      selectedPaint: { ...prev.selectedPaint, [carId]: paintId },
    }));
    engineRef.current?.setPaint(paintId);
  };

  const handleCycleTime = () => {
    const order: TimeOfDay[] = ['morning', 'sunset', 'night'];
    const next = order[(order.indexOf(timeOfDay) + 1) % order.length];
    setTimeOfDay(next);
    engineRef.current?.applyTimeOfDay(next);
  };

  const handleCycleCamera = () => {
    if (!engineRef.current) return;
    setCameraMode(engineRef.current.cycleCameraMode());
  };

  const handleToggleMute = () => {
    persistProgress((prev) => {
      const nextMuted = !prev.muted;
      engineRef.current?.setMuted(nextMuted);
      return { ...prev, muted: nextMuted };
    });
  };

  const handleTouchBtn = (patch: Partial<TouchInputState>) => {
    engineRef.current?.setTouchInput(patch);
  };

  const currentLocSpec = getLocationSpec(locationId);
  const currentCarSpec = getCarSpec(progress.selectedCar);
  const currentPaintId = progress.selectedPaint[progress.selectedCar] ?? currentCarSpec.defaultPaintId;

  const TimeIcon = timeOfDay === 'morning' ? Sun : timeOfDay === 'sunset' ? Sunset : Moon;
  const timeLabel = timeOfDay === 'morning' ? 'Morning' : timeOfDay === 'sunset' ? 'Sunset' : 'Night';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e0e10]">
      {/* Dedicated persistent WebGL container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Context lost fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0e10]/95 p-6 text-center">
          <div className="max-w-sm">
            <h2 className="font-display text-2xl font-bold text-white mb-2">Graphics Context Paused</h2>
            <p className="text-sm text-[#b8b4ac] mb-5">
              Your browser paused the 3D view. Reload the page to resume driving.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] text-white text-sm font-semibold"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* Title Welcome Screen over live rotating 3D scene */}
      {screen === 'title' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none bg-gradient-to-t from-[#0b0b0e]/85 via-transparent to-[#0b0b0e]/55">
          <header className="flex items-center justify-between gap-6 pointer-events-auto">
            <span className="font-display text-base md:text-lg font-bold tracking-wider text-white uppercase whitespace-nowrap shrink-0">
              Open World India
            </span>
            <button
              onClick={handleOpenLocations}
              className="px-4 py-2 rounded-lg bg-[rgba(14,14,18,0.82)] border border-white/15 hover:border-white/35 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Choose Location
            </button>
          </header>

          <div className="max-w-xl pointer-events-auto mb-4 md:mb-8">
            <p className="text-xs md:text-sm font-medium text-[#ef4444] tracking-wide mb-2">
              Jammu & Kashmir · Mumbai · Rajasthan
            </p>
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-[1.04]">
              Explore The World. Drive Your Dream Car.
            </h1>
            <p className="mt-3 text-sm md:text-base text-[#d4d0c8] max-w-md leading-relaxed">
              Free-roam across Himalayan lakes, the Bandra-Worli Sea Link, and desert forts with four custom performance vehicles.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                onClick={handleOpenLocations}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-[#dc2626] hover:bg-[#ef4444] text-white font-display text-sm font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Your Journey
              </button>
              <button
                onClick={handleQuickPlay}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[rgba(14,14,18,0.85)] border border-white/18 hover:border-white/40 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Quick Drive
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[#b8b4ac]">
            <span>WASD / Arrow Keys to drive · Space drift · Shift nitro</span>
            <span className="hidden sm:inline font-mono-num">
              {progress.score.toLocaleString()} pts saved
            </span>
          </div>
        </div>
      )}

      {/* Location Selector */}
      {screen === 'locations' && (
        <LocationSelector
          discoveredMap={progress.discoveredLandmarks}
          onSelect={handleSelectLocation}
          onBack={() => {
            setScreen('title');
            engineRef.current?.setScreenMode('title');
          }}
        />
      )}

      {/* Active Driving HUD */}
      {screen === 'playing' && (
        <>
          {/* Top-left compact title & unboxed metadata */}
          <div className="fixed top-4 left-4 z-10 pointer-events-none">
            <div className="bg-[rgba(14,14,18,0.84)] border border-white/12 rounded-xl px-3.5 py-2.5">
              <div className="font-display text-sm font-bold text-white leading-tight">
                {currentLocSpec.name}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px] text-[#c7c3bc]">
                <span className="font-mono-num">
                  {hud.discoveredIds.length}/{hud.landmarksTotal} sights
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {hud.coinsCollected}/{hud.coinsTotal} tokens
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-[#fbbf24]">
                  {progress.score.toLocaleString()} pts
                </span>
              </div>
            </div>
          </div>

          {/* Top-right Minimap */}
          {!garageOpen && (
            <div className="fixed top-4 right-4 z-10 pointer-events-none">
              <Minimap hud={hud} locationId={locationId} />
            </div>
          )}

          {/* Landmark Discovery Toast */}
          {toast && (
            <div className="fixed top-5 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
              <div className="bg-[rgba(14,14,18,0.92)] border border-[#fbbf24]/50 rounded-xl px-5 py-2.5 text-center shadow-2xl">
                <div className="font-display text-sm font-bold text-white">{toast.title}</div>
                <div className="text-[11px] text-[#c7c3bc] mt-0.5">
                  {toast.subtitle} · <span className="font-mono-num text-[#fbbf24]">+{toast.points} pts</span>
                </div>
              </div>
            </div>
          )}

          {/* Bottom-right Speedometer & Nitro */}
          {!garageOpen && (
            <div className="fixed bottom-4 right-4 z-10 pointer-events-none hidden sm:block">
              <div className="bg-[rgba(14,14,18,0.88)] border border-white/12 rounded-xl px-4 py-3 w-[178px] shadow-xl">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <div className="font-display font-mono-num text-4xl font-extrabold text-white leading-none">
                      {hud.speedKmh}
                    </div>
                    <div className="text-[11px] text-[#a8a49c] mt-1">
                      km/h · {hud.onRoad ? 'Road' : 'Off-road'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-[#a8a49c]">Gear</div>
                    <div className="font-display font-mono-num text-xl font-bold text-[#ef4444] leading-none">
                      {hud.gear}
                    </div>
                  </div>
                </div>

                {/* RPM strip */}
                <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full transition-transform duration-75 origin-left rounded-full"
                    style={{
                      transform: `scaleX(${hud.rpmRatio})`,
                      backgroundColor: hud.rpmRatio > 0.84 ? '#ef4444' : '#f5f3ef',
                    }}
                  />
                </div>

                {/* Nitro reserve bar */}
                <div className="mt-2 flex items-center justify-between text-[10px] text-[#a8a49c]">
                  <span className="inline-flex items-center gap-1">
                    <Zap className="w-3 h-3 text-[#38bdf8]" />
                    Nitro
                  </span>
                  <span className="font-mono-num text-[#d4d0c8]">{hud.nitro}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full transition-transform duration-75 origin-left rounded-full bg-[#38bdf8]"
                    style={{ transform: `scaleX(${hud.nitro / 100})` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Controls Help Popover */}
          {helpOpen && !garageOpen && (
            <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20 w-[min(92vw,380px)] bg-[rgba(14,14,18,0.94)] border border-white/14 rounded-xl p-4 shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-sm font-bold text-white">Driving Controls</h3>
                <button
                  onClick={() => setHelpOpen(false)}
                  className="text-xs text-[#a8a49c] hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                <span className="text-[#a8a49c]">Drive / Steer</span>
                <span className="font-mono-num text-white text-right">W A S D / Arrows</span>
                <span className="text-[#a8a49c]">Handbrake Drift</span>
                <span className="font-mono-num text-white text-right">Space</span>
                <span className="text-[#a8a49c]">Nitro Boost</span>
                <span className="font-mono-num text-white text-right">Shift</span>
                <span className="text-[#a8a49c]">Highway Horn</span>
                <span className="font-mono-num text-white text-right">E</span>
                <span className="text-[#a8a49c]">Camera Angle</span>
                <span className="font-mono-num text-white text-right">C</span>
                <span className="text-[#a8a49c]">Headlights</span>
                <span className="font-mono-num text-white text-right">L</span>
                <span className="text-[#a8a49c]">Reset to Road</span>
                <span className="font-mono-num text-white text-right">R</span>
                <span className="text-[#a8a49c]">Hide / Show Bar</span>
                <span className="font-mono-num text-white text-right">H</span>
              </div>
            </div>
          )}

          {/* Collapsible Bottom Control Dock (Zero Center Occlusion) */}
          {!garageOpen && (
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[94vw]">
              <button
                onClick={() => setDockOpen((v) => !v)}
                aria-label={dockOpen ? 'Hide controls bar' : 'Show controls bar'}
                className="mb-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[rgba(14,14,18,0.82)] border border-white/10 text-[10px] font-medium text-[#c7c3bc] hover:text-white transition-colors whitespace-nowrap"
              >
                {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
                {dockOpen ? 'Hide' : 'Controls'}
              </button>

              {dockOpen && (
                <div className="flex items-center gap-1 p-1.5 rounded-xl bg-[rgba(14,14,18,0.88)] border border-white/12 shadow-xl overflow-x-auto max-w-[94vw]">
                  <button
                    onClick={handleOpenLocations}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-white bg-white/6 hover:bg-white/12 transition-colors whitespace-nowrap shrink-0"
                  >
                    <MapIcon className="w-3.5 h-3.5 text-[#ef4444]" />
                    Map
                  </button>
                  <button
                    onClick={handleToggleGarage}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-white bg-white/6 hover:bg-white/12 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Car className="w-3.5 h-3.5" />
                    Garage
                  </button>
                  <button
                    onClick={handleCycleCamera}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#d4d0c8] hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {CAMERA_LABELS[cameraMode]}
                  </button>
                  <button
                    onClick={handleCycleTime}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#d4d0c8] hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    <TimeIcon className="w-3.5 h-3.5" />
                    {timeLabel}
                  </button>
                  <button
                    onClick={() => engineRef.current?.toggleHeadlights()}
                    title="Toggle headlights (L)"
                    aria-label="Toggle headlights"
                    className={`p-2 rounded-lg transition-colors shrink-0 ${
                      hud.headlightsOn ? 'text-[#fde68a] bg-white/10' : 'text-[#a8a49c] hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => engineRef.current?.honk()}
                    title="Horn (E)"
                    aria-label="Sound horn"
                    className="p-2 rounded-lg text-[#d4d0c8] hover:text-white hover:bg-white/10 transition-colors shrink-0"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => engineRef.current?.resetCarToRoad()}
                    title="Reset car to road (R)"
                    aria-label="Reset car to road"
                    className="p-2 rounded-lg text-[#d4d0c8] hover:text-white hover:bg-white/10 transition-colors shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={handleToggleMute}
                    title="Mute or unmute (M)"
                    aria-label={progress.muted ? 'Unmute audio' : 'Mute audio'}
                    className="p-2 rounded-lg text-[#d4d0c8] hover:text-white hover:bg-white/10 transition-colors shrink-0"
                  >
                    {progress.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => setHelpOpen((v) => !v)}
                    title="Controls help"
                    aria-label="Controls help"
                    className="p-2 rounded-lg text-[#d4d0c8] hover:text-white hover:bg-white/10 transition-colors shrink-0"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Touch Controls for mobile/tablet */}
          {isTouchDevice && !garageOpen && (
            <>
              <div className="fixed bottom-20 left-4 z-10 flex gap-2">
                <button
                  onPointerDown={() => handleTouchBtn({ left: true })}
                  onPointerUp={() => handleTouchBtn({ left: false })}
                  onPointerCancel={() => handleTouchBtn({ left: false })}
                  onPointerLeave={() => handleTouchBtn({ left: false })}
                  className="w-14 h-14 rounded-xl bg-[rgba(14,14,18,0.82)] border border-white/16 text-white font-display text-xl active:bg-[#dc2626]"
                >
                  ‹
                </button>
                <button
                  onPointerDown={() => handleTouchBtn({ right: true })}
                  onPointerUp={() => handleTouchBtn({ right: false })}
                  onPointerCancel={() => handleTouchBtn({ right: false })}
                  onPointerLeave={() => handleTouchBtn({ right: false })}
                  className="w-14 h-14 rounded-xl bg-[rgba(14,14,18,0.82)] border border-white/16 text-white font-display text-xl active:bg-[#dc2626]"
                >
                  ›
                </button>
              </div>
              <div className="fixed bottom-20 right-4 z-10 flex gap-2">
                <button
                  onPointerDown={() => handleTouchBtn({ brake: true })}
                  onPointerUp={() => handleTouchBtn({ brake: false })}
                  onPointerCancel={() => handleTouchBtn({ brake: false })}
                  onPointerLeave={() => handleTouchBtn({ brake: false })}
                  className="w-14 h-14 rounded-xl bg-[rgba(14,14,18,0.82)] border border-white/16 text-white text-xs font-semibold active:bg-white/25"
                >
                  Brake
                </button>
                <button
                  onPointerDown={() => handleTouchBtn({ boost: true, throttle: true })}
                  onPointerUp={() => handleTouchBtn({ boost: false, throttle: false })}
                  onPointerCancel={() => handleTouchBtn({ boost: false, throttle: false })}
                  onPointerLeave={() => handleTouchBtn({ boost: false, throttle: false })}
                  className="w-14 h-14 rounded-xl bg-[#0284c7]/85 border border-white/20 text-white text-xs font-semibold"
                >
                  Nitro
                </button>
                <button
                  onPointerDown={() => handleTouchBtn({ throttle: true })}
                  onPointerUp={() => handleTouchBtn({ throttle: false })}
                  onPointerCancel={() => handleTouchBtn({ throttle: false })}
                  onPointerLeave={() => handleTouchBtn({ throttle: false })}
                  className="w-16 h-14 rounded-xl bg-[#dc2626]/90 border border-white/20 text-white text-xs font-bold"
                >
                  Gas
                </button>
              </div>
            </>
          )}

          {/* Live 3D Garage Drawer */}
          {garageOpen && (
            <GarageModal
              selectedCar={progress.selectedCar}
              selectedPaint={currentPaintId}
              onSelectCar={handleSelectCar}
              onSelectPaint={handleSelectPaint}
              onClose={handleToggleGarage}
            />
          )}
        </>
      )}
    </div>
  );
}
