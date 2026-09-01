import torch

from speechbrain.inference.speaker import SpeakerRecognition
from speechbrain.utils.fetching import LocalStrategy

from audio.preprocessing import preprocess_audio


class SpeakerModel:

    # Prototype threshold
    THRESHOLD = 0.45

    def __init__(self):

        print("Loading ECAPA-TDNN...")

        # Select device automatically
        if torch.cuda.is_available():
            self.device = torch.device("cuda")
            print("Using GPU:", torch.cuda.get_device_name(0))
        else:
            self.device = torch.device("cpu")
            print("CUDA unavailable. Using CPU.")

        self.model = SpeakerRecognition.from_hparams(
            source="speechbrain/spkrec-ecapa-voxceleb",
            savedir="pretrained_models/ecapa",
            local_strategy=LocalStrategy.COPY
        )

        # Put model on selected device
        self.model = self.model.to(self.device)

        print("ECAPA-TDNN loaded!")
        print("Device:", self.device)


    def extract_embedding(self, file_path):

        waveform = preprocess_audio(file_path)

        # Move audio to selected device
        waveform = waveform.to(self.device)

        with torch.no_grad():

            embedding = self.model.encode_batch(
                waveform
            )

        # [1, 1, 192] -> [192]
        embedding = embedding.squeeze()

        return embedding


    def compare(self, embedding_a, embedding_b):

        similarity = torch.nn.functional.cosine_similarity(
            embedding_a,
            embedding_b,
            dim=0
        ).item()

        if similarity >= self.THRESHOLD:

            result = "ACCEPT"

        else:

            result = "REJECT"

        return similarity, result
    def verify(self, reference_embedding, audio_file):

        live_embedding = self.extract_embedding(
            audio_file
        )

        similarity, result = self.compare(
            reference_embedding,
            live_embedding
        )

        return similarity, result