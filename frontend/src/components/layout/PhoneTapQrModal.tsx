import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { X, Copy, Check, ExternalLink, Smartphone, Wifi } from 'lucide-react';

interface PhoneTapQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  sseConnected: boolean;
}

const STORAGE_KEY = 'voicedef_mobile_url';
const LEGACY_LOCAL_URL = 'http://127.0.0.1:5000/mobile';
const DEFAULT_MOBILE_URL = 'https://upgrade-drawn-gate-touch.trycloudflare.com/mobile';

export const PhoneTapQrModal: React.FC<PhoneTapQrModalProps> = ({
  isOpen,
  onClose,
  sseConnected
}) => {
  const [mobileUrl, setMobileUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved || saved === LEGACY_LOCAL_URL) {
        return DEFAULT_MOBILE_URL;
      }
      return saved;
    } catch {
      return DEFAULT_MOBILE_URL;
    }
  });
  const [copied, setCopied] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = mobileUrl.trim() || DEFAULT_MOBILE_URL;
    try {
      localStorage.setItem(STORAGE_KEY, trimmed);
    } catch {
      // ignore storage errors
    }

    if (!canvasRef.current) return;
    setQrError(null);
    QRCode.toCanvas(
      canvasRef.current,
      trimmed,
      {
        width: 240,
        margin: 2,
        color: {
          dark: '#0B1120',
          light: '#FFFFFF'
        }
      },
      (err) => {
        if (err) {
          setQrError('Could not render QR code for this URL.');
        }
      }
    );
  }, [isOpen, mobileUrl]);

  if (!isOpen) return null;

  const trimmedUrl = mobileUrl.trim() || DEFAULT_MOBILE_URL;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(trimmedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#0B1120] brutalist-border border-2 border-[#38BDF8] p-6 shadow-2xl text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-700">
          <div>
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#38BDF8]" />
              <h3 className="text-base font-black uppercase tracking-wider text-white">
                Mobile Phone Tap Link
              </h3>
            </div>
            <p className="text-[11px] font-mono text-slate-400 mt-1">
              Scan with any phone camera to open the live tap &amp; verify interface.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 cursor-pointer"
            aria-label="Close Phone Tap Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live SSE Status */}
        <div className="mt-4 flex items-center justify-between px-3 py-2 bg-[#1E293B] border border-slate-700 text-xs font-mono">
          <span className="flex items-center gap-2 text-slate-300">
            <Wifi className={`w-3.5 h-3.5 ${sseConnected ? 'text-emerald-400' : 'text-amber-400'}`} />
            <span>SSE Live Stream</span>
          </span>
          <span className="flex items-center gap-2 font-bold">
            <span
              className={`w-2 h-2 rounded-full ${
                sseConnected
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span className={sseConnected ? 'text-emerald-300' : 'text-amber-300'}>
              {sseConnected ? 'Live Sync: Connected' : 'Reconnecting...'}
            </span>
          </span>
        </div>

        {/* Offline QR Canvas */}
        <div className="my-5 flex flex-col items-center justify-center">
          <div className="p-3 bg-white border-4 border-[#38BDF8] shadow-[0_0_24px_rgba(56,189,248,0.22)]">
            <canvas ref={canvasRef} />
          </div>
          {qrError && (
            <div className="mt-2 text-xs font-mono text-red-400">{qrError}</div>
          )}
          <div className="mt-2 text-[10px] font-mono text-slate-400 uppercase tracking-wider">
            Generated Offline · Zero External QR API
          </div>
        </div>

        {/* URL Input */}
        <div className="space-y-2">
          <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
            Active Mobile URL (Cloudflared HTTPS or Local)
          </label>
          <input
            type="url"
            value={mobileUrl}
            onChange={(e) => setMobileUrl(e.target.value)}
            placeholder="https://xxxx.trycloudflare.com/mobile"
            className="w-full px-3 py-2 bg-[#0F172A] border border-slate-600 focus:border-[#38BDF8] focus:outline-none text-xs font-mono text-white"
          />
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={handleCopy}
              className="flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1E293B] hover:bg-slate-700 border border-slate-600 text-xs font-mono font-bold uppercase text-white cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy URL'}</span>
            </button>
            <a
              href={trimmedUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 px-3 py-2 bg-[#38BDF8] hover:bg-white text-[#04101C] text-xs font-mono font-black uppercase cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open /mobile</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
