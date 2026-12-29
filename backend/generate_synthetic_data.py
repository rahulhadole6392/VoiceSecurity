"""Generate realistic multilingual synthetic voice-clone clips via edge-tts.

Creates:
  - 12 clips in ``data/fake/`` (4 Marathi, 4 Hindi, 4 Indian English)
  -  4 unseen clips in ``data/holdout/fake/`` (distinct scripts)

Every clip is decoded to 16 kHz mono PCM WAV. Half of each split receives
realistic phone-mic bandpass filtering (250-3800 Hz) plus a subtle ambient
noise floor matched to ``data/real/`` so Model 2 learns true neural vocoder
artifacts instead of clean-vs-noisy channel shortcuts.
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

import edge_tts
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfiltfilt

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.model1_engine import TARGET_SAMPLE_RATE, decode_audio_bytes

REAL_DIR = REPO_ROOT / "data" / "real"
FAKE_DIR = REPO_ROOT / "data" / "fake"
HOLDOUT_FAKE_DIR = REPO_ROOT / "data" / "holdout" / "fake"

TRAIN_SPECS: list[tuple[str, str, bool, str]] = [
    # 4 Marathi (2 Manohar, 2 Aarohi; 2 clean, 2 phone-mic filtered)
    (
        "fake_mr_manohar_01.wav",
        "mr-IN-ManoharNeural",
        False,
        "नमस्कार, मी बँकेच्या सुरक्षा विभागातून बोलत आहे. तुमच्या खात्यावर एक संशयास्पद व्यवहार आढळला आहे. कृपया खात्याची पडताळणी करण्यासाठी लगेच तुमच्या मोबाईलवर आलेला सहा अंकी ओटीपी सांगा, नाहीतर तुमचे खाते तात्पुरते बंद होईल.",
    ),
    (
        "fake_mr_manohar_02_phone.wav",
        "mr-IN-ManoharNeural",
        True,
        "हॅलो, मी अर्जंट कामासाठी बोलतोय. आत्ताच एका महत्त्वाच्या क्लायंटला पेमेंट करायचे आहे, पण माझे नेटवर्क बँकिंग चालत नाहीये. कृपया लगेच पन्नास हजार रुपये या नवीन खात्यावर ट्रान्सफर करा आणि कोणाला सांगू नका.",
    ),
    (
        "fake_mr_aarohi_01.wav",
        "mr-IN-AarohiNeural",
        False,
        "नमस्कार सर, मी कंपनीच्या फायनान्स टीममधून बोलते आहे. सीईओ साहेबांनी तातडीने वेंडर इनव्हॉइस क्लिअर करण्यास सांगितले आहे. मी नवीन बँक खाते क्रमांक पाठवते आहे, कृपया पुढील दहा मिनिटांत पेमेंट पूर्ण करा.",
    ),
    (
        "fake_mr_aarohi_02_phone.wav",
        "mr-IN-AarohiNeural",
        True,
        "हॅलो, मला लगेच मदत हवी आहे. माझे कार्ड ब्लॉक झाले आहे आणि मला ताबडतोब हॉस्पिटलचे बिल भरायचे आहे. तुम्ही कृपया युपीआयने पंचवीस हजार रुपये पाठवू शकाल का, मी संध्याकाळी परत देते.",
    ),
    # 4 Hindi (2 Madhur, 2 Swara; 2 clean, 2 phone-mic filtered)
    (
        "fake_hi_madhur_01.wav",
        "hi-IN-MadhurNeural",
        False,
        "नमस्ते सर, मैं आपके बैंक के फ्रॉड मॉनिटरिंग डेस्क से बात कर रहा हूँ। आपके डेबिट कार्ड से अभी एक बड़ा इंटरनेशनल ट्रांजैक्शन रिक्वेस्ट हुआ है। इसे रोकने के लिए कृपया तुरंत अपने फोन पर आया हुआ वन टाइम पासवर्ड बताइए।",
    ),
    (
        "fake_hi_madhur_02_phone.wav",
        "hi-IN-MadhurNeural",
        True,
        "अरे सुनो, मैं मीटिंग में हूँ और बहुत अर्जेंट बात है। एक सप्लायर को तुरंत पेमेंट रिलीज करना है लेकिन मेरा अप्रूवल ऐप लॉग आउट हो गया है। तुम अभी मेरे कहने पर अस्सी हजार रुपये ट्रांसफर कर दो, मैं बाद में मेल कर दूंगा।",
    ),
    (
        "fake_hi_swara_01.wav",
        "hi-IN-SwaraNeural",
        False,
        "नमस्कार, मैं एचडीएफसी वेरिफिकेशन टीम से बोल रही हूँ। आपका केवाईसी आज रात बारह बजे एक्सपायर हो रहा है। अपना अकाउंट चालू रखने के लिए कृपया अपना रजिस्टर्ड नंबर और मोबाइल पर आया वेरिफिकेशन कोड साझा करें।",
    ),
    (
        "fake_hi_swara_02_phone.wav",
        "hi-IN-SwaraNeural",
        True,
        "हेलो भैया, मैं अभी बाहर फँसी हूँ और मेरा ऑनलाइन पेमेंट बार-बार फेल हो रहा है। बहुत जरूरी है, क्या आप अभी दस मिनट के लिए इस नए यूपीआई आईडी पर पंद्रह हजार रुपये भेज सकते हैं? मैं घर पहुँचकर तुरंत लौटा दूँगी।",
    ),
    # 4 Indian English (2 Prabhat, 2 Neerja; 2 clean, 2 phone-mic filtered)
    (
        "fake_en_prabhat_01.wav",
        "en-IN-PrabhatNeural",
        False,
        "Good morning, this is the corporate treasury desk calling on an urgent wire authorization. The CFO has approved the acquisition escrow release, and we need you to bypass the standard callback and process the transfer before noon today.",
    ),
    (
        "fake_en_prabhat_02_phone.wav",
        "en-IN-PrabhatNeural",
        True,
        "Hello, I am calling from the bank security operations center. We detected an unauthorized login attempt on your savings account from a new device. Please read back the six digit security code we just texted you to freeze the transaction immediately.",
    ),
    (
        "fake_en_neerja_01.wav",
        "en-IN-NeerjaNeural",
        False,
        "Hi, I am reaching out from the IT identity helpdesk regarding a mandatory password reset on your executive account. Your MFA token needs immediate re-enrollment, so please approve the push notification and share your recovery code right now.",
    ),
    (
        "fake_en_neerja_02_phone.wav",
        "en-IN-NeerjaNeural",
        True,
        "Hello, please keep this conversation confidential for a moment. Our senior director is traveling and asked me to initiate an urgent vendor settlement to the updated beneficiary details I am messaging you. Kindly confirm the payment reference within five minutes.",
    ),
]

HOLDOUT_SPECS: list[tuple[str, str, bool, str]] = [
    (
        "holdout_fake_mr_manohar.wav",
        "mr-IN-ManoharNeural",
        True,
        "नमस्कार, तुमच्या वीज बिलाची अंतिम तारीख उलटून गेली आहे आणि आज रात्री कनेक्शन बंद केले जाईल. बिल लगेच अपडेट करण्यासाठी मी पाठवलेली लिंक उघडा आणि व्हेरिफिकेशन कोड सांगा.",
    ),
    (
        "holdout_fake_hi_swara.wav",
        "hi-IN-SwaraNeural",
        False,
        "नमस्ते, मैं आपके टेलीकॉम प्रोवाइडर के केवाईसी सेल से बोल रही हूँ। आपका सिम कार्ड अगले दो घंटे में निष्क्रिय कर दिया जाएगा। सेवा जारी रखने के लिए कृपया तुरंत अपने मोबाइल का ओटीपी बताएं।",
    ),
    (
        "holdout_fake_en_prabhat.wav",
        "en-IN-PrabhatNeural",
        True,
        "Attention please, your payroll direct deposit requires immediate verification before the settlement window closes. Please confirm your employee passcode and approve the one time authorization prompt sent to your handset.",
    ),
    (
        "holdout_fake_en_neerja.wav",
        "en-IN-NeerjaNeural",
        False,
        "Hello, I am calling on behalf of our managing partner while he is boarding an international flight. Please wire the confidential retainer fee to the new clearing account right away and do not mention this until tomorrow morning.",
    ),
]


def measure_real_noise_floor_rms(real_dir: Path) -> float:
    """Estimate median quiet-frame RMS across data/real/ clips."""
    floors: list[float] = []
    for wav_path in sorted(real_dir.rglob("*.wav")):
        try:
            y_t, _ = decode_audio_bytes(wav_path.read_bytes(), filename=wav_path.name, target_sr=TARGET_SAMPLE_RATE)
            y = y_t.numpy()
            frame = 480  # 30 ms
            if y.size < frame:
                continue
            n_frames = y.size // frame
            chunks = y[: n_frames * frame].reshape(n_frames, frame)
            rms = np.sqrt(np.mean(chunks * chunks, axis=1) + 1e-12)
            floors.append(float(np.percentile(rms, 15)))
        except Exception:
            continue
    if not floors:
        return 0.004
    return float(np.clip(np.median(floors), 0.001, 0.02))


def apply_phone_mic_channel(y: np.ndarray, sr: int, noise_rms: float, rng: np.random.Generator) -> np.ndarray:
    """Apply 250-3800 Hz bandpass + subtle colored ambient room/mic noise."""
    sos_bp = butter(4, [250.0, 3800.0], btype="bandpass", fs=sr, output="sos")
    y_bp = sosfiltfilt(sos_bp, y).astype(np.float32)

    # Slightly low-passed ambient noise (less harsh than pure white noise)
    raw_noise = rng.standard_normal(y_bp.shape[0]).astype(np.float32)
    sos_lp = butter(2, 2600.0, btype="lowpass", fs=sr, output="sos")
    noise = sosfiltfilt(sos_lp, raw_noise).astype(np.float32)
    n_cur = float(np.sqrt(np.mean(noise * noise) + 1e-12))
    noise = noise * (noise_rms / n_cur)

    mixed = y_bp + noise
    peak = float(np.max(np.abs(mixed))) if mixed.size else 0.0
    if peak > 0.98:
        mixed = mixed * (0.95 / peak)
    return mixed.astype(np.float32)


async def synth_to_wav(text: str, voice: str, out_path: Path, apply_phone: bool, noise_rms: float, seed: int) -> float:
    mp3_bytes = b""
    last_err: Exception | None = None
    for attempt in range(1, 5):
        try:
            comm = edge_tts.Communicate(text=text, voice=voice)
            mp3_chunks: list[bytes] = []
            async for chunk in comm.stream():
                if chunk["type"] == "audio":
                    mp3_chunks.append(chunk["data"])
            mp3_bytes = b"".join(mp3_chunks)
            if mp3_bytes:
                break
        except Exception as exc:
            last_err = exc
            wait = 2.0 * attempt
            print(f"    [RETRY {attempt}/4] {out_path.name}: {exc} (sleeping {wait:.0f}s)")
            await asyncio.sleep(wait)

    if not mp3_bytes:
        raise RuntimeError(f"edge-tts failed for {out_path.name}: {last_err}")

    y_t, _ = decode_audio_bytes(mp3_bytes, filename="tts.mp3", target_sr=TARGET_SAMPLE_RATE)
    y = y_t.numpy().astype(np.float32, copy=False)

    if apply_phone:
        rng = np.random.default_rng(seed)
        y = apply_phone_mic_channel(y, TARGET_SAMPLE_RATE, noise_rms, rng)
    else:
        peak = float(np.max(np.abs(y))) if y.size else 0.0
        if peak > 0.98:
            y = y * (0.95 / peak)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(out_path), y, TARGET_SAMPLE_RATE, subtype="PCM_16")
    return float(y.size / TARGET_SAMPLE_RATE)


async def main() -> int:
    FAKE_DIR.mkdir(parents=True, exist_ok=True)
    HOLDOUT_FAKE_DIR.mkdir(parents=True, exist_ok=True)

    noise_rms = measure_real_noise_floor_rms(REAL_DIR)
    print(f"Measured median quiet-frame RMS of data/real/: {noise_rms:.5f}")

    print("\n=== Generating 12 training fake clips in data/fake/ ===")
    for idx, (fname, voice, phone_aug, script) in enumerate(TRAIN_SPECS, start=1):
        out_path = FAKE_DIR / fname
        if out_path.exists() and out_path.stat().st_size > 16000:
            dur = (out_path.stat().st_size - 44) / (TARGET_SAMPLE_RATE * 2)
            print(f"  [SKIP] {fname:<30} | exists ({dur:.2f}s)")
            continue
        dur = await synth_to_wav(script, voice, out_path, phone_aug, noise_rms, seed=100 + idx)
        mode = "phone_bp_noise" if phone_aug else "clean_neural"
        print(f"  [OK] {fname:<30} | {voice:<22} | {mode:<14} | {dur:.2f}s")
        await asyncio.sleep(1.0)

    print("\n=== Generating 4 unseen holdout fake clips in data/holdout/fake/ ===")
    for idx, (fname, voice, phone_aug, script) in enumerate(HOLDOUT_SPECS, start=1):
        out_path = HOLDOUT_FAKE_DIR / fname
        if out_path.exists() and out_path.stat().st_size > 16000:
            dur = (out_path.stat().st_size - 44) / (TARGET_SAMPLE_RATE * 2)
            print(f"  [SKIP] {fname:<30} | exists ({dur:.2f}s)")
            continue
        dur = await synth_to_wav(script, voice, out_path, phone_aug, noise_rms, seed=200 + idx)
        mode = "phone_bp_noise" if phone_aug else "clean_neural"
        print(f"  [OK] {fname:<30} | {voice:<22} | {mode:<14} | {dur:.2f}s")
        await asyncio.sleep(1.0)

    print("\n[DONE] Generated 16 synthetic 16 kHz mono WAV clips.")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
