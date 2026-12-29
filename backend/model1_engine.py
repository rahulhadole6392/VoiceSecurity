"""Thread-safe, CPU-only singleton engine for Model 1 speaker identification.

Loads SpeechBrain ECAPA-TDNN (``speechbrain/spkrec-ecapa-voxceleb``) and
Silero VAD (``snakers4/silero-vad``) ONCE into RAM without spawning any
subprocesses, and keeps L2-normalized multilingual speaker embeddings in memory.
"""

from __future__ import annotations

import io
import logging
import os
import re
import tempfile
import threading
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
import torch
import torch.nn.functional as F

logger = logging.getLogger(__name__)

TARGET_SAMPLE_RATE = 16000
THRESHOLD = 0.45
REQUIRED_MARGIN = 0.05
MIN_VAD_SPEECH_SEC = 1.0
HALL_NOISE_MIN_SPEECH_SEC = 0.8
DEVICE = "cpu"

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PROFILE_DIR = REPO_ROOT / "model1" / "embeddings" / "multilingual"
DEFAULT_ECAPA_SAVEDIR = REPO_ROOT / "backend" / "pretrained_models" / "ecapa"


class InsufficientSpeechError(ValueError):
    """Raised when VAD detects less than 0.8s of speech (silence or room noise)."""


def _sanitize_speaker_name(name: str) -> str:
    """Sanitize a speaker name for safe storage as a ``.pt`` filename."""
    cleaned = re.sub(r"[^A-Za-z0-9 _-]+", "", name.strip())
    cleaned = re.sub(r"\s+", "_", cleaned).strip("._-")
    if not cleaned:
        raise ValueError("Speaker name must contain alphanumeric characters.")
    return cleaned


def decode_audio_bytes(
    audio_bytes: bytes,
    filename: str = "audio.wav",
    target_sr: int = TARGET_SAMPLE_RATE,
) -> tuple[torch.Tensor, dict[str, Any]]:
    """Decode raw audio bytes to a mono 16 kHz float32 tensor in ``[-1, 1]``.

    Supports ``.wav``, ``.webm``, ``.mp3``, ``.ogg``, and ``.m4a`` primarily via
    PyAV (in-memory, zero disk writes) with ``soundfile`` and ``librosa``
    fallbacks. Returns ``(waveform_1d, metadata)``.
    """
    if not audio_bytes:
        raise ValueError("Empty audio payload.")

    ext = Path(filename or "audio.wav").suffix.lower().lstrip(".") or "wav"

    # 1) Primary decoder: PyAV from in-memory BytesIO (zero retention on disk)
    try:
        import av

        bio = io.BytesIO(audio_bytes)
        container = av.open(bio, mode="r")
        try:
            if not container.streams.audio:
                raise RuntimeError("No audio stream found in container.")
            stream = container.streams.audio[0]
            orig_sr = int(stream.rate or target_sr)
            orig_channels = int(stream.channels or 1)

            resampler = av.AudioResampler(
                format="fltp",
                layout="mono",
                rate=target_sr,
            )

            chunks: list[np.ndarray] = []
            for frame in container.decode(stream):
                resampled_frames = resampler.resample(frame)
                if not isinstance(resampled_frames, list):
                    resampled_frames = [resampled_frames]
                for r_frame in resampled_frames:
                    if r_frame is None:
                        continue
                    arr = r_frame.to_ndarray()
                    if arr.ndim == 2:
                        arr = arr.mean(axis=0)
                    chunks.append(arr.astype(np.float32, copy=False))

            # Flush resampler tail
            flushed = resampler.resample(None)
            if flushed:
                if not isinstance(flushed, list):
                    flushed = [flushed]
                for r_frame in flushed:
                    if r_frame is None:
                        continue
                    arr = r_frame.to_ndarray()
                    if arr.ndim == 2:
                        arr = arr.mean(axis=0)
                    chunks.append(arr.astype(np.float32, copy=False))
        finally:
            container.close()

        if chunks:
            mono = np.concatenate(chunks).astype(np.float32, copy=False)
            mono = np.nan_to_num(mono, nan=0.0, posinf=0.0, neginf=0.0)
            peak = float(np.max(np.abs(mono))) if mono.size else 0.0
            if peak > 1.0:
                mono = mono / peak
            duration = float(mono.shape[0] / target_sr) if target_sr > 0 else 0.0
            return torch.from_numpy(mono), {
                "sampleRate": orig_sr,
                "channels": orig_channels,
                "duration": round(duration, 3),
                "format": ext,
                "decoder": "pyav",
            }
    except Exception as exc:
        logger.debug("PyAV decode failed for %s (%s); trying soundfile.", filename, exc)

    # 2) Fallback 1: soundfile from BytesIO
    try:
        audio_np, orig_sr = sf.read(io.BytesIO(audio_bytes), dtype="float32", always_2d=True)
        orig_channels = int(audio_np.shape[1])
        mono_np = audio_np.mean(axis=1).astype(np.float32, copy=False)
        waveform = torch.from_numpy(mono_np)
        if orig_sr != target_sr:
            import torchaudio

            waveform = torchaudio.functional.resample(waveform, orig_sr, target_sr)
        waveform = torch.nan_to_num(waveform, nan=0.0, posinf=0.0, neginf=0.0)
        peak = float(waveform.abs().max().item()) if waveform.numel() else 0.0
        if peak > 1.0:
            waveform = waveform / peak
        duration = float(waveform.numel() / target_sr)
        return waveform.contiguous(), {
            "sampleRate": int(orig_sr),
            "channels": orig_channels,
            "duration": round(duration, 3),
            "format": ext,
            "decoder": "soundfile",
        }
    except Exception as exc:
        logger.debug("soundfile decode failed for %s (%s); trying librosa.", filename, exc)

    # 3) Fallback 2: librosa via short-lived temp file, always deleted in finally
    tmp_path: str | None = None
    try:
        import librosa

        suffix = f".{ext}" if ext else ".wav"
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        mono_np, orig_sr = librosa.load(tmp_path, sr=target_sr, mono=True)
        mono_np = np.nan_to_num(mono_np, nan=0.0, posinf=0.0, neginf=0.0).astype(
            np.float32, copy=False
        )
        peak = float(np.max(np.abs(mono_np))) if mono_np.size else 0.0
        if peak > 1.0:
            mono_np = mono_np / peak
        duration = float(mono_np.shape[0] / target_sr)
        return torch.from_numpy(mono_np), {
            "sampleRate": int(orig_sr),
            "channels": 1,
            "duration": round(duration, 3),
            "format": ext,
            "decoder": "librosa",
        }
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


