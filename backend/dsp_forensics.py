"""Real Python acoustic forensics, explainability, and Model 2 RF scoring.

Extracts all ``AudioFeatures`` and 6 ``DetectionIndicator`` objects matching
``frontend/src/types/index.ts``, plus a fixed-length numeric feature vector
(65 dimensions) for the 400-tree Random Forest (``backend/model2_rf.pkl``).
"""

from __future__ import annotations

import logging
import math
import threading
import time
from pathlib import Path
from typing import Any

import joblib
import librosa
import numpy as np
from scipy.signal import medfilt

from backend.model1_engine import TARGET_SAMPLE_RATE, decode_audio_bytes

logger = logging.getLogger(__name__)

MODEL2_RF_PATH = Path(__file__).resolve().parent / "model2_rf.pkl"
N_WAVEFORM_POINTS = 120
N_MEL_BINS = 24
N_MEL_FRAMES = 48
N_TIMELINE_POINTS = 24
N_MFCC = 13

# Shared windowing parameters for both Model 2 RF training and inference
SPLIT_THRESHOLD_SEC = 4.5
WINDOW_SEC = 3.5
HOP_SEC = 2.0
MIN_TAIL_SEC = 1.5


def split_waveform_windows(
    y: np.ndarray,
    sr: int = TARGET_SAMPLE_RATE,
    split_threshold_sec: float = SPLIT_THRESHOLD_SEC,
    window_sec: float = WINDOW_SEC,
    hop_sec: float = HOP_SEC,
) -> list[np.ndarray]:
    """Split clips > 4.5s into overlapping 3.5s windows (hop 2.0s); keep shorter clips intact."""
    n_samples = int(y.shape[0])
    if n_samples == 0:
        return []
    duration = n_samples / float(sr)
    if duration <= split_threshold_sec:
        return [y]

    win_samples = int(round(window_sec * sr))
    hop_samples = int(round(hop_sec * sr))
    min_tail_samples = int(round(MIN_TAIL_SEC * sr))

    windows: list[np.ndarray] = []
    start = 0
    while start + win_samples <= n_samples:
        windows.append(y[start : start + win_samples])
        start += hop_samples

    remainder = n_samples - (start - hop_samples + win_samples if windows else 0)
    if remainder >= min_tail_samples and n_samples >= win_samples:
        windows.append(y[n_samples - win_samples : n_samples])
    elif not windows:
        windows.append(y)

    return windows

_rf_lock = threading.Lock()
_rf_loaded = False
_rf_model: Any = None


def _get_rf_model() -> Any:
    """Load ``backend/model2_rf.pkl`` once into memory if present."""
    global _rf_loaded, _rf_model
    if _rf_loaded:
        return _rf_model
    with _rf_lock:
        if _rf_loaded:
            return _rf_model
        if MODEL2_RF_PATH.exists():
            try:
                _rf_model = joblib.load(str(MODEL2_RF_PATH))
                logger.info("Loaded Model 2 Random Forest from %s", MODEL2_RF_PATH)
            except Exception as exc:
                logger.warning("Failed to load %s: %s", MODEL2_RF_PATH, exc)
                _rf_model = None
        _rf_loaded = True
        return _rf_model


def reload_rf_model() -> bool:
    """Force reload of ``backend/model2_rf.pkl`` into memory (hot-reload)."""
    global _rf_loaded, _rf_model
    with _rf_lock:
        _rf_model = None
        _rf_loaded = False
        if MODEL2_RF_PATH.exists():
            try:
                _rf_model = joblib.load(str(MODEL2_RF_PATH))
                logger.info("Hot-reloaded Model 2 Random Forest from %s", MODEL2_RF_PATH)
            except Exception as exc:
                logger.warning("Failed to reload %s: %s", MODEL2_RF_PATH, exc)
                _rf_model = None
        _rf_loaded = True
        return _rf_model is not None


