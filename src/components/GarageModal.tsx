import { X } from 'lucide-react';
import { CAR_SPECS, PAINT_SWATCHES } from '../game/config';
import type { CarId } from '../game/types';

interface GarageModalProps {
  selectedCar: CarId;
  selectedPaint: string;
  onSelectCar: (id: CarId) => void;
  onSelectPaint: (paintId: string) => void;
  onClose: () => void;
}

export function GarageModal({
  selectedCar,
  selectedPaint,
  onSelectCar,
  onSelectPaint,
  onClose,
}: GarageModalProps) {
  const activeSpec = CAR_SPECS.find((c) => c.id === selectedCar) ?? CAR_SPECS[0];

  return (
    <div className="fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 pointer-events-none">
      <div className="pointer-events-auto w-full max-w-4xl bg-[rgba(14,14,18,0.92)] border border-white/14 rounded-2xl p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <p className="text-xs font-medium text-[#ef4444] mb-1">Garage</p>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="font-display text-2xl font-bold text-white">{activeSpec.name}</h3>
              <span className="text-xs text-[#a8a49c]">{activeSpec.category}</span>
            </div>
            <p className="mt-1 text-xs md:text-sm text-[#c7c3bc] max-w-xl">{activeSpec.summary}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close garage"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Done
          </button>
        </div>

        {/* Cars grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 py-4">
          {CAR_SPECS.map((car) => {
            const active = car.id === selectedCar;
            return (
              <button
                key={car.id}
                onClick={() => onSelectCar(car.id)}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  active
                    ? 'bg-[#dc2626]/20 border-[#ef4444] text-white'
                    : 'bg-white/4 border-white/10 text-[#d4d0c8] hover:bg-white/8 hover:border-white/25'
                }`}
              >
                <div className="font-display text-sm font-bold truncate">{car.name}</div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-[#a8a49c]">
                  <span className="font-mono-num">{car.topSpeedKmh} km/h</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Paint finishes + compact specs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-3 border-t border-white/10">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs text-[#a8a49c] mr-1">Paint</span>
            {PAINT_SWATCHES.map((sw) => {
              const active = sw.id === selectedPaint;
              return (
                <button
                  key={sw.id}
                  onClick={() => onSelectPaint(sw.id)}
                  title={sw.name}
                  aria-label={`Select ${sw.name} paint`}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    active ? 'border-white scale-110' : 'border-white/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-4 text-xs text-[#c7c3bc]">
            <span>
              Top Speed <strong className="font-mono-num text-white ml-1">{activeSpec.topSpeedKmh}</strong>
            </span>
            <span aria-hidden="true" className="text-white/20">·</span>
            <span>
              Accel <strong className="font-mono-num text-white ml-1">{activeSpec.acceleration}</strong>
            </span>
            <span aria-hidden="true" className="text-white/20">·</span>
            <span>
              Handling <strong className="font-mono-num text-white ml-1">{Math.round(activeSpec.handling * 36)}</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
