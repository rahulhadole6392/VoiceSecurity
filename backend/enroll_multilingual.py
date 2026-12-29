"""Multilingual ECAPA-TDNN centroid enrollment tool & similarity matrix checker.

Scans ``data/real/<SpeakerName>/`` for Marathi/Hindi/English clips, enrolls an
L2-normalized centroid into ``model1/embeddings/multilingual/<SpeakerName>.pt``,
updates ``backend/data/speakers_meta.json``, and prints the pairwise cosine
similarity matrix across all enrolled profiles.

Usage:
    .venv\\Scripts\\python.exe backend\\enroll_multilingual.py
    .venv\\Scripts\\python.exe backend\\enroll_multilingual.py --matrix-only
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

import torch
import torch.nn.functional as F

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.dsp_forensics import extract_dsp_forensics
from backend.model1_engine import (
    DEFAULT_PROFILE_DIR,
    REQUIRED_MARGIN,
    THRESHOLD,
    Model1SpeakerEngine,
)

SUPPORTED_EXTS = {".wav", ".mp3", ".m4a", ".ogg", ".webm"}
DEFAULT_REAL_DIR = REPO_ROOT / "data" / "real"
SPEAKERS_META_FILE = BACKEND_DIR / "data" / "speakers_meta.json"


def _load_meta() -> dict[str, dict[str, Any]]:
    if not SPEAKERS_META_FILE.exists():
        return {}
    try:
        with SPEAKERS_META_FILE.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict):
            return data
        if isinstance(data, list):
            return {str(item.get("id") or item.get("name")): item for item in data if isinstance(item, dict)}
    except Exception:
        pass
    return {}


def _save_meta(meta: dict[str, dict[str, Any]]) -> None:
    SPEAKERS_META_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = SPEAKERS_META_FILE.with_suffix(".json.tmp")
    with tmp_path.open("w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2)
    os.replace(str(tmp_path), str(SPEAKERS_META_FILE))


def print_similarity_matrix(profile_dir: Path = DEFAULT_PROFILE_DIR) -> int:
    """Load all ``.pt`` speaker centroids directly and print cosine similarity matrix."""
    engine = Model1SpeakerEngine(profile_dir=profile_dir)
    engine.reload_profiles()
    names = engine.list_speakers()

    print(f"\n=== Multilingual Speaker Profile Cosine Similarity Matrix ({len(names)} profiles) ===")
    print(f"Profile dir: {profile_dir}")
    print(f"Gates: THRESHOLD={THRESHOLD:.2f}, REQUIRED_MARGIN={REQUIRED_MARGIN:.2f}\n")

    if not names:
        print("No .pt speaker profiles found.")
        return 0

    col_w = max(10, max(len(n) for n in names) + 2)
    header = " " * col_w + "".join(f"{n:>{col_w}}" for n in names)
    print(header)
    print("-" * len(header))

    max_off_diag: tuple[float, str, str] | None = None
    collision_warnings: list[str] = []

    for i, name_i in enumerate(names):
        vec_i = engine.profiles[name_i]
        row = f"{name_i:<{col_w}}"
        for j, name_j in enumerate(names):
            vec_j = engine.profiles[name_j]
            sim = float(
                F.cosine_similarity(vec_i.unsqueeze(0), vec_j.unsqueeze(0)).item()
            )
            row += f"{sim:>{col_w}.4f}"
            if i < j:
                if max_off_diag is None or sim > max_off_diag[0]:
                    max_off_diag = (sim, name_i, name_j)
                if sim >= THRESHOLD:
                    collision_warnings.append(
                        f"  [WARN] {name_i} <-> {name_j}: sim={sim:.4f} >= THRESHOLD ({THRESHOLD:.2f})"
                    )
        print(row)

    print()
    if max_off_diag is not None:
        sim, a, b = max_off_diag
        gap = THRESHOLD - sim
        print(f"Highest off-diagonal similarity: {a} <-> {b} = {sim:.4f} (gap below threshold: {gap:+.4f})")
        if collision_warnings:
            print("Separation warnings:")
            for w in collision_warnings:
                print(w)
        else:
            print("Separation check: PASS (all distinct speaker pairs are below THRESHOLD).")
    else:
        print("Only 1 profile enrolled; need >=2 profiles to check inter-speaker separation.")

    return 0


def enroll_from_folders(real_dir: Path, profile_dir: Path) -> int:
    if not real_dir.exists():
        print(f"[ERROR] Directory not found: {real_dir}")
        return 1

    speaker_dirs = sorted(p for p in real_dir.iterdir() if p.is_dir())
    if not speaker_dirs:
        print(f"[ERROR] No speaker subfolders found inside {real_dir}")
        return 1

    engine = Model1SpeakerEngine(profile_dir=profile_dir)
    meta_map = _load_meta()
    enrolled_any = False

    print("=== VoiceSecurity-Round2: Multilingual ECAPA-TDNN Centroid Enrollment ===")
    for spk_dir in speaker_dirs:
        clips = sorted(
            p
            for p in spk_dir.rglob("*")
            if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
        )
        if not clips:
            print(f"  [SKIP] {spk_dir.name}: 0 audio clips found.")
            continue

        print(f"\nEnrolling '{spk_dir.name}' from {len(clips)} clip(s)...")
        audio_bytes_list: list[bytes] = []
        filenames: list[str] = []
        for clip in clips:
            try:
                audio_bytes_list.append(clip.read_bytes())
                filenames.append(clip.name)
            except Exception as exc:
                print(f"  [WARN] Could not read {clip.name}: {exc}")

        if not audio_bytes_list:
            continue

        res = engine.enroll_speaker(spk_dir.name, audio_bytes_list, filenames=filenames)
        dsp = extract_dsp_forensics(audio_bytes_list[0], filename=filenames[0])

        safe_name = res["speaker"]
        speaker_id = f"spk-{safe_name.lower()}"
        existing = meta_map.get(speaker_id, {})
        meta_map[speaker_id] = {
            "id": speaker_id,
            "name": safe_name,
            "role": existing.get("role") or "Enrolled Speaker",
            "department": existing.get("department") or "Multilingual Biometrics",
            "enrolledAt": int(time.time() * 1000),
            "sampleDuration": float(res["total_duration"]),
            "features": {
                "meanPitch": dsp["features"]["pitchF0"]["mean"],
                "spectralCentroid": dsp["features"]["spectralCentroid"],
                "mfccProfile": dsp["mfccProfile"],
            },
        }
        enrolled_any = True
        print(
            f"  [OK] Saved {res['embedding_path']} "
            f"(dim={res['embedding_dim']}, clips={res['clips_processed']}, total={res['total_duration']:.1f}s)"
        )

    if enrolled_any:
        _save_meta(meta_map)
        print(f"\n[DONE] Updated metadata -> {SPEAKERS_META_FILE}")
    else:
        print("\n[INFO] No new audio clips found in data/real/<SpeakerName>/; printing current matrix.")

    return print_similarity_matrix(profile_dir=profile_dir)


def main() -> int:
    parser = argparse.ArgumentParser(description="Enroll multilingual speaker centroids & inspect similarity matrix.")
    parser.add_argument("--real-dir", type=Path, default=DEFAULT_REAL_DIR, help="Directory with <SpeakerName>/ subfolders.")
    parser.add_argument("--profile-dir", type=Path, default=DEFAULT_PROFILE_DIR, help="Directory storing .pt centroids.")
    parser.add_argument(
        "--matrix-only",
        action="store_true",
        help="Only print the pairwise cosine similarity matrix of existing .pt profiles (offline, no model downloads).",
    )
    args = parser.parse_args()

    if args.matrix_only:
        return print_similarity_matrix(profile_dir=args.profile_dir)

    return enroll_from_folders(real_dir=args.real_dir, profile_dir=args.profile_dir)


if __name__ == "__main__":
    raise SystemExit(main())
