"""Unseen holdout ablation benchmark for VoiceSecurity-Round2.

Compares three systems side by side on ``data/holdout/real/`` (bonafide) and
``data/holdout/fake/`` (AI-cloned / synthetic):
  a) Speaker Check Only  (Model 1 ECAPA-TDNN alone)
  b) AI Detector Only    (Model 2 400-Tree RF / DSP alone, cutoff >= 70%)
  c) VOICE.DEF Fused     (Model 1 + Model 2 + Clone Override Rule, HIGH >= 70)

Usage:
    .venv\\Scripts\\python.exe backend\\evaluate_holdout.py
    .venv\\Scripts\\python.exe backend\\evaluate_holdout.py --self-test
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

# Ensure importing server helpers in --self-test never starts slow background preload
if "--self-test" in sys.argv:
    os.environ.setdefault("VOICESEC_SKIP_PRELOAD", "1")

from backend.dsp_forensics import extract_dsp_forensics, is_model2_rf_loaded
from backend.model1_engine import InsufficientSpeechError, Model1SpeakerEngine
from backend.server import _evaluate_risk_fusion, _resolve_speaker_verification

SUPPORTED_EXTS = {".wav", ".mp3", ".m4a", ".ogg", ".webm"}
DEFAULT_REAL_DIR = REPO_ROOT / "data" / "holdout" / "real"
DEFAULT_FAKE_DIR = REPO_ROOT / "data" / "holdout" / "fake"
BENCHMARK_OUT = BACKEND_DIR / "data" / "holdout_benchmark.json"
RF_CUTOFF = 70.0
FUSED_HIGH_CUTOFF = 70.0


def _collect_audio(folder: Path) -> list[Path]:
    if not folder.exists():
        return []
    return sorted(
        p
        for p in folder.rglob("*")
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
    )


def _summarize_system(name: str, rows: list[dict[str, Any]], key: str, lat_key: str) -> dict[str, Any]:
    fake_rows = [r for r in rows if r["label"] == 1]
    real_rows = [r for r in rows if r["label"] == 0]
    clones_caught = sum(1 for r in fake_rows if r[key])
    real_fp = sum(1 for r in real_rows if r[key])
    total_fake = len(fake_rows)
    total_real = len(real_rows)
    total = len(rows)
    correct = clones_caught + (total_real - real_fp)
    accuracy = round(correct / total, 4) if total else 0.0
    avg_latency_ms = round(float(np.mean([r[lat_key] for r in rows])), 1) if rows else 0.0
    return {
        "system": name,
        "clones_caught": clones_caught,
        "total_fake": total_fake,
        "real_wrongly_flagged": real_fp,
        "total_real": total_real,
        "accuracy": accuracy,
        "avg_latency_ms": avg_latency_ms,
    }


def _print_markdown_table(summaries: list[dict[str, Any]]) -> None:
    print("\n| System | Clones Caught | Real Wrongly Flagged | Accuracy | Avg Latency (CPU) |")
    print("|---|---:|---:|---:|---:|")
    for s in summaries:
        print(
            f"| **{s['system']}** "
            f"| {s['clones_caught']} / {s['total_fake']} clones caught "
            f"| {s['real_wrongly_flagged']} / {s['total_real']} real wrongly flagged "
            f"| {s['accuracy'] * 100:.1f}% "
            f"| {s['avg_latency_ms']:.1f} ms |"
        )


def _evaluate_clip_bytes(
    engine: Model1SpeakerEngine,
    audio_bytes: bytes,
    filename: str,
    label: int,
) -> dict[str, Any] | None:
    # a) Model 1: Speaker Check Only
    t0 = time.perf_counter()
    model1_res: dict[str, Any] | None = None
    try:
        model1_res = engine.identify(audio_bytes, filename=filename)
    except InsufficientSpeechError as exc:
        print(f"  [SKIP] {filename}: {exc}")
        return None
    m1_ms = (time.perf_counter() - t0) * 1000.0
    m1_flagged = str(model1_res.get("decision", "UNKNOWN")) != "VERIFIED"

    # b) Model 2: AI Detector Only
    t1 = time.perf_counter()
    dsp = extract_dsp_forensics(audio_bytes, filename=filename)
    m2_ms = (time.perf_counter() - t1) * 1000.0
    df = dsp["deepfakeResult"]
    rf_trained = dsp.get("rfSyntheticProb") is not None
    synth_prob = float(df["syntheticProbability"])
    m2_flagged = synth_prob >= RF_CUTOFF

    # c) VOICE.DEF Fused (Model 1 + Model 2 + Clone Override Rule)
    t2 = time.perf_counter()
    spk_res = _resolve_speaker_verification(
        model1_res=model1_res,
        reference_speaker_id=None,
        claimed_identity=None,
    )
    risk_res = _evaluate_risk_fusion(
        deepfake_result=df,
        speaker_result=spk_res,
        org_profile="enterprise",
        context_flags=[],
        rf_trained=rf_trained,
    )
    fuse_ms = m1_ms + m2_ms + (time.perf_counter() - t2) * 1000.0
    fused_flagged = float(risk_res["riskScore"]) >= FUSED_HIGH_CUTOFF

    return {
        "file": filename,
        "label": label,
        "m1_speaker": model1_res.get("speaker"),
        "m1_decision": model1_res.get("decision"),
        "m1_similarity": model1_res.get("similarity"),
        "m1_flagged": bool(m1_flagged),
        "m1_ms": round(m1_ms, 1),
        "m2_synth_prob": synth_prob,
        "m2_rf_trained": bool(rf_trained),
        "m2_flagged": bool(m2_flagged),
        "m2_ms": round(m2_ms, 1),
        "fused_risk_score": int(risk_res["riskScore"]),
        "fused_risk_level": risk_res["overallRisk"],
        "fused_override_tags": risk_res.get("overrideTags", []),
        "fused_flagged": bool(fused_flagged),
        "fused_ms": round(fuse_ms, 1),
    }


def run_self_test() -> int:
    """Verify ablation logic, Clone Override interaction, table, and JSON output in memory."""
    print("=== Holdout Ablation --self-test (in-memory synthetic cases) ===")
    synthetic_cases = [
        # (name, label, m1_decision, m1_sim, synth_prob, rf_trained, m1_ms, m2_ms)
        ("real_01.wav", 0, "VERIFIED", 0.78, 12.0, True, 410.0, 95.0),
        ("real_02.wav", 0, "VERIFIED", 0.72, 18.0, True, 395.0, 90.0),
        ("real_03.wav", 0, "VERIFIED", 0.69, 25.0, True, 405.0, 92.0),
        ("real_04.wav", 0, "VERIFIED", 0.74, 15.0, True, 390.0, 88.0),
        # High-similarity voice clones fooled Model 1, caught by Model 2 + Clone Override!
        ("clone_01.wav", 1, "VERIFIED", 0.71, 88.0, True, 412.0, 94.0),
        ("clone_02.wav", 1, "VERIFIED", 0.66, 92.0, True, 408.0, 96.0),
        # Unknown TTS impersonator
        ("clone_03.wav", 1, "UNKNOWN", 0.28, 84.0, True, 400.0, 91.0),
        ("clone_04.wav", 1, "UNCERTAIN", 0.42, 76.0, True, 402.0, 93.0),
    ]

    rows: list[dict[str, Any]] = []
    for fname, label, dec, sim, synth, rf_trained, m1_ms, m2_ms in synthetic_cases:
        t_fuse = time.perf_counter()
        spk_res = {
            "isEnrolledReferenceAvailable": dec == "VERIFIED",
            "referenceSpeakerName": "DemoSpeaker" if dec == "VERIFIED" else "Unknown",
            "speakerMatchScore": round(sim * 100.0, 1),
            "verificationStatus": "MATCH" if dec == "VERIFIED" else ("INCONCLUSIVE" if dec == "UNCERTAIN" else "NO_REFERENCE"),
        }
        df_res = {
            "syntheticProbability": synth,
            "confidence": 90,
            "modelInfo": {"engineName": "SelfTest-RF-400"},
            "indicators": [],
        }
        risk_res = _evaluate_risk_fusion(df_res, spk_res, "enterprise", [], rf_trained=rf_trained)
        fuse_ms = m1_ms + m2_ms + (time.perf_counter() - t_fuse) * 1000.0

        rows.append(
            {
                "file": fname,
                "label": label,
                "m1_flagged": dec != "VERIFIED",
                "m1_ms": m1_ms,
                "m2_flagged": synth >= RF_CUTOFF,
                "m2_ms": m2_ms,
                "fused_flagged": float(risk_res["riskScore"]) >= FUSED_HIGH_CUTOFF,
                "fused_ms": round(fuse_ms, 1),
                "fused_risk_score": int(risk_res["riskScore"]),
                "override_tags": risk_res.get("overrideTags", []),
            }
        )

    summaries = [
        _summarize_system("Speaker Check Only", rows, "m1_flagged", "m1_ms"),
        _summarize_system("AI Detector Only", rows, "m2_flagged", "m2_ms"),
        _summarize_system("VOICE.DEF Fused", rows, "fused_flagged", "fused_ms"),
    ]
    _print_markdown_table(summaries)

    # Confirm Clone Override caught all 4 clones with 0 false positives on self-test
    assert summaries[0]["clones_caught"] == 2, summaries[0]
    assert summaries[1]["clones_caught"] == 4, summaries[1]
    assert summaries[2]["clones_caught"] == 4 and summaries[2]["real_wrongly_flagged"] == 0, summaries[2]
    print(f"\n[SELF-TEST PASSED] Verified ablation table & Clone Override fusion. (Did NOT overwrite {BENCHMARK_OUT.name}.)")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate unseen holdout real vs. fake clips.")
    parser.add_argument("--real-dir", type=Path, default=DEFAULT_REAL_DIR)
    parser.add_argument("--fake-dir", type=Path, default=DEFAULT_FAKE_DIR)
    parser.add_argument("--output", type=Path, default=BENCHMARK_OUT)
    parser.add_argument("--self-test", action="store_true", help="Run synthetic in-memory self-test.")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    real_files = _collect_audio(args.real_dir)
    fake_files = _collect_audio(args.fake_dir)
    if not real_files and not fake_files:
        print(
            f"[ERROR] No holdout clips found.\n"
            f"  {args.real_dir}: 0 files\n"
            f"  {args.fake_dir}: 0 files\n"
            "Add unseen audio clips and re-run, or use --self-test."
        )
        return 1

    print("=== VoiceSecurity-Round2: Unseen Holdout Ablation Benchmark ===")
    print(f"Real clips: {len(real_files)} | Fake clips: {len(fake_files)} | Model2 RF loaded: {is_model2_rf_loaded()}")

    engine = Model1SpeakerEngine.get_instance()
    engine.ensure_loaded()

    rows: list[dict[str, Any]] = []
    for path in real_files:
        row = _evaluate_clip_bytes(engine, path.read_bytes(), path.name, label=0)
        if row:
            rows.append(row)
    for path in fake_files:
        row = _evaluate_clip_bytes(engine, path.read_bytes(), path.name, label=1)
        if row:
            rows.append(row)

    summaries = [
        _summarize_system("Speaker Check Only", rows, "m1_flagged", "m1_ms"),
        _summarize_system("AI Detector Only", rows, "m2_flagged", "m2_ms"),
        _summarize_system("VOICE.DEF Fused", rows, "fused_flagged", "fused_ms"),
    ]
    _print_markdown_table(summaries)

    payload = {
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "device": "cpu",
        "model2_rf_loaded": bool(is_model2_rf_loaded()),
        "n_real_evaluated": sum(1 for r in rows if r["label"] == 0),
        "n_fake_evaluated": sum(1 for r in rows if r["label"] == 1),
        "summaries": summaries,
        "per_clip": rows,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2)
    print(f"\n[DONE] Saved holdout benchmark -> {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
