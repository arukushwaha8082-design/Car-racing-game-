export type LocationId = 'kashmir' | 'mumbai' | 'rajasthan';

export type CarId = 'garuda' | 'himalaya' | 'bombay' | 'deccan';

export type TimeOfDay = 'morning' | 'sunset' | 'night';

export type CameraMode = 'chase' | 'far' | 'hood' | 'orbit';

export type ScreenMode = 'title' | 'locations' | 'playing';

export interface PaintSwatch {
  id: string;
  name: string;
  hex: string;
  accentHex: string;
  metalness: number;
  roughness: number;
}

export interface CarSpec {
  id: CarId;
  name: string;
  category: string;
  summary: string;
  topSpeedKmh: number;
  acceleration: number;
  handling: number;
  braking: number;
  driftGrip: number;
  nitroPower: number;
  defaultPaintId: string;
}

export interface LandmarkDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
}

export interface LocationSpec {
  id: LocationId;
  name: string;
  region: string;
  tagline: string;
  imageUrl: string;
  accentColor: string;
  roadLengthKm: string;
  landmarkNames: string[];
  defaultTime: TimeOfDay;
  waterLevel: number;
}

export interface HudSnapshot {
  speedKmh: number;
  gear: number;
  rpmRatio: number; // 0..1
  nitro: number; // 0..100
  isBoosting: boolean;
  isDrifting: boolean;
  headlightsOn: boolean;
  distanceKm: number;
  score: number;
  coinsCollected: number;
  coinsTotal: number;
  discoveredIds: string[];
  landmarksTotal: number;
  nearestLandmark: string;
  nearestLandmarkDistM: number;
  onRoad: boolean;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  trafficPositions: Array<{ x: number; z: number; heading: number }>;
  coinPositions: Array<{ x: number; z: number; collected: boolean }>;
  landmarkPositions: Array<{ id: string; name: string; x: number; z: number; discovered: boolean }>;
  roadOutline: Array<{ x: number; z: number }>;
}

export interface SavedProgress {
  score: number;
  totalDistanceKm: number;
  selectedCar: CarId;
  selectedPaint: Record<CarId, string>;
  discoveredLandmarks: Record<LocationId, string[]>;
  muted: boolean;
}

export interface DiscoveryToast {
  id: number;
  title: string;
  subtitle: string;
  points: number;
}

export interface TouchInputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
  boost: boolean;
}
