VoiceSecurity-Round2 — Unseen Holdout Ablation Set
=================================================

Place audio clips that were NEVER used in training (data/real/ or data/fake/)
or enrollment here to benchmark real generalization:

  data/holdout/real/  <- Unseen bonafide speaker recordings (.wav, .mp3, .m4a, .ogg, .webm)
  data/holdout/fake/  <- Unseen AI-generated / voice-cloned clips (.wav, .mp3, .m4a, .ogg, .webm)

Run the ablation benchmark:
  .venv\Scripts\python.exe backend\evaluate_holdout.py

Verify script logic with synthetic in-memory waveforms:
  .venv\Scripts\python.exe backend\evaluate_holdout.py --self-test

Outputs:
  - Clean Markdown comparison table in stdout
  - backend/data/holdout_benchmark.json