def is_model2_rf_loaded() -> bool:
    """Return True if ``backend/model2_rf.pkl`` exists and loaded cleanly."""
    return _get_rf_model() is not None


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        f = float(val)
        return f if math.isfinite(f) else default
    except Exception:
        return default


def _resample_1d(arr: np.ndarray, target_len: int) -> np.ndarray:
    if arr.size == 0:
        return np.zeros(target_len, dtype=np.float32)
    if arr.size == 1:
        return np.full(target_len, float(arr[0]), dtype=np.float32)
    x_old = np.linspace(0.0, 1.0, num=arr.size)
    x_new = np.linspace(0.0, 1.0, num=target_len)
    return np.interp(x_new, x_old, arr).astype(np.float32)


def _compute_waveform(y: np.ndarray, n_points: int = N_WAVEFORM_POINTS) -> list[float]:
    if y.size == 0:
        return [0.0] * n_points
    # Bucket peaks preserving sign so oscillograms look crisp
    if y.size < n_points:
        pts = _resample_1d(y, n_points)
    else:
        chunks = np.array_split(y, n_points)
        pts = np.array(
            [float(c[np.argmax(np.abs(c))]) if c.size else 0.0 for c in chunks],
            dtype=np.float32,
        )
    peak = float(np.max(np.abs(pts))) if pts.size else 0.0
    if peak > 1e-6:
        pts = pts / peak
    pts = np.clip(pts, -1.0, 1.0)
    return [round(float(v), 4) for v in pts]