class Model1SpeakerEngine:
    """Thread-safe singleton wrapping ECAPA-TDNN + Silero VAD on CPU."""

    THRESHOLD: float = THRESHOLD
    REQUIRED_MARGIN: float = REQUIRED_MARGIN

    _instance: Model1SpeakerEngine | None = None
    _instance_lock = threading.Lock()

    def __new__(cls, *args: Any, **kwargs: Any) -> Model1SpeakerEngine:
        with cls._instance_lock:
            if cls._instance is None:
                instance = super().__new__(cls)
                instance._initialized = False
                cls._instance = instance
        return cls._instance

    def __init__(
        self,
        profile_dir: Path | str | None = None,
        savedir: Path | str | None = None,
    ) -> None:
        if getattr(self, "_initialized", False):
            return
        self._initialized = True
        self.device = DEVICE
        self.profile_dir = Path(profile_dir) if profile_dir else DEFAULT_PROFILE_DIR
        self.savedir = Path(savedir) if savedir else DEFAULT_ECAPA_SAVEDIR
        self.profile_dir.mkdir(parents=True, exist_ok=True)
        self.savedir.mkdir(parents=True, exist_ok=True)

        self._model_lock = threading.Lock()
        self._infer_lock = threading.Lock()
        self._profile_lock = threading.RLock()

        self.classifier: Any = None
        self.vad_model: Any = None
        self.get_speech_timestamps: Any = None
        self.models_loaded: bool = False
        self.load_error: str | None = None

        self.profiles: dict[str, torch.Tensor] = {}
        self.reload_profiles()

    @classmethod
    def get_instance(cls) -> Model1SpeakerEngine:
        return cls()

    def ensure_loaded(self) -> None:
        """Load ECAPA-TDNN and Silero VAD once onto CPU if not already loaded."""
        if self.models_loaded:
            return
        with self._model_lock:
            if self.models_loaded:
                return
            try:
                logger.info("Loading Model 1 ECAPA-TDNN on %s...", self.device)
                from speechbrain.inference.speaker import EncoderClassifier
                from speechbrain.utils.fetching import LocalStrategy

                self.classifier = EncoderClassifier.from_hparams(
                    source="speechbrain/spkrec-ecapa-voxceleb",
                    savedir=str(self.savedir),
                    run_opts={"device": self.device},
                    local_strategy=LocalStrategy.COPY,
                )

                logger.info("Loading Silero VAD on %s...", self.device)
                self.vad_backend = "rms_fallback"
                self.vad_model = None
                self.get_speech_timestamps = None

                # Prefer ONNX Silero VAD (avoids torch.jit.load removal in torch>=2.16)
                for use_onnx in (True, False):
                    if not use_onnx and not hasattr(torch.jit, "load"):
                        continue
                    try:
                        vad_model, vad_utils = torch.hub.load(
                            repo_or_dir="snakers4/silero-vad",
                            model="silero_vad",
                            onnx=use_onnx,
                            trust_repo=True,
                        )
                        if hasattr(vad_model, "to"):
                            vad_model.to(self.device)
                        if hasattr(vad_model, "eval"):
                            vad_model.eval()
                        self.vad_model = vad_model
                        self.get_speech_timestamps = vad_utils[0]
                        self.vad_backend = "silero_onnx" if use_onnx else "silero_jit"
                        logger.info("Silero VAD loaded (%s).", self.vad_backend)
                        break
                    except Exception as vad_exc:
                        logger.warning(
                            "Silero VAD (onnx=%s) unavailable (%s).",
                            use_onnx,
                            vad_exc,
                        )

                if self.vad_model is None:
                    logger.info(
                        "Using fast numpy RMS-energy VAD fallback (zero torch.jit dependency)."
                    )

                self.models_loaded = True
                self.load_error = None
                logger.info(
                    "Model 1 loaded successfully on CPU (vad=%s, %d profiles in memory).",
                    self.vad_backend,
                    len(self.profiles),
                )
            except Exception as exc:
                self.load_error = str(exc)
                logger.exception("Failed to load Model 1 weights: %s", exc)
                raise

    def reload_profiles(self) -> list[str]:
        """Load all L2-normalized ``.pt`` speaker profiles into RAM."""
        loaded: dict[str, torch.Tensor] = {}
        if self.profile_dir.exists():
            for pt_path in sorted(self.profile_dir.glob("*.pt")):
                try:
                    raw = self._load_pt_tensor(pt_path)
                    vec = raw.float().squeeze()
                    if vec.ndim != 1:
                        vec = vec.reshape(-1)
                    vec = F.normalize(vec, p=2, dim=0).cpu()
                    loaded[pt_path.stem] = vec
                except Exception as exc:
                    logger.warning("Skipping invalid profile %s: %s", pt_path.name, exc)

        with self._profile_lock:
            self.profiles = loaded
        return sorted(loaded.keys())

    @staticmethod
    def _load_pt_tensor(pt_path: Path) -> torch.Tensor:
        try:
            obj = torch.load(str(pt_path), map_location="cpu", weights_only=True)
        except TypeError:
            obj = torch.load(str(pt_path), map_location="cpu")
        except Exception:
            obj = torch.load(str(pt_path), map_location="cpu", weights_only=False)

        if isinstance(obj, torch.Tensor):
            return obj
        if isinstance(obj, dict):
            for key in ("embedding", "tensor", "vector"):
                if key in obj and isinstance(obj[key], torch.Tensor):
                    return obj[key]
            for val in obj.values():
                if isinstance(val, torch.Tensor):
                    return val
        raise TypeError(f"Unsupported embedding object type: {type(obj).__name__}")

    def list_speakers(self) -> list[str]:
        with self._profile_lock:
            return sorted(self.profiles.keys())

    @staticmethod
    def _rms_energy_vad(waveform_1d: torch.Tensor) -> tuple[torch.Tensor, float]:
        """Fast numpy RMS-energy speech segmenter fallback (no torch.jit needed)."""
        full_duration = float(waveform_1d.numel() / TARGET_SAMPLE_RATE)
        y = waveform_1d.detach().cpu().numpy().astype(np.float32, copy=False)
        frame_len = int(0.03 * TARGET_SAMPLE_RATE)  # 30 ms frames
        hop_len = int(0.015 * TARGET_SAMPLE_RATE)   # 15 ms hop
        if y.size < frame_len:
            return waveform_1d, full_duration

        n_frames = 1 + (y.size - frame_len) // hop_len
        idx = np.arange(frame_len)[None, :] + np.arange(n_frames)[:, None] * hop_len
        frames = y[idx]
        rms = np.sqrt(np.mean(frames * frames, axis=1) + 1e-12)

        peak_rms = float(np.percentile(rms, 95)) if rms.size else 0.0
        noise_rms = float(np.percentile(rms, 20)) if rms.size else 0.0
        threshold = max(0.008, noise_rms * 2.2, peak_rms * 0.12)
        active = rms >= threshold

        # Small dilation (~60 ms) to keep natural speech tails/consonants
        if active.any():
            pad = 4
            kernel = np.ones(2 * pad + 1, dtype=np.int32)
            active = np.convolve(active.astype(np.int32), kernel, mode="same") > 0

        mask = np.zeros(y.size, dtype=bool)
        for i in np.flatnonzero(active):
            s = i * hop_len
            mask[s : min(y.size, s + frame_len)] = True

        speech_np = y[mask]
        speech_sec = float(speech_np.size / TARGET_SAMPLE_RATE)
        if speech_sec >= MIN_VAD_SPEECH_SEC:
            return torch.from_numpy(speech_np.copy()), speech_sec
        return waveform_1d, speech_sec

    def _apply_vad(self, waveform_1d: torch.Tensor) -> tuple[torch.Tensor, float]:
        """Filter to speech segments (>=1.0s) via Silero VAD or RMS-energy fallback.

        Returns ``(selected_audio, detected_speech_sec)`` where
        ``detected_speech_sec`` is the true speech duration found (not the
        full clip length) so callers can reject room-noise/silence (< 0.8s).
        """
        if waveform_1d.numel() == 0:
            return waveform_1d, 0.0

        if self.vad_model is None or self.get_speech_timestamps is None:
            return self._rms_energy_vad(waveform_1d)

        try:
            with torch.no_grad():
                timestamps = self.get_speech_timestamps(
                    waveform_1d.cpu(),
                    self.vad_model,
                    sampling_rate=TARGET_SAMPLE_RATE,
                    return_seconds=True,
                )
            if not timestamps:
                return waveform_1d, 0.0

            chunks: list[torch.Tensor] = []
            for seg in timestamps:
                start = max(0, int(seg["start"] * TARGET_SAMPLE_RATE))
                end = min(waveform_1d.numel(), int(seg["end"] * TARGET_SAMPLE_RATE))
                if end > start:
                    chunks.append(waveform_1d[start:end])

            if not chunks:
                return waveform_1d, 0.0

            speech = torch.cat(chunks, dim=0)
            speech_sec = float(speech.numel() / TARGET_SAMPLE_RATE)
            if speech_sec >= MIN_VAD_SPEECH_SEC:
                return speech, speech_sec

            logger.info(
                "Only %.2fs speech detected (< %.2fs).",
                speech_sec,
                MIN_VAD_SPEECH_SEC,
            )
            return waveform_1d, speech_sec
        except Exception as exc:
            logger.warning("Silero VAD failed (%s); using RMS-energy fallback.", exc)
            return self._rms_energy_vad(waveform_1d)

    def _extract_embedding(self, waveform_1d: torch.Tensor) -> torch.Tensor:
        """Run VAD + ECAPA-TDNN and return a 192-dim L2-normalized CPU tensor."""
        self.ensure_loaded()
        if waveform_1d.numel() == 0:
            raise InsufficientSpeechError(
                "Not enough speech detected — speak closer to the mic and try again."
            )

        with self._infer_lock:
            speech_audio, speech_sec = self._apply_vad(waveform_1d)
            if speech_sec < HALL_NOISE_MIN_SPEECH_SEC:
                raise InsufficientSpeechError(
                    "Not enough speech detected — speak closer to the mic and try again."
                )
            if speech_audio.numel() < 1600:
                speech_audio = waveform_1d
            if speech_audio.numel() < 1600:
                speech_audio = F.pad(speech_audio, (0, 1600 - speech_audio.numel()))

            ecapa_input = speech_audio.unsqueeze(0).to(self.device)
            with torch.no_grad():
                embedding = self.classifier.encode_batch(ecapa_input)
            vec = embedding.float().squeeze().reshape(-1)
            return F.normalize(vec, p=2, dim=0).cpu()

    def identify(self, audio_bytes: bytes, filename: str = "audio.wav") -> dict[str, Any]:
        """Identify the speaker from raw audio bytes using in-memory profiles."""
        waveform_1d, _meta = decode_audio_bytes(audio_bytes, filename=filename)
        live_embedding = self._extract_embedding(waveform_1d)

        with self._profile_lock:
            profiles_snapshot = dict(self.profiles)

        if not profiles_snapshot:
            return {
                "success": True,
                "speaker": "Unknown",
                "similarity": 0.0,
                "margin": 0.0,
                "decision": "UNKNOWN",
                "scores": {},
            }

        raw_scores: dict[str, float] = {}
        for name, profile_vec in profiles_snapshot.items():
            sim = float(
                F.cosine_similarity(
                    live_embedding.unsqueeze(0),
                    profile_vec.unsqueeze(0),
                ).item()
            )
            raw_scores[name] = sim

        ranked = sorted(raw_scores.items(), key=lambda item: item[1], reverse=True)
        best_name, best_raw = ranked[0]
        second_raw = ranked[1][1] if len(ranked) > 1 else 0.0
        margin = max(0.0, float(best_raw - second_raw)) if best_raw >= second_raw else float(best_raw - second_raw)

        clamped_scores = {
            name: round(max(0.0, min(1.0, score)), 4)
            for name, score in ranked
        }
        best_sim = round(max(0.0, min(1.0, best_raw)), 4)
        margin_rounded = round(float(best_raw - second_raw), 4)

        if best_raw >= self.THRESHOLD and (best_raw - second_raw) >= self.REQUIRED_MARGIN:
            decision = "VERIFIED"
            speaker = best_name
        elif best_raw >= self.THRESHOLD or best_raw >= (self.THRESHOLD - 0.10):
            decision = "UNCERTAIN"
            speaker = "Unknown"
        else:
            decision = "UNKNOWN"
            speaker = "Unknown"

        return {
            "success": True,
            "speaker": speaker,
            "similarity": best_sim,
            "margin": margin_rounded,
            "decision": decision,
            "scores": clamped_scores,
            "best_match": best_name,
            "threshold": self.THRESHOLD,
            "required_margin": self.REQUIRED_MARGIN,
        }

    def enroll_speaker(
        self,
        speaker_name: str,
        audio_bytes_list: list[bytes],
        filenames: list[str] | None = None,
    ) -> dict[str, Any]:
        """Enroll a speaker from 1+ clips into a single L2-normalized centroid."""
        if not audio_bytes_list:
            raise ValueError("At least one audio clip is required for enrollment.")

        safe_name = _sanitize_speaker_name(speaker_name)
        embeddings: list[torch.Tensor] = []
        total_duration = 0.0

        for idx, clip_bytes in enumerate(audio_bytes_list):
            fname = (
                filenames[idx]
                if filenames and idx < len(filenames)
                else f"enroll_{idx}.wav"
            )
            waveform_1d, meta = decode_audio_bytes(clip_bytes, filename=fname)
            total_duration += float(meta.get("duration", 0.0))
            emb = self._extract_embedding(waveform_1d)
            embeddings.append(emb)

        centroid = torch.stack(embeddings, dim=0).mean(dim=0)
        centroid = F.normalize(centroid, p=2, dim=0).cpu()

        out_path = self.profile_dir / f"{safe_name}.pt"
        tmp_path = out_path.with_suffix(".pt.tmp")
        torch.save(centroid, str(tmp_path))
        os.replace(str(tmp_path), str(out_path))

        enrolled = self.reload_profiles()
        return {
            "success": True,
            "speaker": safe_name,
            "clips_processed": len(embeddings),
            "total_duration": round(total_duration, 2),
            "embedding_dim": int(centroid.numel()),
            "embedding_path": str(out_path),
            "enrolled_speakers": enrolled,
        }

    def delete_speaker(self, speaker_name: str) -> dict[str, Any]:
        """Delete a speaker's ``.pt`` voiceprint from disk and reload memory."""
        safe_name = _sanitize_speaker_name(speaker_name)
        target_lower = safe_name.lower()
        deleted_name: str | None = None

        if self.profile_dir.exists():
            for pt_path in list(self.profile_dir.glob("*.pt")):
                if pt_path.stem.lower() == target_lower:
                    deleted_name = pt_path.stem
                    os.remove(str(pt_path))
                    break

        enrolled = self.reload_profiles()
        return {
            "deleted": deleted_name is not None,
            "speaker": deleted_name or safe_name,
            "enrolled_speakers": enrolled,
        }
