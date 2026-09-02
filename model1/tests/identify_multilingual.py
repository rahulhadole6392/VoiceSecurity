import os
import glob
import sys
import torch
import torchaudio
import av

from speechbrain.inference.speaker import EncoderClassifier


# ==========================================
# SETTINGS
# ==========================================

MODEL1_FOLDER = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROFILE_FOLDER = os.path.join(MODEL1_FOLDER, "embeddings", "multilingual")

if len(sys.argv) < 2:
    raise RuntimeError(
        "Usage: python -m tests.identify_multilingual <audio_file>"
    )

TEST_AUDIO = os.path.abspath(sys.argv[1])

THRESHOLD = 0.45
REQUIRED_MARGIN = 0.05

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"


# ==========================================
# HEADER
# ==========================================

print("==============================")
print("MULTILINGUAL SPEAKER IDENTIFICATION")
print("==============================")


# ==========================================
# LOAD ECAPA-TDNN
# ==========================================

print()
print("Loading speaker model...")
print("Loading ECAPA-TDNN...")

classifier = EncoderClassifier.from_hparams(
    source="speechbrain/spkrec-ecapa-voxceleb",
    run_opts={
        "device": DEVICE
    }
)

print("ECAPA-TDNN loaded!")
print(f"Device: {DEVICE}")


# ==========================================
# LOAD SILERO VAD
# ==========================================

print()
print("Loading VAD...")
print("Loading Silero VAD...")

vad_model, vad_utils = torch.hub.load(
    repo_or_dir="snakers4/silero-vad",
    model="silero_vad",
    trust_repo=True
)

(
    get_speech_timestamps,
    save_audio,
    read_audio,
    VADIterator,
    collect_chunks
) = vad_utils

print("Silero VAD loaded!")


# ==========================================
# LOAD AUDIO
# ==========================================

print()
print("Loading audio...")
print(f"Audio: {TEST_AUDIO}")

container = av.open(TEST_AUDIO)

stream = container.streams.audio[0]

sample_rate = stream.rate

frames = []

for frame in container.decode(stream):

    array = frame.to_ndarray()

    tensor = torch.from_numpy(
        array
    ).float()

    if tensor.dim() == 1:
        tensor = tensor.unsqueeze(0)

    frames.append(tensor)

container.close()


if not frames:

    raise RuntimeError(
        "No audio frames found."
    )


waveform = torch.cat(
    frames,
    dim=1
)

print(
    f"Original sample rate: {sample_rate}"
)


# ==========================================
# CONVERT TO MONO
# ==========================================

if waveform.shape[0] > 1:

    waveform = waveform.mean(
        dim=0,
        keepdim=True
    )


# ==========================================
# RESAMPLE TO 16 KHZ
# ==========================================

if sample_rate != 16000:

    print("Resampling to 16000 Hz...")

    resampler = torchaudio.transforms.Resample(
        sample_rate,
        16000
    )

    waveform = resampler(
        waveform
    )


print(
    f"Final waveform: {waveform.shape}"
)


# ==========================================
# PREPARE VAD AUDIO
# ==========================================

vad_audio = waveform.squeeze(0).cpu()


# ==========================================
# RUN SILERO VAD
# ==========================================

print()
print("Running VAD...")

speech_timestamps = get_speech_timestamps(
    vad_audio,
    vad_model,
    sampling_rate=16000,
    return_seconds=True
)


print(
    f"Speech segments detected: "
    f"{len(speech_timestamps)}"
)


if len(speech_timestamps) == 0:

    raise RuntimeError(
        "No speech detected in the recording."
    )


# ==========================================
# PRINT SPEECH SEGMENTS
# ==========================================

for i, segment in enumerate(
    speech_timestamps,
    start=1
):

    print(
        f"Segment {i}: "
        f"{segment['start']:.2f}s - "
        f"{segment['end']:.2f}s"
    )


# ==========================================
# COLLECT ONLY SPEECH
# ==========================================

speech_chunks = []

