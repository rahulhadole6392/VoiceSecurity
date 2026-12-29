#!/usr/bin/env python3
"""
AASIST3 Inference Script
Downloads model weights from lab260/AASIST3 on HuggingFace and runs
synthetic-speech detection on a WAV file.
"""
import os
import sys
import warnings

# Suppress deprecation warnings from the model
warnings.filterwarnings("ignore", category=DeprecationWarning)
os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"

import torch
import torchaudio
import torchaudio.functional as AF
import numpy as np
from pathlib import Path

# Add the AASIST3 source to path so we can import model modules
AASIST3_SRC = Path(r"C:\Users\userp\OneDrive\Desktop\NIVOX\aasist3_src\AASIST3-main")
sys.path.insert(0, str(AASIST3_SRC))

from huggingface_hub import hf_hub_download
from safetensors.torch import load_file as safe_load

REPO_ID = "lab260/AASIST3"
AUDIO_PATH = r"C:\Users\userp\OneDrive\Desktop\NIVOX\sample1.wav"
TARGET_SR = 16000
TARGET_SAMPLES = 64600  # ~4 sec at 16kHz (model's nb_samp)

print("=" * 60)
print("AASIST3 Synthetic Speech Detector")
print("=" * 60)

# ── 1. Check CUDA ────────────────────────────────────────────────
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
print(f"[CUDA] available: {torch.cuda.is_available()}")
if torch.cuda.is_available():
    print(f"[CUDA] device: {torch.cuda.get_device_name(0)}")

# ── 2. Download / confirm model weights ─────────────────────────
print(f"\n[Model] Downloading/confirming weights from {REPO_ID} ...")
model_path = hf_hub_download(REPO_ID, "model.safetensors")
model_size = os.path.getsize(model_path)
model_size_gb = model_size / (1024 ** 3)

print(f"[Model] Cache path : {model_path}")
print(f"[Model] File size  : {model_size:,} bytes  ({model_size_gb:.3f} GB)")
expected_gb = 1.2
match = "[OK] MATCHES" if abs(model_size_gb - expected_gb) < 0.05 else "[!!] DIFFERS from"
print(f"[Model] Expected ~{expected_gb} GB -> {match} expected size")

# ── 3. Load architecture ─────────────────────────────────────────
print("\n[Model] Loading architecture (Wav2Vec2 + KAN-AASIST3) ...")
config_path = hf_hub_download(REPO_ID, "config.json")
import json
with open(config_path) as f:
    cfg = json.load(f)

from model.full_model import aasist3

print("[Model] Instantiating aasist3 (load_pretrained=False for W2V, weights loaded from safetensors) ...")
model = aasist3(
    d_args=cfg["d_args"],
    size=cfg.get("size", 200),
    w2v_cache_dir=None,          # We don't want it to download to a custom dir
    load_pretrained=False,       # We'll load everything from safetensors
)

# ── 4. Load weights from safetensors ────────────────────────────
print("[Model] Loading weights from model.safetensors ...")
state_dict = safe_load(model_path, device="cpu")
missing, unexpected = model.load_state_dict(state_dict, strict=False)
if missing:
    print(f"[Model] Missing keys  : {len(missing)} (may include W2V pretrained layers)")
if unexpected:
    print(f"[Model] Unexpected keys: {len(unexpected)}")

# Load W2V pretrained weights separately if missing
if missing:
    print("[Model] Downloading facebook/wav2vec2-large-xlsr-53 for SSL encoder ...")
    from transformers import Wav2Vec2Model
    w2v = Wav2Vec2Model.from_pretrained("facebook/wav2vec2-large-xlsr-53")
    # Remap: state_dict keys in safetensors use 'w2v_encoder.model.*'
    # Check what prefix the saved keys use
    saved_w2v_keys = [k for k in state_dict.keys() if "model" in k.lower() and "w2v" in k.lower()]
    if not saved_w2v_keys:
        # Keys may be stored as-is in the saved model for w2v
        w2v_prefix = "w2v_encoder.model"
        w2v_sd = {f"{w2v_prefix}.{k}": v for k, v in w2v.state_dict().items()}
        missing2, _ = model.load_state_dict(w2v_sd, strict=False)
        print(f"[Model] After W2V load - still missing: {len(missing2)} keys")
    del w2v

model.eval()
model = model.to(device)
print("[Model] _model_load_confirmed")

# ── 5. Load and preprocess audio ────────────────────────────────
print(f"\n[Audio] Loading: {AUDIO_PATH}")
waveform, sr = torchaudio.load(AUDIO_PATH)
print(f"[Audio] Original SR={sr}, channels={waveform.shape[0]}, samples={waveform.shape[1]}, "
      f"duration={waveform.shape[1]/sr:.2f}s")

# Stereo → mono
if waveform.shape[0] > 1:
    waveform = waveform.mean(dim=0, keepdim=True)

# Resample to 16 kHz
if sr != TARGET_SR:
    waveform = AF.resample(waveform, sr, TARGET_SR)
    sr = TARGET_SR
    print(f"[Audio] Resampled to {TARGET_SR} Hz, samples={waveform.shape[1]}")

# Pad or truncate to TARGET_SAMPLES
waveform_1d = waveform.squeeze(0)
if waveform_1d.shape[0] < TARGET_SAMPLES:
    pad = TARGET_SAMPLES - waveform_1d.shape[0]
    waveform_1d = torch.nn.functional.pad(waveform_1d, (0, pad))
    print(f"[Audio] Padded to {TARGET_SAMPLES} samples")
else:
    waveform_1d = waveform_1d[:TARGET_SAMPLES]
    print(f"[Audio] Truncated to {TARGET_SAMPLES} samples ({TARGET_SAMPLES/TARGET_SR:.2f}s)")

# Batch dim
x = waveform_1d.unsqueeze(0).to(device)   # [1, 64600]
print(f"[Audio] Input tensor shape: {x.shape}")

# ── 6. Run inference ─────────────────────────────────────────────
print("\n[Inference] Running AASIST3 forward pass ...")
with torch.no_grad():
    logits = model(x)  # [1, 2]: [bonafide_score, spoof_score]

probs = torch.softmax(logits, dim=1)
bonafide_logit = logits[0, 0].item()
spoof_logit    = logits[0, 1].item()
bonafide_prob  = probs[0, 0].item()
spoof_prob     = probs[0, 1].item()

# AASIST convention: higher bonafide logit = more likely real
# Synthetic score: logit for class 1 (spoof) — higher = more synthetic
# The SSB wrapper uses: score = bonafide logit (class 0)
#   → more negative = more synthetic (spoofed)
prediction = "SPOOF (synthetic)" if spoof_logit > bonafide_logit else "BONAFIDE (real)"

print("\n" + "=" * 60)
print("RESULTS")
print("=" * 60)
print(f"  Bonafide logit (class 0) : {bonafide_logit:+.6f}")
print(f"  Spoof logit    (class 1) : {spoof_logit:+.6f}")
print(f"  Bonafide prob            : {bonafide_prob:.4f} ({bonafide_prob*100:.2f}%)")
print(f"  Spoof prob               : {spoof_prob:.4f} ({spoof_prob*100:.2f}%)")
print(f"  Prediction               : {prediction}")
print(f"  >> Synthetic-speech score (SSB convention, bonafide logit):")
print(f"    {bonafide_logit:+.6f}")
print(f"    (lower/more negative = more likely synthetic)")
print("=" * 60)
