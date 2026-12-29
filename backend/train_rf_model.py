"""400-Tree Random Forest trainer for Model 2 (deepfake / synthetic voice detection).

Uses the exact same audio decoder (``backend.model1_engine.decode_audio_bytes``)
and 65-dim feature extractor (``backend.dsp_forensics.extract_feature_vector``) as
live inference so train and serve features are 100% identical.

Usage:
    .venv\\Scripts\\python.exe backend\\train_rf_model.py
    .venv\\Scripts\\python.exe backend\\train_rf_model.py --self-test
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.dsp_forensics import (
    HOP_SEC,
    MIN_TAIL_SEC,
    MODEL2_RF_PATH,
    SPLIT_THRESHOLD_SEC,
    WINDOW_SEC,
    extract_feature_vector,
    split_waveform_windows,
)
from backend.model1_engine import TARGET_SAMPLE_RATE, decode_audio_bytes

SUPPORTED_EXTS = {".wav", ".mp3", ".m4a", ".ogg", ".webm"}
DEFAULT_REAL_DIR = REPO_ROOT / "data" / "real"
DEFAULT_FAKE_DIR = REPO_ROOT / "data" / "fake"
METRICS_PATH = BACKEND_DIR / "data" / "rf_metrics.json"
N_ESTIMATORS = 400


def _collect_audio_files(folder: Path) -> list[Path]:
    if not folder.exists():
        return []
    return sorted(
        p
        for p in folder.rglob("*")
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
    )


def _extract_windows_from_folder(
    folder: Path,
    label: int,
) -> tuple[list[np.ndarray], list[int], list[str], int]:
    files = _collect_audio_files(folder)
    features: list[np.ndarray] = []
    labels: list[int] = []
    groups: list[str] = []
    processed_files = 0

    for path in files:
        try:
            raw_bytes = path.read_bytes()
            waveform_t, _meta = decode_audio_bytes(raw_bytes, filename=path.name, target_sr=TARGET_SAMPLE_RATE)
            y = waveform_t.numpy().astype(np.float32, copy=False)
            windows = split_waveform_windows(y, sr=TARGET_SAMPLE_RATE)
            if not windows:
                print(f"  [SKIP] Empty audio: {path}")
                continue
            group_id = str(path.resolve())
            for w in windows:
                vec = extract_feature_vector(w, sr=TARGET_SAMPLE_RATE)
                features.append(vec)
                labels.append(label)
                groups.append(group_id)
            processed_files += 1
            print(
                f"  [OK] {path.relative_to(REPO_ROOT) if path.is_relative_to(REPO_ROOT) else path.name} "
                f"-> {len(windows)} window(s)"
            )
        except Exception as exc:
            print(f"  [WARN] Failed to process {path.name}: {exc}")

    return features, labels, groups, processed_files


def build_pipeline() -> Pipeline:
    """Create the StandardScaler + 400-Tree RandomForestClassifier pipeline."""
    return Pipeline(
        [
            ("scaler", StandardScaler()),
            (
                "rf",
                RandomForestClassifier(
                    n_estimators=N_ESTIMATORS,
                    max_depth=16,
                    min_samples_leaf=2,
                    class_weight="balanced",
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )


def train_and_evaluate(
    X: np.ndarray,
    y: np.ndarray,
    groups: np.ndarray | list[str],
) -> tuple[Pipeline, dict[str, Any]]:
    """Run leak-free StratifiedGroupKFold CV by source clip and fit final 400-tree RF."""
    groups_arr = np.asarray(groups)
    n_real = int(np.sum(y == 0))
    n_fake = int(np.sum(y == 1))

    unique_groups = list(dict.fromkeys(groups_arr.tolist()))
    group_labels = np.array([int(y[groups_arr == g][0]) for g in unique_groups], dtype=np.int64)
    n_real_clips = int(np.sum(group_labels == 0))
    n_fake_clips = int(np.sum(group_labels == 1))
    smallest_clips = min(n_real_clips, n_fake_clips)

    cv_accuracy: float | None = None
    cv_roc_auc: float | None = None
    cv_precision: float | None = None
    cv_recall: float | None = None
    cm_list: list[list[int]] | None = None
    clip_cv_accuracy: float | None = None
    clip_cv_roc_auc: float | None = None
    n_splits = 0

    if smallest_clips >= 2:
        n_splits = min(5, smallest_clips)
        sgkf = StratifiedGroupKFold(n_splits=n_splits, shuffle=True, random_state=42)
        oof_preds = np.zeros(len(y), dtype=np.int64)
        oof_probs = np.zeros(len(y), dtype=np.float64)

        for train_idx, val_idx in sgkf.split(X, y, groups_arr):
            # Assert zero recording leakage across train/validation splits
            assert set(groups_arr[train_idx]).isdisjoint(set(groups_arr[val_idx])), "Group leakage detected!"
            fold_pipe = build_pipeline()
            fold_pipe.fit(X[train_idx], y[train_idx])
            oof_probs[val_idx] = fold_pipe.predict_proba(X[val_idx])[:, 1]
            oof_preds[val_idx] = (oof_probs[val_idx] >= 0.5).astype(np.int64)

        cv_accuracy = round(float(accuracy_score(y, oof_preds)), 4)
        cv_roc_auc = round(float(roc_auc_score(y, oof_probs)), 4)
        cv_precision = round(float(precision_score(y, oof_preds, zero_division=0)), 4)
        cv_recall = round(float(recall_score(y, oof_preds, zero_division=0)), 4)
        cm = confusion_matrix(y, oof_preds, labels=[0, 1])
        cm_list = cm.tolist()

        # Recording-level (clip-averaged) metrics across grouped OOF predictions
        clip_probs = np.array([float(np.mean(oof_probs[groups_arr == g])) for g in unique_groups])
        clip_preds = (clip_probs >= 0.5).astype(np.int64)
        clip_cv_accuracy = round(float(accuracy_score(group_labels, clip_preds)), 4)
        clip_cv_roc_auc = round(float(roc_auc_score(group_labels, clip_probs)), 4)

        print(f"\n=== Leak-Free StratifiedGroupKFold ({n_splits} folds, grouped by clip) ===")
        print(f"  [Window-level]    Acc={cv_accuracy:.4f} | ROC-AUC={cv_roc_auc:.4f} | P={cv_precision:.4f} | R={cv_recall:.4f}")
        print(f"  [Recording-level] Acc={clip_cv_accuracy:.4f} | ROC-AUC={clip_cv_roc_auc:.4f} ({n_real_clips} real, {n_fake_clips} fake clips)")
        print("  Window Confusion Matrix [rows=true (0=real,1=fake), cols=pred]:")
        print(f"    [[{cm[0, 0]:4d}, {cm[0, 1]:4d}],")
        print(f"     [{cm[1, 0]:4d}, {cm[1, 1]:4d}]]")
    else:
        print(
            f"\n[INFO] Skipping StratifiedGroupKFold CV (need >=2 clips per class; "
            f"got real_clips={n_real_clips}, fake_clips={n_fake_clips})."
        )

    final_pipe = build_pipeline()
    final_pipe.fit(X, y)

    metrics = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "cv_strategy": "StratifiedGroupKFold",
        "n_real_clips": n_real_clips,
        "n_fake_clips": n_fake_clips,
        "n_real_windows": n_real,
        "n_fake_windows": n_fake,
        "n_features": int(X.shape[1]),
        "n_estimators": N_ESTIMATORS,
        "cv_folds": n_splits,
        "cv_accuracy": cv_accuracy,
        "cv_roc_auc": cv_roc_auc,
        "cv_precision": cv_precision,
        "cv_recall": cv_recall,
        "clip_cv_accuracy": clip_cv_accuracy,
        "clip_cv_roc_auc": clip_cv_roc_auc,
        "confusion_matrix": cm_list,
    }
    return final_pipe, metrics


def _make_synthetic_self_test_waveforms(sr: int = TARGET_SAMPLE_RATE) -> tuple[list[np.ndarray], list[np.ndarray]]:
    """Generate distinct in-memory bonafide-like vs synthetic-like waveforms for --self-test."""
    rng = np.random.default_rng(42)
    real_clips: list[np.ndarray] = []
    fake_clips: list[np.ndarray] = []

    for i in range(6):
        dur = 5.2 if i % 2 == 0 else 3.2  # exercises both multi-window and single-window paths
        t = np.linspace(0.0, dur, int(sr * dur), endpoint=False, dtype=np.float32)

        # Bonafide-like: drifting F0 with organic micro-jitter + subtle breath noise
        base_f0 = 135.0 + i * 16.0
        f0_contour = base_f0 + 18.0 * np.sin(2 * np.pi * 1.3 * t) + 3.5 * rng.standard_normal(t.size).astype(np.float32)
        phase_r = 2 * np.pi * np.cumsum(f0_contour) / sr
        y_real = (
            0.45 * np.sin(phase_r)
            + 0.25 * np.sin(2 * phase_r + 0.3)
            + 0.14 * np.sin(3 * phase_r + 0.7)
            + 0.08 * np.sin(4 * phase_r + 1.1)
            + 0.03 * rng.standard_normal(t.size).astype(np.float32)
        ).astype(np.float32)
        y_real = y_real / max(1e-6, float(np.max(np.abs(y_real))))
        real_clips.append(y_real)

        # Synthetic-like: rigid flat F0, elevated high-frequency metallic harmonics, phase steps
        flat_f0 = 180.0 + i * 12.0
        phase_f = 2 * np.pi * flat_f0 * t
        phase_glitch = np.where((np.sin(2 * np.pi * 7.0 * t) > 0.6), np.pi * 0.45, 0.0).astype(np.float32)
        y_fake = (
            0.35 * np.sin(phase_f + phase_glitch)
            + 0.20 * np.sin(5 * phase_f)
            + 0.18 * np.sin(9 * phase_f)
            + 0.15 * np.sin(14 * phase_f)
        ).astype(np.float32)
        y_fake = y_fake / max(1e-6, float(np.max(np.abs(y_fake))))
        fake_clips.append(y_fake)

    return real_clips, fake_clips


def run_self_test() -> int:
    print("=== Model 2 Random Forest --self-test (in-memory, no overwrite) ===")
    t0 = time.perf_counter()
    real_clips, fake_clips = _make_synthetic_self_test_waveforms()

    feats: list[np.ndarray] = []
    labels: list[int] = []
    groups: list[str] = []
    for idx, clip in enumerate(real_clips):
        for w in split_waveform_windows(clip, sr=TARGET_SAMPLE_RATE):
            feats.append(extract_feature_vector(w, sr=TARGET_SAMPLE_RATE))
            labels.append(0)
            groups.append(f"real_clip_{idx}")
    for idx, clip in enumerate(fake_clips):
        for w in split_waveform_windows(clip, sr=TARGET_SAMPLE_RATE):
            feats.append(extract_feature_vector(w, sr=TARGET_SAMPLE_RATE))
            labels.append(1)
            groups.append(f"fake_clip_{idx}")

    X = np.vstack(feats)
    y = np.asarray(labels, dtype=np.int64)
    print(
        f"Extracted {X.shape[0]} windows x {X.shape[1]} features from {len(real_clips)} real + {len(fake_clips)} fake clips "
        f"(finite={bool(np.all(np.isfinite(X)))})"
    )
    assert X.shape[1] == 76, f"Expected 76 speaker-invariant features, got {X.shape[1]}"
    assert np.all(np.isfinite(X)), "Feature matrix contains NaN/Inf!"

    pipe, metrics = train_and_evaluate(X, y, groups)
    assert metrics["cv_strategy"] == "StratifiedGroupKFold"
    assert metrics["n_real_clips"] == len(real_clips)
    assert metrics["n_fake_clips"] == len(fake_clips)
    probs = pipe.predict_proba(X[:4])
    assert probs.shape == (4, 2), f"Unexpected predict_proba shape: {probs.shape}"
    assert np.all((probs >= 0.0) & (probs <= 1.0)), "Probabilities out of [0, 1] range!"

    rf_est = pipe.named_steps["rf"]
    assert rf_est.n_estimators == 400, f"Expected 400 trees, got {rf_est.n_estimators}"

    elapsed = time.perf_counter() - t0
    print(
        f"\n[SELF-TEST PASSED] Trained {rf_est.n_estimators}-tree RF Pipeline in {elapsed:.2f}s. "
        f"Sample predict_proba[0]={probs[0].round(4).tolist()}. "
        f"(Did NOT modify {MODEL2_RF_PATH.name}.)"
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Train Model 2 400-Tree Random Forest on real/fake audio.")
    parser.add_argument("--real-dir", type=Path, default=DEFAULT_REAL_DIR, help="Folder of real/bonafide clips.")
    parser.add_argument("--fake-dir", type=Path, default=DEFAULT_FAKE_DIR, help="Folder of fake/synthetic clips.")
    parser.add_argument("--output", type=Path, default=MODEL2_RF_PATH, help="Output model path (.pkl).")
    parser.add_argument("--metrics-out", type=Path, default=METRICS_PATH, help="Output metrics JSON path.")
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run end-to-end training & predict_proba test on synthetic in-memory waveforms without overwriting model2_rf.pkl.",
    )
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    print("=== VoiceSecurity-Round2: Training Model 2 (400-Tree Random Forest) ===")
    print(f"Scanning real clips: {args.real_dir}")
    real_X, real_y, real_groups, n_real_files = _extract_windows_from_folder(args.real_dir, label=0)
    print(f"Scanning fake clips: {args.fake_dir}")
    fake_X, fake_y, fake_groups, n_fake_files = _extract_windows_from_folder(args.fake_dir, label=1)

    if not real_X or not fake_X:
        print(
            f"\n[ERROR] Need audio clips in BOTH folders to train.\n"
            f"  data/real windows: {len(real_X)} (from {n_real_files} files)\n"
            f"  data/fake windows: {len(fake_X)} (from {n_fake_files} files)\n"
            "Drop Marathi/Hindi/English real samples in data/real/<Speaker>/ and "
            "AI-cloned samples in data/fake/, or run with --self-test."
        )
        return 1

    X = np.vstack(real_X + fake_X)
    y = np.asarray(real_y + fake_y, dtype=np.int64)
    groups = real_groups + fake_groups
    print(
        f"\nDataset ready: {X.shape[0]} windows x {X.shape[1]} features "
        f"(real={len(real_X)} from {n_real_files} clips, fake={len(fake_X)} from {n_fake_files} clips)"
    )

    pipe, metrics = train_and_evaluate(X, y, groups)
    metrics["n_real_files"] = n_real_files
    metrics["n_fake_files"] = n_fake_files

    args.output.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipe, str(args.output))

    args.metrics_out.parent.mkdir(parents=True, exist_ok=True)
    with args.metrics_out.open("w", encoding="utf-8") as fh:
        json.dump(metrics, fh, indent=2)

    print(f"\n[DONE] Saved model   -> {args.output}")
    print(f"[DONE] Saved metrics -> {args.metrics_out}")
    print("Call POST http://127.0.0.1:5000/api/models/reload to hot-reload into the running server.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
