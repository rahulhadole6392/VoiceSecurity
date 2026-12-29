VoiceSecurity-Round2 — Multilingual Training & Enrollment Dataset Folder
==========================================================================

Supported audio formats: .wav, .mp3, .m4a, .ogg, .webm

Directory layout
----------------
data/
  real/
    Rahul/      <- Real Marathi / Hindi / English recordings of Rahul
    Aryan/      <- Real Marathi / Hindi / English recordings of Aryan
    Mayuresh/   <- Real Marathi / Hindi / English recordings of Mayuresh
    Sakshi/     <- Real Marathi / Hindi / English recordings of Sakshi
    <Name>/     <- Add any additional speaker folder here
  fake/         <- AI-generated / TTS / voice-cloned audio clips

Usage
-----
1. Train the 400-tree Random Forest (writes backend/model2_rf.pkl):
     .venv\Scripts\python.exe backend\train_rf_model.py

   Self-test without real data:
     .venv\Scripts\python.exe backend\train_rf_model.py --self-test

2. Enroll multilingual speaker centroids (writes model1/embeddings/multilingual/*.pt):
     .venv\Scripts\python.exe backend\enroll_multilingual.py

   Inspect existing speaker profile separation matrix (offline):
     .venv\Scripts\python.exe backend\enroll_multilingual.py --matrix-only

3. Hot-reload models into the running Flask server (no restart needed):
     POST http://127.0.0.1:5000/api/models/reload
