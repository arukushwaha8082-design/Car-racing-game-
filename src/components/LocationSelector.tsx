import { ArrowLeft, MapPin, Play } from 'lucide-react';
import { LOCATION_SPECS } from '../game/config';
import type { LocationId } from '../game/types';

interface LocationSelectorProps {
  discoveredMap: Record<LocationId, string[]>;
  onSelect: (id: LocationId) => void;
  onBack: () => void;
}

export function LocationSelector({ discoveredMap, onSelect, onBack }: LocationSelectorProps) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between bg-[rgba(10,10,12,0.88)] px-6 py-6 md:px-10 md:py-8 overflow-y-auto">
      {/* Top row */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-6">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#d4d0c8] hover:text-white transition-colors whitespace-nowrap shrink-0 py-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <span className="font-display text-sm font-semibold tracking-wider text-[#f5f3ef] uppercase whitespace-nowrap shrink-0">
          Open World India
        </span>
      </div>

      {/* Main grid */}
      <div className="max-w-6xl w-full mx-auto my-auto py-6">
        <div className="mb-8">
          <p className="text-xs font-medium tracking-wide text-[#ef4444] mb-2">Choose your destination</p>
          <h2 className="font-display text-3xl md:text-5xl font-bold tracking-tight text-white">
            Select Your Location
          </h2>
          <p className="mt-2 text-sm md:text-base text-[#b8b4ac] max-w-2xl">
            Drive iconic loops across northern peaks, coastal skylines, and desert forts. Every region includes landmarks, traffic, and collectible tokens.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {LOCATION_SPECS.map((loc) => {
            const foundCount = discoveredMap[loc.id]?.length ?? 0;
            return (
              <div
                key={loc.id}
                onClick={() => onSelect(loc.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(loc.id);
                  }
                }}
                className="group flex flex-col rounded-2xl overflow-hidden bg-[#16161a] border border-white/10 hover:border-[#ef4444]/70 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ef4444]"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-[#27272a] via-[#1c1917] to-[#0f172a]">
                  <img
                    src={loc.imageUrl}
                    alt={`${loc.name} scenic driving route`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#16161a] via-transparent to-transparent" />
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center gap-2 text-xs text-[#a8a49c] mb-1.5">
                    <span>{loc.region}</span>
                    <span aria-hidden="true">·</span>
                    <span>{loc.roadLengthKm}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {foundCount}/{loc.landmarkNames.length} sights
                    </span>
                  </div>

                  <h3 className="font-display text-xl font-bold text-white mb-2">{loc.name}</h3>
                  <p className="text-sm leading-relaxed text-[#b8b4ac] mb-5 flex-1">{loc.tagline}</p>

                  <div className="pt-4 border-t border-white/8 flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#c7c3bc] truncate">
                      <MapPin className="w-3.5 h-3.5 text-[#ef4444] shrink-0" />
                      {loc.landmarkNames[0]}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#dc2626] group-hover:bg-[#ef4444] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0">
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Drive Here
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="max-w-6xl w-full mx-auto flex items-center justify-between text-xs text-[#8f8b84]">
        <span>Switch locations anytime from the bottom bar</span>
        <span>Jammu & Kashmir · Mumbai · Rajasthan</span>
      </div>
    </div>
  );
}
