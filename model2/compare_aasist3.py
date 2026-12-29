#!/usr/bin/env python3
"""
AASIST3 Inference - Comparison Script
Runs get_synthetic_score() on gsample1.wav and prints comparison with sample1.wav.
"""
import os, sys, warnings
warnings.filterwarnings("ignore", category=DeprecationWarning)
os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"

import torch
import torchaudio
import torchaudio.functional as AF
from pathlib import Path
from huggingface_hub import hf_hub_download
from safetensors.torch import load_file as safe_load
import json

# ── Paths ────────────────────────────────────────────────────────
AASIST3_SRC = Path(r"C:\Users\userp\OneDrive\Desktop\NIVOX\aasist3_src\AASIST3-main")
sys.path.insert(0, str(AASIST3_SRC))

REPO_ID       = "lab260/AASIST3"
TARGET_SR     = 16000
TARGET_SAMPLES = 64600  # ~4 sec at 16 kHz

# ── Load model once ──────────────────────────────────────────────
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

config_path  = hf_hub_download(REPO_ID, "config.json")
model_path   = hf_hub_download(REPO_ID, "model.safetensors")
cfg = json.load(open(config_path))

from model.full_model import aasist3

model = aasist3(
    d_args=cfg["d_args"],
    size=cfg.get("size", 200),
    w2v_cache_dir=None,
    load_pretrained=False,
)
state_dict = safe_load(model_path, device="cpu")
model.load_state_dict(state_dict, strict=False)
model.eval()
model = model.to(device)
print("_model_load_confirmed")


def get_synthetic_score(audio_path: str) -> dict:
    """
    Run AASIST3 inference on an audio file.
    Returns dict with bonafide_logit, spoof_logit, bonafide_prob, spoof_prob,
    synthetic_score (SSB convention = bonafide logit), and prediction label.
    """
    waveform, sr = torchaudio.load(audio_path)

    # Stereo -> mono
    if waveform.shape[0] > 1:
        waveform = waveform.mean(dim=0, keepdim=True)

    # Resample to 16 kHz
    if sr != TARGET_SR:
        waveform = AF.resample(waveform, sr, TARGET_SR)

    # Pad or truncate to TARGET_SAMPLES
    wav = waveform.squeeze(0)
    if wav.shape[0] < TARGET_SAMPLES:
        wav = torch.nn.functional.pad(wav, (0, TARGET_SAMPLES - wav.shape[0]))
    else:
        wav = wav[:TARGET_SAMPLES]

    x = wav.unsqueeze(0).to(device)

    with torch.no_grad():
        logits = model(x)           # [1, 2]
    probs = torch.softmax(logits, dim=1)

    bonafide_logit = logits[0, 0].item()
    spoof_logit    = logits[0, 1].item()
    bonafide_prob  = probs[0, 0].item()
    spoof_prob     = probs[0, 1].item()
    prediction     = "BONAFIDE (real)" if bonafide_logit > spoof_logit else "SPOOF (synthetic)"

    return {
        "file": Path(audio_path).name,
        "bonafide_logit": bonafide_logit,
        "spoof_logit":    spoof_logit,
        "bonafide_prob":  bonafide_prob,
        "spoof_prob":     spoof_prob,
        "synthetic_score": bonafide_logit,   # SSB convention
        "prediction":     prediction,
    }


# ── Known result for sample1.wav (from previous run) ─────────────
sample1_result = {
    "file":           "sample1.wav",
    "bonafide_logit": +4.516493,
    "spoof_logit":    -4.039978,
    "bonafide_prob":  0.9998,
    "spoof_prob":     0.0002,
    "synthetic_score": +4.516493,
    "prediction":     "BONAFIDE (real)",
}

# ── Run on gsample1.wav ───────────────────────────────────────────
GSAMPLE = r"C:\Users\userp\OneDrive\Desktop\NIVOX\gsample1.wav"
print(f"\nRunning get_synthetic_score() on: gsample1.wav ...")
r = get_synthetic_score(GSAMPLE)

# ── Detailed output for gsample1.wav ─────────────────────────────
print("\n" + "=" * 60)
print("RESULTS  --  gsample1.wav")
print("=" * 60)
print(f"  Bonafide logit (class 0) : {r['bonafide_logit']:+.6f}")
print(f"  Spoof logit    (class 1) : {r['spoof_logit']:+.6f}")
print(f"  Bonafide prob            : {r['bonafide_prob']:.4f} ({r['bonafide_prob']*100:.2f}%)")
print(f"  Spoof prob               : {r['spoof_prob']:.4f} ({r['spoof_prob']*100:.2f}%)")
print(f"  Prediction               : {r['prediction']}")
print(f"  Synthetic-speech score   : {r['synthetic_score']:+.6f}")
print(f"  (SSB convention: bonafide logit — lower/more negative = more synthetic)")
print("=" * 60)

# ── Side-by-side comparison table ────────────────────────────────
s = sample1_result

print("\n")
print("=" * 72)
print("SIDE-BY-SIDE COMPARISON")
print("=" * 72)
print(f"{'File':<16} {'Bonafide logit':>16} {'Spoof logit':>13} {'Bonafide %':>12} {'Spoof %':>9} {'Prediction':<20}")
print("-" * 72)
for row in [s, r]:
    print(
        f"{row['file']:<16} "
        f"{row['bonafide_logit']:>+16.4f} "
        f"{row['spoof_logit']:>+13.4f} "
        f"{row['bonafide_prob']*100:>11.2f}% "
        f"{row['spoof_prob']*100:>8.2f}% "
        f"{row['prediction']:<20}"
    )
print("=" * 72)
print()
print("Notes:")
print("  Synthetic-speech score (SSB) = bonafide logit")
print(f"  sample1.wav  score: {s['synthetic_score']:+.6f}  ->  {s['prediction']}")
print(f"  gsample1.wav score: {r['synthetic_score']:+.6f}  ->  {r['prediction']}")