def _compute_mel_spectrogram(
    y: np.ndarray,
    sr: int,
    n_mels: int = N_MEL_BINS,
    n_frames: int = N_MEL_FRAMES,
) -> list[list[float]]:
    if y.size < 64:
        return [[0.0] * n_frames for _ in range(n_mels)]
    n_fft = min(1024, max(256, 1 << (int(y.size) - 1).bit_length()))
    n_fft = min(n_fft, 1024)
    hop_length = max(128, n_fft // 4)
    mel = librosa.feature.melspectrogram(
        y=y,
        sr=sr,
        n_fft=n_fft,
        hop_length=hop_length,
        n_mels=n_mels,
        power=2.0,
    )
    mel_db = librosa.power_to_db(mel + 1e-10, ref=np.max)
    # Map [-80, 0] dB -> [0, 1]
    mel_norm = np.clip((mel_db + 80.0) / 80.0, 0.0, 1.0)

    # Resize time axis to exact n_frames
    out = np.zeros((n_mels, n_frames), dtype=np.float32)
    x_old = np.linspace(0.0, 1.0, num=mel_norm.shape[1])
    x_new = np.linspace(0.0, 1.0, num=n_frames)
    for b in range(n_mels):
        out[b] = np.interp(x_new, x_old, mel_norm[b])
    return [[round(float(v), 4) for v in row] for row in out]


def _compute_pitch_and_jitter(y: np.ndarray, sr: int) -> tuple[dict[str, Any], np.ndarray]:
    """Estimate F0 contour and relative pitch jitter (%) using librosa.yin."""
    if y.size < 1024:
        return {
            "mean": 0.0,
            "min": 0.0,
            "max": 0.0,
            "jitter": 0.0,
            "isVoiced": False,
        }, np.zeros(1, dtype=np.float32)

    frame_length = min(2048, max(512, y.size // 2))
    hop_length = max(160, sr // 100)  # ~10 ms hop
    try:
        f0 = librosa.yin(
            y,
            fmin=65.0,
            fmax=450.0,
            sr=sr,
            frame_length=frame_length,
            hop_length=hop_length,
        )
    except Exception:
        f0 = np.zeros(max(1, y.size // hop_length), dtype=np.float32)

    rms = librosa.feature.rms(y=y, frame_length=min(frame_length, y.size), hop_length=hop_length)[0]
    min_len = min(f0.size, rms.size)
    f0 = np.nan_to_num(f0[:min_len], nan=0.0, posinf=0.0, neginf=0.0)
    rms = rms[:min_len]

    rms_thresh = max(0.005, float(np.percentile(rms, 35)) if rms.size else 0.005)
    voiced_mask = (rms >= rms_thresh) & (f0 >= 70.0) & (f0 <= 420.0)
    voiced_f0 = f0[voiced_mask]

    if voiced_f0.size < 3:
        return {
            "mean": 0.0,
            "min": 0.0,
            "max": 0.0,
            "jitter": 0.0,
            "isVoiced": False,
        }, f0

    # Light median smoothing suppresses single-frame octave glitches
    if voiced_f0.size >= 5:
        voiced_f0_smooth = medfilt(voiced_f0, kernel_size=3)
    else:
        voiced_f0_smooth = voiced_f0

    f0_mean = float(np.mean(voiced_f0_smooth))
    f0_min = float(np.min(voiced_f0_smooth))
    f0_max = float(np.max(voiced_f0_smooth))

    # Relative period jitter: mean(|T_i - T_{i-1}|) / mean(T) * 100
    periods = 1.0 / np.maximum(voiced_f0_smooth, 1e-6)
    jitter_pct = 0.0
    if periods.size >= 2:
        diffs = np.abs(np.diff(periods))
        # Reject jump artifacts (>35% instantaneous period jump = octave hop/pause)
        valid_diffs = diffs[diffs < 0.35 * float(np.mean(periods))]
        if valid_diffs.size > 0:
            jitter_pct = float(np.mean(valid_diffs) / np.mean(periods)) * 100.0

    jitter_pct = max(0.0, min(15.0, jitter_pct))
    return {
        "mean": round(f0_mean, 2),
        "min": round(f0_min, 2),
        "max": round(f0_max, 2),
        "jitter": round(jitter_pct, 3),
        "isVoiced": True,
    }, f0


def _compute_phase_consistency(y: np.ndarray, n_fft: int = 512, hop_length: int = 256) -> float:
    """Measure STFT instantaneous-frequency phase coherence on a 0..100 scale.

    Natural speech maintains smooth local phase progression within voiced
    harmonics; neural vocoders and phase-reconstruction artifacts reduce
    inter-frame circular phase coherence.
    """
    if y.size < n_fft:
        return 75.0
    stft = librosa.stft(y, n_fft=n_fft, hop_length=hop_length)
    mag = np.abs(stft)
    phase = np.angle(stft)
    if phase.shape[1] < 3:
        return 75.0

    # Second-order temporal phase difference (instantaneous frequency drift)
    dphi = np.diff(phase, axis=1)
    ddphi = np.diff(dphi, axis=1)

    # Weight by acoustic energy so silence bins do not dominate
    weights = np.minimum(mag[:, 2:], mag[:, 1:-1])
    total_w = float(np.sum(weights))
    if total_w <= 1e-9:
        return 75.0

    # Resultant vector length R in [0, 1] per frame, energy-weighted
    coherence_cos = np.cos(ddphi)
    mean_coherence = float(np.sum(coherence_cos * weights) / total_w)
    # Map typical speech coherence [-0.2, 0.85] -> [0, 100]
    score = (mean_coherence + 0.15) / 0.90 * 100.0
    return round(float(np.clip(score, 0.0, 100.0)), 2)


def _build_indicators(
    centroid: float,
    bandwidth: float,
    jitter_pct: float,
    zcr: float,
    phase_score: float,
    flatness: float,
    is_voiced: bool,
) -> list[dict[str, Any]]:
    """Construct the exact 6 ``DetectionIndicator`` entries for the frontend."""
    zcr_pct = zcr * 100.0

    # 1. Spectral Centroid (normal 1200–2400 Hz)
    c_anom = centroid < 1200.0 or centroid > 2400.0
    c_sev = "high" if (centroid < 850.0 or centroid > 3100.0) else ("medium" if c_anom else "low")
    ind_centroid = {
        "id": "ind-spectral-centroid",
        "name": "Spectral Centroid",
        "category": "spectral",
        "detected": bool(c_anom),
        "severity": c_sev,
        "description": (
            f"Spectral energy center ({centroid:.0f} Hz) lies outside the typical organic speech band (1200–2400 Hz), suggesting vocoder brightness shift or bandwidth filtering."
            if c_anom
            else f"Spectral energy center ({centroid:.0f} Hz) falls cleanly within natural human speech balance."
        ),
        "metricValue": f"{centroid:.0f} Hz",
        "normalThreshold": "1200–2400 Hz",
    }

    # 2. Spectral Bandwidth (normal 800–1800 Hz)
    b_anom = bandwidth < 800.0 or bandwidth > 1800.0
    b_sev = "high" if (bandwidth < 550.0 or bandwidth > 2400.0) else ("medium" if b_anom else "low")
    ind_bandwidth = {
        "id": "ind-spectral-bandwidth",
        "name": "Spectral Bandwidth",
        "category": "spectral",
        "detected": bool(b_anom),
        "severity": b_sev,
        "description": (
            f"Harmonic spread ({bandwidth:.0f} Hz) deviates from natural vocal tract bandwidth (800–1800 Hz), consistent with neural upsampling or aggressive codec truncation."
            if b_anom
            else f"Harmonic bandwidth spread ({bandwidth:.0f} Hz) matches expected human vocal formants."
        ),
        "metricValue": f"{bandwidth:.0f} Hz",
        "normalThreshold": "800–1800 Hz",
    }

    # 3. Pitch (F0) Jitter (normal 0.8%–3.5%)
    j_anom = is_voiced and (jitter_pct < 0.8 or jitter_pct > 3.5)
    j_sev = (
        "high"
        if (is_voiced and (jitter_pct < 0.35 or jitter_pct > 5.5))
        else ("medium" if j_anom else "low")
    )
    ind_jitter = {
        "id": "ind-pitch-jitter",
        "name": "Pitch (F0) Jitter",
        "category": "prosody",
        "detected": bool(j_anom),
        "severity": j_sev,
        "description": (
            (
                f"Micro-pitch perturbation ({jitter_pct:.2f}%) is unusually flat, a hallmark of TTS/neural voice clone pitch smoothing."
                if jitter_pct < 0.8
                else f"Excessive pitch perturbation ({jitter_pct:.2f}%) suggests prosody instability or splice artifacts."
            )
            if j_anom
            else (
                f"Natural vocal-fold pitch jitter ({jitter_pct:.2f}%) confirms organic micro-prosody."
                if is_voiced
                else "Insufficient voiced frames for reliable jitter anomaly flagging."
            )
        ),
        "metricValue": f"{jitter_pct:.2f}%",
        "normalThreshold": "0.8%–3.5%",
    }

    # 4. Zero-Crossing Rate (normal 4.0%–14.0%)
    z_anom = zcr_pct < 4.0 or zcr_pct > 14.0
    z_sev = "high" if (zcr_pct < 2.2 or zcr_pct > 20.0) else ("medium" if z_anom else "low")
    ind_zcr = {
        "id": "ind-zero-crossing-rate",
        "name": "Zero-Crossing Rate",
        "category": "temporal",
        "detected": bool(z_anom),
        "severity": z_sev,
        "description": (
            f"Temporal zero-crossing rate ({zcr_pct:.1f}%) deviates from normal conversational fricative/voicing cadence (4.0%–14.0%)."
            if z_anom
            else f"Temporal zero-crossing rate ({zcr_pct:.1f}%) matches natural phoneme transitions."
        ),
        "metricValue": f"{zcr_pct:.1f}%",
        "normalThreshold": "4.0%–14.0%",
    }

    # 5. Phase Coherence (normal >70/100)
    p_anom = phase_score < 70.0
    p_sev = "high" if phase_score < 45.0 else ("medium" if p_anom else "low")
    ind_phase = {
        "id": "ind-phase-coherence",
        "name": "Phase Coherence",
        "category": "vocoder",
        "detected": bool(p_anom),
        "severity": p_sev,
        "description": (
            f"Inter-frame phase coherence ({phase_score:.1f}/100) is below organic baseline (>70/100), indicating potential neural vocoder phase reconstruction artifacts."
            if p_anom
            else f"Inter-frame harmonic phase coherence ({phase_score:.1f}/100) aligns with natural continuous vocal production."
        ),
        "metricValue": f"{phase_score:.1f}/100",
        "normalThreshold": ">70/100",
    }

    # 6. Spectral Flatness (normal 0.04–0.35)
    f_anom = flatness < 0.04 or flatness > 0.35
    f_sev = "high" if (flatness < 0.015 or flatness > 0.50) else ("medium" if f_anom else "low")
    ind_flatness = {
        "id": "ind-spectral-flatness",
        "name": "Spectral Flatness",
        "category": "compression",
        "detected": bool(f_anom),
        "severity": f_sev,
        "description": (
            (
                f"Overly tonal spectrum (flatness {flatness:.3f}) suggests synthetic harmonic smoothing or aggressive denoising."
                if flatness < 0.04
                else f"Elevated noise-like spectral flatness ({flatness:.3f}) suggests heavy compression artifacts or synthetic noise floor."
            )
            if f_anom
            else f"Spectral flatness ({flatness:.3f}) reflects realistic balance between voiced harmonics and unvoiced breath noise."
        ),
        "metricValue": f"{flatness:.3f}",
        "normalThreshold": "0.04–0.35",
    }

    return [
        ind_centroid,
        ind_bandwidth,
        ind_jitter,
        ind_zcr,
        ind_phase,
        ind_flatness,
    ]


def _heuristic_synthetic_score(indicators: list[dict[str, Any]]) -> float:
    """Deterministic acoustic heuristic (0..100) when Model 2 RF is untrained."""
    weights = {
        "ind-phase-coherence": 26.0,
        "ind-pitch-jitter": 22.0,
        "ind-spectral-centroid": 16.0,
        "ind-spectral-bandwidth": 14.0,
        "ind-spectral-flatness": 12.0,
        "ind-zero-crossing-rate": 10.0,
    }
    score = 10.0  # low baseline for nominal organic audio
    for ind in indicators:
        w = weights.get(ind["id"], 10.0)
        if not ind["detected"]:
            continue
        if ind["severity"] == "high":
            score += w * 0.90
        elif ind["severity"] == "medium":
            score += w * 0.52
        else:
            score += w * 0.20
    return round(float(np.clip(score, 2.0, 98.0)), 1)


def compute_acoustic_bundle(y: np.ndarray, sr: int = TARGET_SAMPLE_RATE) -> dict[str, Any]:
    """Extract acoustic arrays, summary stats, and the exact 65-dim feature vector.

    Shared by both ``extract_dsp_forensics()`` (inference) and
    ``backend/train_rf_model.py`` (training) so feature computation never drifts.
    """
    y_f = np.nan_to_num(
        np.asarray(y, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0
    )
    if y_f.size < 512:
        y_proc = np.pad(y_f, (0, 512 - y_f.size), mode="constant")
    else:
        y_proc = y_f

    hop_length = 256
    n_fft = 1024 if y_proc.size >= 1024 else 512

    centroid_arr = librosa.feature.spectral_centroid(y=y_proc, sr=sr, n_fft=n_fft, hop_length=hop_length)[0]
    bandwidth_arr = librosa.feature.spectral_bandwidth(y=y_proc, sr=sr, n_fft=n_fft, hop_length=hop_length)[0]
    rolloff_arr = librosa.feature.spectral_rolloff(
        y=y_proc, sr=sr, n_fft=n_fft, hop_length=hop_length, roll_percent=0.85
    )[0]
    flatness_arr = librosa.feature.spectral_flatness(y=y_proc, n_fft=n_fft, hop_length=hop_length)[0]
    zcr_arr = librosa.feature.zero_crossing_rate(y=y_proc, frame_length=min(1024, y_proc.size), hop_length=hop_length)[0]
    rms_arr = librosa.feature.rms(y=y_proc, frame_length=min(1024, y_proc.size), hop_length=hop_length)[0]

    mfcc = librosa.feature.mfcc(y=y_proc, sr=sr, n_mfcc=N_MFCC, n_fft=n_fft, hop_length=hop_length)
    delta_width = min(9, mfcc.shape[1] if mfcc.shape[1] % 2 == 1 else max(3, mfcc.shape[1] - 1))
    if mfcc.shape[1] >= 3:
        delta_mfcc = librosa.feature.delta(mfcc, width=delta_width, order=1)
        delta2_mfcc = librosa.feature.delta(mfcc, width=delta_width, order=2)
    else:
        delta_mfcc = np.zeros_like(mfcc)
        delta2_mfcc = np.zeros_like(mfcc)

    try:
        contrast = librosa.feature.spectral_contrast(
            y=y_proc, sr=sr, n_fft=n_fft, hop_length=hop_length, n_bands=6
        )
        contrast_mean = np.mean(contrast, axis=1)
        contrast_std = np.std(contrast, axis=1)
    except Exception:
        contrast_mean = np.zeros(7, dtype=np.float64)
        contrast_std = np.zeros(7, dtype=np.float64)

    pitch_f0, f0_arr = _compute_pitch_and_jitter(y_proc, sr)
    phase_score = _compute_phase_consistency(y_proc, n_fft=min(512, n_fft), hop_length=hop_length)

    centroid_mean = _safe_float(np.mean(centroid_arr))
    bandwidth_mean = _safe_float(np.mean(bandwidth_arr))
    bandwidth_std = _safe_float(np.std(bandwidth_arr))
    rolloff_mean = _safe_float(np.mean(rolloff_arr))
    rolloff_std = _safe_float(np.std(rolloff_arr))
    flatness_mean = _safe_float(np.mean(flatness_arr))
    flatness_std = _safe_float(np.std(flatness_arr))
    zcr_mean = _safe_float(np.mean(zcr_arr))
    zcr_std = _safe_float(np.std(zcr_arr))
    rms_mean = _safe_float(np.mean(rms_arr))
    rms_std = _safe_float(np.std(rms_arr))

    # Keep mfcc_mean for frontend speaker profile visualization only (NOT in RF vector)
    mfcc_mean = np.mean(mfcc, axis=1)
    mfcc_std = np.std(mfcc, axis=1)
    dmfcc_mean = np.mean(delta_mfcc, axis=1)
    dmfcc_std = np.std(delta_mfcc, axis=1)
    d2mfcc_std = np.std(delta2_mfcc, axis=1)

    # Speaker-invariant 76-dim synthesis/vocoder feature vector
    # (excludes static pitch_f0.mean/min/max and raw mfcc_mean timbre shortcuts)
    feature_vector = np.concatenate(
        [
            mfcc_std,       # 13
            dmfcc_mean,     # 13
            dmfcc_std,      # 13
            d2mfcc_std,     # 13
            contrast_mean,  #  7
            contrast_std,   #  7
            np.array(
                [
                    flatness_mean,
                    flatness_std,
                    bandwidth_mean,
                    bandwidth_std,
                    rolloff_std,
                    zcr_mean,
                    zcr_std,
                    rms_std,
                    pitch_f0["jitter"],
                    phase_score,
                ],
                dtype=np.float64,
            ),  # 10 -> total 76
        ]
    )
    feature_vector = np.nan_to_num(feature_vector, nan=0.0, posinf=0.0, neginf=0.0)

    return {
        "y_proc": y_proc,
        "centroid_arr": centroid_arr,
        "flatness_arr": flatness_arr,
        "rms_arr": rms_arr,
        "f0_arr": f0_arr,
        "mfcc_mean": mfcc_mean,
        "pitch_f0": pitch_f0,
        "phase_score": phase_score,
        "centroid_mean": centroid_mean,
        "bandwidth_mean": bandwidth_mean,
        "rolloff_mean": rolloff_mean,
        "flatness_mean": flatness_mean,
        "zcr_mean": zcr_mean,
        "rms_mean": rms_mean,
        "feature_vector": feature_vector,
    }


def extract_feature_vector(y: np.ndarray, sr: int = TARGET_SAMPLE_RATE) -> np.ndarray:
    """Return the exact 76-dim speaker-invariant feature vector used by Model 2 RF."""
    return compute_acoustic_bundle(y, sr=sr)["feature_vector"]


def extract_dsp_forensics(audio_bytes: bytes, filename: str = "audio.wav") -> dict[str, Any]:
    """Run complete acoustic forensics + deepfake scoring on raw audio bytes."""
    t0 = time.perf_counter()
    waveform_t, meta = decode_audio_bytes(audio_bytes, filename=filename, target_sr=TARGET_SAMPLE_RATE)
    y = waveform_t.numpy().astype(np.float32, copy=False)
    sr = TARGET_SAMPLE_RATE
    duration = float(y.size / sr) if sr > 0 else 0.0

    bundle = compute_acoustic_bundle(y, sr=sr)
    y_proc = bundle["y_proc"]
    centroid_arr = bundle["centroid_arr"]
    flatness_arr = bundle["flatness_arr"]
    rms_arr = bundle["rms_arr"]
    f0_arr = bundle["f0_arr"]
    mfcc_mean = bundle["mfcc_mean"]
    pitch_f0 = bundle["pitch_f0"]
    phase_score = bundle["phase_score"]
    centroid_mean = bundle["centroid_mean"]
    bandwidth_mean = bundle["bandwidth_mean"]
    rolloff_mean = bundle["rolloff_mean"]
    flatness_mean = bundle["flatness_mean"]
    zcr_mean = bundle["zcr_mean"]
    rms_mean = bundle["rms_mean"]
    feature_vector = bundle["feature_vector"]

    indicators = _build_indicators(
        centroid=centroid_mean,
        bandwidth=bandwidth_mean,
        jitter_pct=pitch_f0["jitter"],
        zcr=zcr_mean,
        phase_score=phase_score,
        flatness=flatness_mean,
        is_voiced=pitch_f0["isVoiced"],
    )

    heuristic_prob = _heuristic_synthetic_score(indicators)
    rf_model = _get_rf_model()
    rf_prob: float | None = None
    if rf_model is not None:
        try:
            # Match training windowing on clips > 4.5s (3.5s window, 2.0s hop)
            windows = split_waveform_windows(y, sr=sr) if duration > SPLIT_THRESHOLD_SEC else []
            if len(windows) > 1:
                vec_2d = np.vstack([extract_feature_vector(w, sr=sr) for w in windows])
            else:
                vec_2d = feature_vector.reshape(1, -1)

            if hasattr(rf_model, "predict_proba"):
                probs_all = rf_model.predict_proba(vec_2d)
                rf_prob = float(np.clip(np.mean(probs_all[:, -1]) * 100.0, 0.0, 100.0))
            else:
                preds_all = np.asarray(rf_model.predict(vec_2d), dtype=np.float64)
                rf_prob = float(np.clip(np.mean(preds_all) * 100.0, 0.0, 100.0))
            synthetic_prob = round(rf_prob, 1)
            engine_name = "Model2-RandomForest-400 + DSP Forensics"
            engine_version = "2.0.0-rf"
            is_demo = False
            mode = "EXTERNAL_API"
            disclaimer = (
                "Scored by the trained 400-tree Random Forest on 65 acoustic DSP features "
                "with explainable spectral, prosodic, and phase coherence telemetry."
            )
        except Exception as exc:
            logger.warning("Model 2 RF inference failed (%s); falling back to heuristic.", exc)
            synthetic_prob = heuristic_prob
            engine_name = "DSP Acoustic Heuristic Forensics (RF fallback)"
            engine_version = "2.0.0-dsp"
            is_demo = False
            mode = "PROTOTYPE_DSP"
            disclaimer = (
                "Deterministic acoustic heuristic computed from 6 forensic indicators; "
                "Model 2 Random Forest inference fell back due to an error."
            )
    else:
        synthetic_prob = heuristic_prob
        engine_name = "DSP Acoustic Heuristic Forensics (Model 2 RF untrained)"
        engine_version = "2.0.0-dsp"
        is_demo = False
        mode = "PROTOTYPE_DSP"
        disclaimer = (
            "Model 2 Random Forest (backend/model2_rf.pkl) is not yet trained. "
            "Score is derived deterministically from the 6 real DSP forensic indicators."
        )

    # Confidence scales with audio duration and voiced speech clarity
    duration_conf = min(1.0, duration / 3.0)
    voiced_bonus = 0.12 if pitch_f0["isVoiced"] else -0.10
    confidence = int(np.clip(round(62 + duration_conf * 26 + voiced_bonus * 100), 45, 96))

    authenticity_score = round(max(0.0, min(100.0, 100.0 - synthetic_prob)), 1)
    anomaly_flags = [
        f"{ind['name']}: {ind['metricValue']} (normal {ind['normalThreshold']})"
        for ind in indicators
        if ind["detected"]
    ]

    # Timeline points (energy, pitch, spectralCentroid, syntheticRisk)
    n_pts = min(N_TIMELINE_POINTS, max(6, int(max(1.0, duration) * 4)))
    e_res = _resample_1d(rms_arr, n_pts)
    p_res = _resample_1d(f0_arr, n_pts)
    c_res = _resample_1d(centroid_arr, n_pts)
    fl_res = _resample_1d(flatness_arr, n_pts)

    timeline_points: list[dict[str, float]] = []
    for i in range(n_pts):
        t_sec = (i / max(1, n_pts - 1)) * duration
        local_dev = 0.0
        if c_res[i] < 1200.0 or c_res[i] > 2400.0:
            local_dev += 10.0
        if fl_res[i] < 0.04 or fl_res[i] > 0.35:
            local_dev += 8.0
        local_risk = float(np.clip(synthetic_prob * 0.75 + local_dev, 0.0, 100.0))
        timeline_points.append(
            {
                "time": round(t_sec, 2),
                "energy": round(float(np.clip(e_res[i], 0.0, 1.0)), 4),
                "pitch": round(float(max(0.0, p_res[i])), 1),
                "spectralCentroid": round(float(max(0.0, c_res[i])), 1),
                "syntheticRisk": round(local_risk, 1),
            }
        )

    inference_ms = round((time.perf_counter() - t0) * 1000.0, 1)

    features = {
        "waveform": _compute_waveform(y),
        "melSpectrogram": _compute_mel_spectrogram(y_proc, sr),
        "spectralCentroid": round(centroid_mean, 1),
        "spectralBandwidth": round(bandwidth_mean, 1),
        "zeroCrossingRate": round(zcr_mean, 4),
        "pitchF0": pitch_f0,
        "energyRMS": round(rms_mean, 4),
        "spectralFlatness": round(flatness_mean, 4),
        "highFreqRolloff": round(rolloff_mean, 1),
        "phaseConsistencyScore": phase_score,
        "timelinePoints": timeline_points,
    }

    deepfake_result = {
        "mode": mode,
        "syntheticProbability": synthetic_prob,
        "authenticityScore": authenticity_score,
        "confidence": confidence,
        "indicators": indicators,
        "anomalyFlags": anomaly_flags,
        "modelInfo": {
            "engineName": engine_name,
            "version": engine_version,
            "inferenceTimeMs": inference_ms,
            "isDemoMode": is_demo,
            "disclaimer": disclaimer,
        },
    }

    return {
        "metadata": meta,
        "features": features,
        "deepfakeResult": deepfake_result,
        "featureVector": feature_vector,
        "mfccProfile": [round(float(v), 4) for v in mfcc_mean[:8]],
        "rfSyntheticProb": rf_prob,
        "heuristicSyntheticProb": heuristic_prob,
    }
