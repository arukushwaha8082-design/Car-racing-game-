import { useEffect, useRef } from 'react';
import type { HudSnapshot, LocationId } from '../game/types';

interface MinimapProps {
  hud: HudSnapshot;
  locationId: LocationId;
}

export function Minimap({ hud, locationId }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 136;
    const cx = size / 2;
    const cy = size / 2;
    const scale = 0.265;

    ctx.clearRect(0, 0, size, size);

    // Subtle ground backing
    ctx.fillStyle = locationId === 'kashmir' ? '#132224' : locationId === 'mumbai' ? '#0f1e2e' : '#261c12';
    ctx.fillRect(0, 0, size, size);

    // Subtle water pool marker for Dal Lake / Arabian Sea
    if (locationId === 'kashmir') {
      ctx.fillStyle = 'rgba(20, 120, 138, 0.42)';
      ctx.beginPath();
      ctx.arc(cx, cy, 32, 0, Math.PI * 2);
      ctx.fill();
    } else if (locationId === 'mumbai') {
      ctx.fillStyle = 'rgba(14, 90, 138, 0.45)';
      ctx.beginPath();
      ctx.arc(cx, cy - 16, 44, 0, Math.PI * 2);
      ctx.fill();
    }

    // Road loop outline
    if (hud.roadOutline.length > 2) {
      ctx.strokeStyle = 'rgba(245, 243, 239, 0.24)';
      ctx.lineWidth = 7.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      hud.roadOutline.forEach((pt, idx) => {
        const mx = cx + pt.x * scale;
        const my = cy + pt.z * scale;
        if (idx === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245, 243, 239, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // Uncollected coins
    ctx.fillStyle = '#fbbf24';
    for (const c of hud.coinPositions) {
      if (c.collected) continue;
      ctx.beginPath();
      ctx.arc(cx + c.x * scale, cy + c.z * scale, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Landmarks
    for (const lm of hud.landmarkPositions) {
      const mx = cx + lm.x * scale;
      const my = cy + lm.z * scale;
      ctx.fillStyle = lm.discovered ? '#22c55e' : '#f97316';
      ctx.beginPath();
      ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0e0e10';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Moving traffic
    ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
    for (const t of hud.trafficPositions) {
      ctx.fillRect(cx + t.x * scale - 1.5, cy + t.z * scale - 1.5, 3, 3);
    }

    // Player heading chevron
    const px = cx + hud.playerX * scale;
    const py = cy + hud.playerZ * scale;
    ctx.save();
    ctx.translate(px, py);
    // Game heading 0 faces -Z (up on minimap)
    ctx.rotate(-hud.playerHeading);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.8, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.8, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f5f3ef';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }, [hud, locationId]);

  return (
    <div className="bg-[rgba(14,14,18,0.88)] border border-white/12 rounded-xl p-1.5 shadow-xl">
      <div className="relative rounded-lg overflow-hidden border border-white/8">
        <canvas ref={canvasRef} width={136} height={136} className="block w-[136px] h-[136px]" />
      </div>
      <div className="mt-1.5 px-1 flex items-center justify-between gap-2 text-[11px] text-[#c7c3bc]">
        <span className="truncate max-w-[92px]">{hud.nearestLandmark}</span>
        <span className="font-mono-num shrink-0 text-[#f5f3ef]">{hud.nearestLandmarkDistM}m</span>
      </div>
    </div>
  );
}
