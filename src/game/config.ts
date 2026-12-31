import type { CarSpec, LocationSpec, PaintSwatch, SavedProgress } from './types';

export const PAINT_SWATCHES: PaintSwatch[] = [
  {
    id: 'crimson',
    name: 'Racing Crimson',
    hex: '#dc2626',
    accentHex: '#18181b',
    metalness: 0.72,
    roughness: 0.24,
  },
  {
    id: 'saffron',
    name: 'Jaipur Saffron',
    hex: '#ea580c',
    accentHex: '#1c1917',
    metalness: 0.68,
    roughness: 0.26,
  },
  {
    id: 'dal-teal',
    name: 'Dal Teal',
    hex: '#0d9488',
    accentHex: '#0f172a',
    metalness: 0.74,
    roughness: 0.22,
  },
  {
    id: 'pearl',
    name: 'Himalaya Pearl',
    hex: '#e7e5e0',
    accentHex: '#18181b',
    metalness: 0.35,
    roughness: 0.28,
  },
  {
    id: 'obsidian',
    name: 'Night Obsidian',
    hex: '#1c1d22',
    accentHex: '#dc2626',
    metalness: 0.82,
    roughness: 0.2,
  },
  {
    id: 'royal',
    name: 'Indigo Royal',
    hex: '#1d4ed8',
    accentHex: '#f5f3ef',
    metalness: 0.78,
    roughness: 0.23,
  },
];

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'garuda',
    name: 'Garuda GT',
    category: 'Mid-Engine Supercar',
    summary: 'Razor-sharp cornering, active rear wing, and blistering top speed along sea bridges and highways.',
    topSpeedKmh: 268,
    acceleration: 34,
    handling: 2.65,
    braking: 44,
    driftGrip: 0.89,
    nitroPower: 1.52,
    defaultPaintId: 'crimson',
  },
  {
    id: 'himalaya',
    name: 'Himalaya 4x4',
    category: 'Mountain Expedition SUV',
    summary: 'High-clearance chassis with roof rack and bullbar built for winding alpine climbs and desert dunes.',
    topSpeedKmh: 192,
    acceleration: 25,
    handling: 2.35,
    braking: 36,
    driftGrip: 0.86,
    nitroPower: 1.42,
    defaultPaintId: 'pearl',
  },
  {
    id: 'bombay',
    name: 'Bombay Roadster',
    category: 'Open-Top Grand Tourer',
    summary: 'Sculpted coastal cruiser with twin roll hoops, tan cockpit trim, and silky effortless drift balance.',
    topSpeedKmh: 236,
    acceleration: 30,
    handling: 2.55,
    braking: 40,
    driftGrip: 0.84,
    nitroPower: 1.46,
    defaultPaintId: 'saffron',
  },
  {
    id: 'deccan',
    name: 'Deccan Muscle',
    category: 'Fastback Performance Coupe',
    summary: 'Wide rear fenders, raised hood scoop, and thunderous low-end torque engineered for dramatic slides.',
    topSpeedKmh: 252,
    acceleration: 36,
    handling: 2.4,
    braking: 38,
    driftGrip: 0.82,
    nitroPower: 1.56,
    defaultPaintId: 'obsidian',
  },
];

export const LOCATION_SPECS: LocationSpec[] = [
  {
    id: 'kashmir',
    name: 'Jammu & Kashmir',
    region: 'Srinagar Valley',
    tagline: 'Snow-capped Himalayan peaks, shimmering Dal Lake houseboats, autumn Chinar avenues, and winding alpine passes.',
    imageUrl: '/src/assets/images/loc_jammu_kashmir_1798733721028.jpg',
    accentColor: '#dc2626',
    roadLengthKm: '2.1 km loop',
    landmarkNames: ['Dal Lake Ghat', 'Chinar Boulevard', 'Mughal Archway', 'Lal Chowk Tower', 'Pine Ridge Overlook'],
    defaultTime: 'sunset',
    waterLevel: -0.45,
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    region: 'Maharashtra Coast',
    tagline: 'Crescent Marine Drive promenade, Art Deco skyline, Gateway of India plaza, and the soaring Sea Link bridge.',
    imageUrl: '/src/assets/images/loc_mumbai_marine_1798733721123.jpg',
    accentColor: '#dc2626',
    roadLengthKm: '2.4 km loop',
    landmarkNames: ['Marine Drive', 'Bandra-Worli Sea Link', 'Gateway of India', 'Art Deco Promenade', 'Harbor Overlook'],
    defaultTime: 'sunset',
    waterLevel: -1.1,
  },
  {
    id: 'rajasthan',
    name: 'Rajasthan',
    region: 'Thar Expressway',
    tagline: 'Golden sand dunes, royal pink sandstone gateways, hilltop citadel fort, and sweeping high-speed desert curves.',
    imageUrl: '/src/assets/images/loc_rajasthan_highway_1798733720393.jpg',
    accentColor: '#dc2626',
    roadLengthKm: '2.2 km loop',
    landmarkNames: ['Pink City Gate', 'Amber Ridge Fort', 'Dune Oasis Plaza', 'Stepwell Terrace', 'Sunset Crest'],
    defaultTime: 'morning',
    waterLevel: -6.0,
  },
];

export const STORAGE_KEY = 'open_world_india_progress_v1';

export const DEFAULT_PROGRESS: SavedProgress = {
  score: 0,
  totalDistanceKm: 0,
  selectedCar: 'garuda',
  selectedPaint: {
    garuda: 'crimson',
    himalaya: 'pearl',
    bombay: 'saffron',
    deccan: 'obsidian',
  },
  discoveredLandmarks: {
    kashmir: [],
    mumbai: [],
    rajasthan: [],
  },
  muted: false,
};

export function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      score: typeof parsed.score === 'number' ? parsed.score : 0,
      totalDistanceKm: typeof parsed.totalDistanceKm === 'number' ? parsed.totalDistanceKm : 0,
      selectedCar: CAR_SPECS.some((c) => c.id === parsed.selectedCar)
        ? (parsed.selectedCar as CarSpec['id'])
        : 'garuda',
      selectedPaint: {
        ...DEFAULT_PROGRESS.selectedPaint,
        ...(parsed.selectedPaint ?? {}),
      },
      discoveredLandmarks: {
        kashmir: Array.isArray(parsed.discoveredLandmarks?.kashmir)
          ? parsed.discoveredLandmarks.kashmir
          : [],
        mumbai: Array.isArray(parsed.discoveredLandmarks?.mumbai)
          ? parsed.discoveredLandmarks.mumbai
          : [],
        rajasthan: Array.isArray(parsed.discoveredLandmarks?.rajasthan)
          ? parsed.discoveredLandmarks.rajasthan
          : [],
      },
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export function getCarSpec(id: CarSpec['id']): CarSpec {
  return CAR_SPECS.find((c) => c.id === id) ?? CAR_SPECS[0];
}

export function getPaintSwatch(id: string): PaintSwatch {
  return PAINT_SWATCHES.find((p) => p.id === id) ?? PAINT_SWATCHES[0];
}

export function getLocationSpec(id: LocationSpec['id']): LocationSpec {
  return LOCATION_SPECS.find((l) => l.id === id) ?? LOCATION_SPECS[0];
}
