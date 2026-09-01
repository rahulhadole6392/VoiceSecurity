import React, { useRef, useEffect, useState } from 'react';
import { Activity, Eye, Info } from 'lucide-react';

interface MelSpectrogramVisualizerProps {
  melSpectrogram: number[][]; // [32 mel bins][time frames]
  duration: number;
  sampleRate?: number;
  height?: number;
}

export const MelSpectrogramVisualizer: React.FC<MelSpectrogramVisualizerProps> = ({
  melSpectrogram,
  duration,
  sampleRate = 16000,
  height = 140
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    freq: number;
    time: number;
    intensity: number;
    x: number;
    y: number;
  } | null>(null);

  const numBins = melSpectrogram.length || 32;
  const numFrames = melSpectrogram[0]?.length || 1;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || numFrames === 0 || numBins === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const canvasHeight = canvas.height;

    ctx.clearRect(0, 0, width, canvasHeight);

    // Render 2D Mel-Spectrogram matrix
    const cellWidth = width / numFrames;
    const cellHeight = canvasHeight / numBins;

    for (let m = 0; m < numBins; m++) {
      // Invert Y so highest frequencies are on top
      const y = (numBins - 1 - m) * cellHeight;

      for (let f = 0; f < numFrames; f++) {
        const val = melSpectrogram[m]?.[f] || 0;
        const x = f * cellWidth;

        // Color Mapping: Dark Navy -> Deep Cyan -> Emerald -> Yellow/Gold -> Crimson Red
        ctx.fillStyle = getSpectrogramColor(val);
        ctx.fillRect(x, y, Math.ceil(cellWidth) + 0.5, Math.ceil(cellHeight) + 0.5);
      }
    }
  }, [melSpectrogram, numBins, numFrames]);

  /**
   * Heatmap color mapping (Cyber SOC palette)
   */
  const getSpectrogramColor = (val: number): string => {
    const clamped = Math.max(0, Math.min(1, val));
    if (clamped < 0.15) {
      // Deep Slate/Navy background
      return '#090d16';
    } else if (clamped < 0.35) {
      // Deep Blue/Cyan
      const r = Math.floor(10 + clamped * 40);
      const g = Math.floor(60 + clamped * 180);
      const b = Math.floor(120 + clamped * 220);
      return `rgb(${r},${g},${b})`;
    } else if (clamped < 0.65) {
      // Emerald / Green
      const r = Math.floor(30 + (clamped - 0.35) * 400);
      const g = Math.floor(180 + (clamped - 0.35) * 160);
      const b = Math.floor(120 - (clamped - 0.35) * 150);
      return `rgb(${r},${g},${b})`;
    } else if (clamped < 0.85) {
      // Yellow / Amber
      const r = Math.floor(220 + (clamped - 0.65) * 120);
      const g = Math.floor(190 - (clamped - 0.65) * 200);
      const b = 40;
      return `rgb(${r},${g},${b})`;
    } else {
      // Bright Crimson / Magenta
      const r = 245;
      const g = Math.floor(50 + (1 - clamped) * 300);
      const b = Math.floor(80 + (1 - clamped) * 200);
      return `rgb(${r},${g},${b})`;
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const frameIdx = Math.min(numFrames - 1, Math.max(0, Math.floor((x / rect.width) * numFrames)));
    const binIdx = Math.min(numBins - 1, Math.max(0, numBins - 1 - Math.floor((y / rect.height) * numBins)));

    const time = duration > 0 ? (frameIdx / numFrames) * duration : 0;
    const maxFreq = sampleRate / 2;
    const freq = Math.round((binIdx / numBins) * maxFreq);
    const intensity = melSpectrogram[binIdx]?.[frameIdx] || 0;

    setHoverInfo({
      freq,
      time,
      intensity: Number((intensity * 100).toFixed(1)),
      x,
      y
    });
  };

  return (
    <div className="bg-zinc-950 brutalist-border p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-3 pb-2 border-b-2 border-zinc-800">
        <div className="flex items-center gap-2 text-xs font-mono font-black text-white uppercase tracking-wider">
          <Activity className="w-4 h-4 text-[#e0ff00]" />
          <span>MEL-SPECTROGRAM 2D SPECTROGRAPH</span>
        </div>
        
        {/* Heatmap Legend */}
        <div className="flex items-center gap-2 text-[10px] font-mono font-black uppercase text-zinc-400">
          <span>-60 dB</span>
          <div className="w-20 h-2.5 bg-gradient-to-r from-[#090d16] via-[#10b981] via-[#e0ff00] to-[#ff4d00] border border-zinc-700" />
          <span>0 dB</span>
        </div>
      </div>

      {/* Spectrogram Canvas Frame */}
      <div className="relative flex gap-2">
        {/* Frequency Y-Axis Labels */}
        <div
          className="flex flex-col justify-between text-[10px] font-mono font-black text-zinc-400 py-1 text-right select-none w-12 flex-shrink-0"
          style={{ height: `${height}px` }}
        >
          <span>8.0 kHz</span>
          <span>4.0 kHz</span>
          <span>2.0 kHz</span>
          <span>1.0 kHz</span>
          <span>0 Hz</span>
        </div>

        {/* Canvas */}
        <div className="relative flex-1 bg-zinc-900 overflow-hidden border-2 border-zinc-800">
          <canvas
            ref={canvasRef}
            width={640}
            height={height}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverInfo(null)}
            className="w-full h-full block cursor-crosshair"
            style={{ height: `${height}px` }}
          />

          {/* Hover Tooltip */}
          {hoverInfo && (
            <div
              className="absolute pointer-events-none bg-zinc-950 brutalist-border border-[#e0ff00] px-2.5 py-1.5 shadow-2xl text-[11px] font-mono text-white z-20"
              style={{
                left: `${Math.min(hoverInfo.x + 12, 450)}px`,
                top: `${Math.max(4, hoverInfo.y - 30)}px`
              }}
            >
              <div className="text-[#e0ff00] font-black uppercase">{hoverInfo.freq} Hz</div>
              <div className="text-zinc-300 font-bold">
                t = {hoverInfo.time.toFixed(2)}s | Power: {hoverInfo.intensity}%
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Time X-Axis Labels */}
      <div className="flex justify-between text-[10px] font-mono font-bold text-zinc-400 mt-1.5 pl-14 pr-2">
        <span>0.00s</span>
        <span>{(duration * 0.25).toFixed(2)}s</span>
        <span>{(duration * 0.5).toFixed(2)}s</span>
        <span>{(duration * 0.75).toFixed(2)}s</span>
        <span>{duration.toFixed(2)}s</span>
      </div>
    </div>
  );
};
