import React, { useRef, useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2 } from 'lucide-react';

interface WaveformVisualizerProps {
  waveform: number[]; // -1 to 1 normalized points
  duration: number; // in seconds
  audioBuffer?: AudioBuffer | null;
  height?: number;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  waveform,
  duration,
  audioBuffer,
  height = 84
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const startTimestampRef = useRef<number>(0);
  const pauseOffsetRef = useRef<number>(0);
  const animationFrameRef = useRef<number | null>(null);

  // Stop audio on unmount
  useEffect(() => {
    return () => {
      stopPlayback();
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  const stopPlayback = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {}
      sourceNodeRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    setIsPlaying(false);
  };

  const handlePlayToggle = () => {
    if (isPlaying) {
      // Pause
      pauseOffsetRef.current = currentTime;
      stopPlayback();
    } else {
      // Play
      if (!audioBuffer) return;
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }

      const ctx = audioContextRef.current;
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      let offset = pauseOffsetRef.current;
      if (offset >= duration) offset = 0;

      source.start(0, offset);
      sourceNodeRef.current = source;
      startTimestampRef.current = ctx.currentTime - offset;
      setIsPlaying(true);

      source.onended = () => {
        setIsPlaying(false);
        setCurrentTime(0);
        pauseOffsetRef.current = 0;
        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      };

      const updateProgress = () => {
        if (!ctx || !sourceNodeRef.current) return;
        const played = ctx.currentTime - startTimestampRef.current;
        if (played >= duration) {
          setCurrentTime(duration);
          stopPlayback();
        } else {
          setCurrentTime(played);
          animationFrameRef.current = requestAnimationFrame(updateProgress);
        }
      };
      animationFrameRef.current = requestAnimationFrame(updateProgress);
    }
  };

  const handleReset = () => {
    stopPlayback();
    pauseOffsetRef.current = 0;
    setCurrentTime(0);
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="bg-zinc-950 brutalist-border p-5">
      <div className="flex items-center justify-between mb-3 pb-2 border-b-2 border-zinc-800">
        <div className="flex items-center gap-2 text-xs font-mono font-black text-white uppercase tracking-wider">
          <Volume2 className="w-4 h-4 text-[#e0ff00]" />
          <span>WAVEFORM OSCILLOGRAM</span>
        </div>
        <div className="flex items-center gap-2">
          {audioBuffer && (
            <>
              <button
                onClick={handlePlayToggle}
                className="flex items-center gap-1.5 px-3 py-1 bg-[#e0ff00] hover:bg-white text-black font-black text-[11px] font-mono uppercase tracking-wider transition-all cursor-pointer shadow-[0_0_10px_rgba(224,255,0,0.3)]"
              >
                {isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
              </button>
              <button
                onClick={handleReset}
                className="p-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-700 transition-all cursor-pointer"
                title="Reset playback"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <span className="text-[11px] font-mono font-bold text-white bg-zinc-900 px-2.5 py-1 border border-zinc-800">
            {currentTime.toFixed(2)}s / {duration.toFixed(2)}s
          </span>
        </div>
      </div>

      {/* Waveform Canvas / SVG Container */}
      <div
        className="relative bg-zinc-900 p-2 overflow-hidden border-2 border-zinc-800"
        style={{ height: `${height}px` }}
      >
        {/* Center line */}
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-zinc-700 pointer-events-none" />

        {/* Dynamic Scrubber Playhead */}
        <div
          className="absolute top-0 bottom-0 w-[2px] bg-[#e0ff00] z-10 transition-all pointer-events-none shadow-[0_0_10px_#e0ff00]"
          style={{ left: `${progressPercent}%` }}
        />

        {/* Waveform Bars */}
        <div className="flex items-center justify-between h-full w-full gap-[2px]">
          {waveform.length > 0 ? (
            waveform.map((pt, idx) => {
              const absVal = Math.abs(pt);
              const barHeight = Math.max(4, Math.min(height - 12, absVal * (height - 12)));
              const isPast = (idx / waveform.length) * 100 <= progressPercent;

              return (
                <div
                  key={idx}
                  className="flex-1 flex items-center justify-center h-full"
                >
                  <div
                    className={`w-full transition-all ${
                      isPast
                        ? 'bg-[#e0ff00]'
                        : 'bg-zinc-700 hover:bg-zinc-500'
                    }`}
                    style={{ height: `${barHeight}px` }}
                  />
                </div>
              );
            })
          ) : (
            <div className="w-full h-full flex items-center justify-center text-zinc-500 text-xs font-mono font-bold uppercase">
              NO WAVEFORM DATA AVAILABLE
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
