import torch
import soundfile as sf
import torchaudio


TARGET_SAMPLE_RATE = 16000


def preprocess_audio(file_path):

    # Load audio
    audio, sample_rate = sf.read(file_path)

    # Convert NumPy array to PyTorch tensor
    waveform = torch.tensor(
        audio,
        dtype=torch.float32
    )

    # Stereo -> Mono
    if waveform.ndim == 2:
        waveform = waveform.mean(dim=1)

    # Add channel dimension
    waveform = waveform.unsqueeze(0)

    # Resample to 16 kHz
    if sample_rate != TARGET_SAMPLE_RATE:

        resampler = torchaudio.transforms.Resample(
            orig_freq=sample_rate,
            new_freq=TARGET_SAMPLE_RATE
        )

        waveform = resampler(waveform)

    return waveform