for segment in speech_timestamps:

    start_sample = int(
        segment["start"] * 16000
    )

    end_sample = int(
        segment["end"] * 16000
    )

    chunk = vad_audio[
        start_sample:end_sample
    ]

    if chunk.numel() > 0:

        speech_chunks.append(
            chunk
        )


if not speech_chunks:

    raise RuntimeError(
        "VAD detected speech but no "
        "speech samples were extracted."
    )


speech_audio = torch.cat(
    speech_chunks
)


speech_duration = (
    speech_audio.numel() / 16000
)


print()
print(
    f"Selected speech duration: "
    f"{speech_duration:.2f}s"
)


# ==========================================
# CHECK MINIMUM SPEECH
# ==========================================

if speech_duration < 1.5:

    raise RuntimeError(
        "Not enough speech for "
        "reliable speaker identification."
    )


# ==========================================
# EXTRACT LIVE EMBEDDING
# ==========================================

print()
print(
    "Extracting live speaker embedding..."
)


ecapa_input = speech_audio.unsqueeze(
    0
).to(DEVICE)


with torch.no_grad():

    live_embedding = classifier.encode_batch(
        ecapa_input
    )


live_embedding = live_embedding.squeeze()


# ==========================================
# NORMALIZE LIVE EMBEDDING
# ==========================================

live_embedding = torch.nn.functional.normalize(
    live_embedding,
    p=2,
    dim=0
)


print(
    f"Live embedding: "
    f"{live_embedding.shape}"
)


# ==========================================
# LOAD MULTILINGUAL PROFILES
# ==========================================

print()
print(
    "Loading multilingual speaker profiles..."
)


profile_files = glob.glob(
    os.path.join(
        PROFILE_FOLDER,
        "*.pt"
    )
)


profiles = {}


for file_path in profile_files:

    speaker_name = os.path.basename(
        file_path
    ).replace(
        ".pt",
        ""
    )


    embedding = torch.load(
        file_path,
        map_location="cpu"
    )


    embedding = embedding.squeeze()


    embedding = torch.nn.functional.normalize(
        embedding,
        p=2,
        dim=0
    )


    profiles[speaker_name] = embedding


print(
    f"Profiles loaded: "
    f"{len(profiles)}"
)


for speaker in sorted(profiles):

    print(
        f" - {speaker}"
    )


if len(profiles) == 0:

    raise RuntimeError(
        "No multilingual speaker profiles found."
    )


# ==========================================
# SPEAKER COMPARISON
# ==========================================

print()
print("==============================")
print("SPEAKER COMPARISON")
print("==============================")


scores = {}


for speaker, profile in profiles.items():

    score = torch.nn.functional.cosine_similarity(
        live_embedding.cpu().unsqueeze(0),
        profile.unsqueeze(0)
    ).item()


    scores[speaker] = score


ranked = sorted(
    scores.items(),
    key=lambda x: x[1],
    reverse=True
)


for speaker, score in ranked:

    print(
        f"{speaker}: {score:.4f}"
    )


# ==========================================
# BEST AND SECOND BEST
# ==========================================

best_speaker, best_score = ranked[0]


if len(ranked) > 1:

    second_speaker, second_score = ranked[1]

else:

    second_speaker = "N/A"
    second_score = 0.0


margin = (
    best_score - second_score
)


# ==========================================
# FINAL RESULT
# ==========================================

print()
print("==============================")
print("FINAL IDENTIFICATION")
print("==============================")


print(
    f"Best match: {best_speaker}"
)

print(
    f"Similarity: {best_score:.4f}"
)

print(
    f"Threshold: {THRESHOLD}"
)


if len(ranked) > 1:

    print(
        f"Second best: {second_speaker}"
    )

    print(
        f"Second score: {second_score:.4f}"
    )

    print(
        f"Margin: {margin:.4f}"
    )

    print(
        f"Required margin: "
        f"{REQUIRED_MARGIN}"
    )


# ==========================================
# DECISION
# ==========================================

if (
    best_score >= THRESHOLD
    and margin >= REQUIRED_MARGIN
):

    print(
        f"Decision: IDENTIFIED AS "
        f"{best_speaker}"
    )

else:

    print(
        "Decision: UNKNOWN / UNCERTAIN"
    )
