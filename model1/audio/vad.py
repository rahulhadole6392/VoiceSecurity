import torch
from silero_vad import load_silero_vad, get_speech_timestamps


class VoiceActivityDetector:

    def __init__(self):

        print("Loading Silero VAD...")

        self.model = load_silero_vad()

        print("Silero VAD loaded!")


    def detect_speech(self, waveform, sample_rate=16000):

        # VAD expects a 1-D audio tensor
        waveform = waveform.squeeze()

        speech_timestamps = get_speech_timestamps(
            waveform,
            self.model,
            sampling_rate=sample_rate
        )

        return speech_timestamps