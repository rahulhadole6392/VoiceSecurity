"""Unified production-ready Flask backend for VoiceSecurity-Round2 (CPU-only).

Combines:
- Model 1: SpeechBrain ECAPA-TDNN + Silero VAD singleton (in-memory, no subprocess)
- Model 2 / DSP Forensics: Real librosa/scipy acoustic forensics + optional RF model
- Zero-retention privacy handling with explicit ``audioPurgedMs`` tracking
- Local JSON persistence in ``backend/data/incidents.json`` and ``speakers_meta.json``
"""

from __future__ import annotations

import json
import logging
import os
import queue
import sys
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from flask import Flask, Response, jsonify, render_template, request, stream_with_context
from flask_cors import CORS

# Ensure repo root is importable when launched via ``python backend/server.py``
BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.dsp_forensics import (
    extract_dsp_forensics,
    is_model2_rf_loaded,
    reload_rf_model,
)
from backend.model1_engine import InsufficientSpeechError, Model1SpeakerEngine

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("voicesecurity.server")

app = Flask(__name__)
CORS(app)

VERSION = "2.0.0"
DATA_DIR = BACKEND_DIR / "data"
INCIDENTS_FILE = DATA_DIR / "incidents.json"
SPEAKERS_META_FILE = DATA_DIR / "speakers_meta.json"
DATA_DIR.mkdir(parents=True, exist_ok=True)

_json_lock = threading.RLock()

# ---------------------------------------------------------------------------
# Lightweight thread-safe SSE pub/sub event bus
# ---------------------------------------------------------------------------

_sse_lock = threading.Lock()
_sse_clients: list[queue.Queue[str]] = []


def _broadcast_sse(event_name: str, payload: Any) -> None:
    """Push a formatted SSE event to all connected dashboard subscribers."""
    message = f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"
    with _sse_lock:
        stale: list[queue.Queue[str]] = []
        for client_q in _sse_clients:
            try:
                client_q.put_nowait(message)
            except queue.Full:
                stale.append(client_q)
        for dead in stale:
            try:
                _sse_clients.remove(dead)
            except ValueError:
                pass

# Initialize Model 1 singleton (profiles load immediately into RAM; weights warm up once)
model1_engine = Model1SpeakerEngine.get_instance()

# Warm up Model 1 weights once on boot in a daemon thread so /health stays responsive
def _warmup_model1() -> None:
    if os.environ.get("VOICESEC_SKIP_PRELOAD", "0") == "1":
        return
    try:
        model1_engine.ensure_loaded()
    except Exception as exc:
        logger.warning("Background Model 1 preload deferred until first request: %s", exc)


if os.environ.get("VOICESEC_PRELOAD_SYNC", "0") == "1":
    _warmup_model1()
elif os.environ.get("VOICESEC_SKIP_PRELOAD", "0") != "1":
    threading.Thread(target=_warmup_model1, daemon=True, name="model1-warmup").start()


# ---------------------------------------------------------------------------
# Atomic JSON storage helpers
# ---------------------------------------------------------------------------

def _read_json(path: Path, default: Any) -> Any:
    with _json_lock:
        if not path.exists():
            return default
        try:
            with path.open("r", encoding="utf-8") as fh:
                return json.load(fh)
        except Exception as exc:
            logger.warning("Failed to read %s (%s); returning default.", path, exc)
            return default


def _write_json(path: Path, data: Any) -> None:
    with _json_lock:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = path.with_suffix(path.suffix + ".tmp")
        with tmp_path.open("w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2)
        os.replace(str(tmp_path), str(path))


def _load_speakers_meta() -> dict[str, dict[str, Any]]:
    raw = _read_json(SPEAKERS_META_FILE, {})
    if isinstance(raw, list):
        return {str(item.get("id") or item.get("name")): item for item in raw if isinstance(item, dict)}
    if isinstance(raw, dict):
        return raw
    return {}


def _save_speakers_meta(meta_map: dict[str, dict[str, Any]]) -> None:
    _write_json(SPEAKERS_META_FILE, meta_map)


def _get_merged_speakers() -> list[dict[str, Any]]:
    meta_map = _load_speakers_meta()
    pt_names = model1_engine.list_speakers()
    speakers: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    # Always expose every .pt voiceprint in model1/embeddings/multilingual/
    for name in pt_names:
        key_lower = name.lower()
        existing = None
        for k, v in meta_map.items():
            if (
                str(v.get("name", "")).lower() == key_lower
                or str(k).lower() == key_lower
                or str(v.get("id", "")).lower() == f"spk-{key_lower}"
            ):
                existing = v
                seen_keys.add(k)
                break

        if existing:
            speakers.append(existing)
        else:
            speakers.append(
                {
                    "id": f"spk-{key_lower}",
                    "name": name,
                    "role": "Enrolled Voiceprint",
                    "department": "Multilingual Biometrics",
                    "enrolledAt": int(time.time() * 1000),
                    "sampleDuration": 15.0,
                    "features": {
                        "meanPitch": 150,
                        "spectralCentroid": 1800,
                        "mfccProfile": [0.55, 0.42, -0.18, 0.28, 0.34, -0.09, 0.14, 0.19],
                    },
                }
            )

    # Also include metadata-only speakers added via POST /api/speakers
    for k, v in meta_map.items():
        if k not in seen_keys:
            speakers.append(v)

    return speakers


# ---------------------------------------------------------------------------
# Risk Fusion & Org-aware Protocols
# ---------------------------------------------------------------------------

HIGH_RISK_CONTEXT_FLAGS = {
    "urgent_transfer",
    "wire_transfer",
    "wire_request",
    "password_reset",
    "mfa_reset",
    "otp_request",
    "new_device",
    "secrecy_requested",
    "bypass_policy",
    "unverified_callback",
    "executive_urgency",
}


def _compute_context_boost(context_flags: list[str]) -> float:
    boost = 0.0
    for flag in context_flags:
        norm = str(flag).strip().lower().replace(" ", "_")
        if not norm:
            continue
        boost += 3.5 if norm in HIGH_RISK_CONTEXT_FLAGS else 2.0
    return float(min(10.0, boost))


def _build_org_recommendation(level: str, org_profile: str) -> dict[str, Any]:
    profile = (org_profile or "enterprise").strip().lower()
    if profile not in {"bank", "enterprise", "consumer"}:
        profile = "enterprise"

    if profile == "bank":
        if level == "HIGH":
            return {
                "level": "HIGH",
                "primaryAction": (
                    "FREEZE transaction immediately. Do not execute wire, OTP reset, or account "
                    "tier changes based on this voice channel."
                ),
                "urgentWarning": (
                    "BANKING FRAUD ALERT: High-confidence voice impersonation or synthetic speech "
                    "detected. Mandatory step-up verification triggered."
                ),
                "detailedProtocol": [
                    "1. Place a temporary hold on the requested transfer or account modification.",
                    "2. Initiate outbound callback strictly to the KYC-verified registered phone number.",
                    "3. Require hardware token / in-app biometric transaction signing before release.",
                    "4. File a Suspicious Activity Record (SAR) draft and alert the Fraud Operations desk.",
                ],
            }
        if level == "MEDIUM":
            return {
                "level": "MEDIUM",
                "primaryAction": (
                    "Apply step-up banking verification before authorizing sensitive account actions."
                ),
                "detailedProtocol": [
                    "1. Trigger in-app MFA push confirmation bound to the specific transaction amount.",
                    "2. Confirm two non-public account history challenge items.",
                    "3. Log the call telemetry under enhanced fraud monitoring.",
                ],
            }
        return {
            "level": "LOW",
            "primaryAction": "Proceed with standard banking authentication and transaction limits.",
            "detailedProtocol": [
                "1. Maintain standard AML/KYC controls for high-value transfers.",
                "2. Retain metadata-only audit log (audio purged immediately).",
            ],
        }

    if profile == "consumer":
        if level == "HIGH":
            return {
                "level": "HIGH",
                "primaryAction": (
                    "STOP and hang up. This voice shows strong signs of AI cloning or impersonation."
                ),
                "urgentWarning": (
                    "SCAM WARNING: Do NOT send money, share OTP codes, or buy gift cards based on this call."
                ),
                "detailedProtocol": [
                    "1. End the call calmly without sharing personal or banking details.",
                    "2. Call your family member or organization back directly on a saved number.",
                    "3. Ask a private family question only the real person would know.",
                    "4. Report the caller number to your carrier or local cybercrime helpline.",
                ],
            }
        if level == "MEDIUM":
            return {
                "level": "MEDIUM",
                "primaryAction": (
                    "Pause and double-check the caller's identity through a separate app or phone number."
                ),
                "detailedProtocol": [
                    "1. Message the person on an existing trusted chat before sending help or codes.",
                    "2. Avoid urgent financial requests until independently confirmed.",
                    "3. Never read out one-time passwords (OTPs) over an incoming call.",
                ],
            }
        return {
            "level": "LOW",
            "primaryAction": "No strong signs of voice cloning detected; remain cautious with money requests.",
            "detailedProtocol": [
                "1. Keep following basic phone safety—never share OTPs or PINs.",
                "2. Confirm unusual urgent requests through a quick callback if unsure.",
            ],
        }

    # Enterprise default
    if level == "HIGH":
        return {
            "level": "HIGH",
            "primaryAction": (
                "Do not rely on voice alone. Suspend privileged actions and verify via an "
                "independent corporate out-of-band channel."
            ),
            "urgentWarning": (
                "CRITICAL ENTERPRISE PROTOCOL: Halt any wire approval, IAM password reset, "
                "or MFA enrollment requested on this voice stream."
            ),
            "detailedProtocol": [
                "1. Initiate Out-Of-Band (OOB) callback using the corporate directory number or SSO chat.",
                "2. Enforce a pre-arranged duress/challenge-response passphrase if required.",
                "3. Escalate this incident record to the SOC / SecOps team immediately.",
                "4. Tag claimed identity and context flags for downstream correlation.",
            ],
        }
    if level == "MEDIUM":
        return {
            "level": "MEDIUM",
            "primaryAction": "Perform secondary identity verification before fulfilling requested enterprise actions.",
            "detailedProtocol": [
                "1. Require an SSO/FIDO2 push approval or supervisor confirmation.",
                "2. Ask an unscripted, context-specific operational question.",
                "3. Log the event for SOC review if privileged access or funds were requested.",
            ],
        }
    return {
        "level": "LOW",
        "primaryAction": "Continue normal interaction under standard enterprise security procedures.",
        "detailedProtocol": [
            "1. Maintain standard least-privilege verification policies.",
            "2. Routine metadata-only telemetry logged for baseline auditing.",
        ],
    }


def _evaluate_risk_fusion(
    deepfake_result: dict[str, Any],
    speaker_result: dict[str, Any],
    org_profile: str,
    context_flags: list[str],
    rf_trained: bool = False,
) -> dict[str, Any]:
    synthetic_prob = float(deepfake_result["syntheticProbability"])
    speaker_match = float(speaker_result["speakerMatchScore"])
    speaker_mismatch = 100.0 - speaker_match

    active_indicators = [i for i in deepfake_result["indicators"] if i.get("detected")]
    high_sev = sum(1 for i in active_indicators if i.get("severity") == "high")
    med_sev = sum(1 for i in active_indicators if i.get("severity") == "medium")
    anomaly_score = min(100.0, high_sev * 35.0 + med_sev * 18.0)

    context_boost = _compute_context_boost(context_flags)

    synthetic_weight = synthetic_prob * 0.55
    mismatch_weight = speaker_mismatch * 0.25
    anomaly_weight = anomaly_score * 0.20

    raw_score = synthetic_weight + mismatch_weight + anomaly_weight + context_boost
    risk_score = int(max(0, min(100, round(raw_score))))

    override_tags: list[str] = []
    clone_override_msg: str | None = None
    factors: list[str] = []

    # Clone Override Rule — only when trained Model 2 RF is active
    if rf_trained and synthetic_prob >= 70.0:
        if speaker_result.get("verificationStatus") == "MATCH":
            risk_score = max(risk_score, 85)
            override_tags.append("CLONE SUSPECTED")
            clone_override_msg = (
                "CLONE SUSPECTED: Voice matched enrolled biometric profile, yet trained "
                f"Model 2 RF flagged {synthetic_prob:.1f}% synthetic speech probability. "
                "Risk floored to >=85."
            )
            factors.append(clone_override_msg)
        else:
            risk_score = max(risk_score, 70)
            override_tags.append("SYNTHETIC VOICE")
            factors.append(
                f"SYNTHETIC VOICE OVERRIDE: Trained Model 2 RF flagged {synthetic_prob:.1f}% "
                "synthetic probability. Risk floored to >=70."
            )
    elif not rf_trained:
        override_tags.append("HEURISTIC_MODE")

    if risk_score >= 70:
        overall_risk = "HIGH"
    elif risk_score >= 40:
        overall_risk = "MEDIUM"
    else:
        overall_risk = "LOW"

    if synthetic_prob >= 65:
        factors.append(
            f"High synthetic voice probability ({synthetic_prob:.1f}%) flagged by {deepfake_result['modelInfo']['engineName']}."
        )
    elif synthetic_prob >= 35:
        factors.append(f"Elevated synthetic speech probability ({synthetic_prob:.1f}%) detected in audio spectrum.")

    if speaker_result.get("isEnrolledReferenceAvailable") and speaker_match < 50:
        factors.append(
            f"Speaker voiceprint mismatch ({speaker_match:.1f}% match vs reference {speaker_result.get('referenceSpeakerName', 'Unknown')})."
        )
    elif speaker_result.get("verificationStatus") == "MATCH":
        factors.append(
            f"Biometric voiceprint aligned with {speaker_result.get('referenceSpeakerName', 'enrolled speaker')} ({speaker_match:.1f}% match)."
        )

    for ind in active_indicators:
        if ind.get("severity") in {"high", "medium"}:
            factors.append(f"[{ind['category'].upper()}] {ind['name']}: {ind['description']}")

    if context_boost > 0:
        factors.append(
            f"High-risk session context flags applied (+{context_boost:.1f} risk boost): {', '.join(context_flags)}."
        )

    if not factors:
        factors.append(
            "Acoustic harmonics, prosody jitter, and phase coherence align with authentic human speech baseline."
        )

    if overall_risk == "HIGH":
        summary = (
            f"High Risk ({risk_score}/100, {org_profile.upper()} profile): Strong indicators of "
            "synthetic speech or speaker impersonation detected."
        )
    elif overall_risk == "MEDIUM":
        summary = (
            f"Medium Risk ({risk_score}/100, {org_profile.upper()} profile): Acoustic anomalies or "
            "inconclusive speaker match warrant secondary verification."
        )
    else:
        summary = (
            f"Low Risk ({risk_score}/100, {org_profile.upper()} profile): Audio exhibits natural "
            "prosody, harmonic structure, and acceptable phase coherence."
        )

    recommendation = _build_org_recommendation(overall_risk, org_profile)
    if clone_override_msg:
        recommendation["urgentWarning"] = clone_override_msg

    return {
        "overallRisk": overall_risk,
        "riskScore": risk_score,
        "calculationBreakdown": {
            "syntheticWeight": round(synthetic_weight, 1),
            "speakerMismatchWeight": round(mismatch_weight, 1),
            "anomalyWeight": round(anomaly_weight, 1),
            "confidenceFactor": int(deepfake_result["confidence"]),
        },
        "summaryExplanation": summary,
        "explainableKeyFactors": factors,
        "recommendedAction": recommendation,
        "overrideTags": override_tags,
    }


def _resolve_speaker_verification(
    model1_res: dict[str, Any] | None,
    reference_speaker_id: str | None,
    claimed_identity: str | None,
) -> dict[str, Any]:
    speakers = _get_merged_speakers()
    ref_speaker: dict[str, Any] | None = None

    if reference_speaker_id:
        ref_key = reference_speaker_id.strip().lower()
        for spk in speakers:
            if (
                str(spk.get("id", "")).lower() == ref_key
                or str(spk.get("name", "")).lower() == ref_key
            ):
                ref_speaker = spk
                break
    elif claimed_identity:
        claim_key = claimed_identity.strip().lower()
        for spk in speakers:
            if str(spk.get("name", "")).lower() == claim_key:
                ref_speaker = spk
                break

    if not model1_res or not model1_res.get("scores"):
        return {
            "isEnrolledReferenceAvailable": bool(ref_speaker),
            "referenceSpeakerId": ref_speaker["id"] if ref_speaker else reference_speaker_id,
            "referenceSpeakerName": ref_speaker["name"] if ref_speaker else claimed_identity,
            "speakerMatchScore": 50.0,
            "verificationStatus": "INCONCLUSIVE" if ref_speaker else "NO_REFERENCE",
            "acousticSimilarity": 50.0,
            "pitchConsistency": 50.0,
            "timbreSimilarity": 50.0,
            "disclaimer": (
                "ECAPA-TDNN speaker verification unavailable for this clip; neutral baseline applied."
            ),
        }

    scores: dict[str, float] = model1_res["scores"]
    best_name = model1_res.get("best_match") or model1_res.get("speaker") or "Unknown"
    best_score_pct = round(float(model1_res.get("similarity", 0.0)) * 100.0, 1)
    decision = str(model1_res.get("decision", "UNKNOWN"))

    # Match against requested reference speaker if its .pt embedding exists
    if ref_speaker:
        target_score: float | None = None
        for k, v in scores.items():
            if k.lower() == str(ref_speaker["name"]).lower():
                target_score = float(v)
                break

        if target_score is not None:
            match_pct = round(target_score * 100.0, 1)
            if target_score >= model1_engine.THRESHOLD and (
                best_name.lower() == str(ref_speaker["name"]).lower()
            ):
                status = "MATCH" if decision == "VERIFIED" else "INCONCLUSIVE"
            elif target_score < (model1_engine.THRESHOLD - 0.10):
                status = "MISMATCH"
            else:
                status = "INCONCLUSIVE"

            return {
                "isEnrolledReferenceAvailable": True,
                "referenceSpeakerId": ref_speaker["id"],
                "referenceSpeakerName": ref_speaker["name"],
                "speakerMatchScore": match_pct,
                "verificationStatus": status,
                "acousticSimilarity": match_pct,
                "pitchConsistency": round(min(100.0, max(10.0, match_pct * 0.96 + 4.0)), 1),
                "timbreSimilarity": match_pct,
                "disclaimer": (
                    f"SpeechBrain ECAPA-TDNN cosine verification on CPU "
                    f"(threshold {model1_engine.THRESHOLD}, margin {model1_engine.REQUIRED_MARGIN}). "
                    f"Best overall match: {best_name} ({best_score_pct}%)."
                ),
            }

    # No explicit reference speaker -> report identification result
    status = (
        "MATCH"
        if decision == "VERIFIED"
        else ("INCONCLUSIVE" if decision == "UNCERTAIN" else "NO_REFERENCE")
    )
    return {
        "isEnrolledReferenceAvailable": decision == "VERIFIED",
        "referenceSpeakerId": f"spk-{best_name.lower()}" if best_name != "Unknown" else None,
        "referenceSpeakerName": best_name if decision == "VERIFIED" else (claimed_identity or f"Best match: {best_name}"),
        "speakerMatchScore": best_score_pct,
        "verificationStatus": status,
        "acousticSimilarity": best_score_pct,
        "pitchConsistency": round(min(100.0, max(10.0, best_score_pct * 0.95 + 3.0)), 1),
        "timbreSimilarity": best_score_pct,
        "disclaimer": (
            f"Model 1 multilingual identification on CPU (decision={decision}, "
            f"margin={model1_res.get('margin', 0.0)})."
        ),
    }


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.route("/", methods=["GET"])
def root():
    return jsonify(
        {
            "service": "VoiceSecurity-Round2 Unified Backend",
            "status": "ok",
            "version": VERSION,
            "device": "cpu",
        }
    )


def _build_health_payload() -> dict[str, Any]:
    return {
        "status": "ok",
        "version": VERSION,
        "device": "cpu",
        "models": {
            "model1_ecapa": bool(model1_engine.models_loaded),
            "model2_rf": bool(is_model2_rf_loaded()),
            "dsp_forensics": True,
        },
        "enrolled_speakers": model1_engine.list_speakers(),
    }


@app.route("/health", methods=["GET"])
def health():
    return jsonify(_build_health_payload())


def _is_cloudflare_request() -> bool:
    """Return True if the request traversed a Cloudflare tunnel."""
    return bool(request.headers.get("CF-Connecting-IP"))


@app.route("/api/models/reload", methods=["POST"])
def reload_models():
    """Hot-reload Model 2 Random Forest and Model 1 .pt speaker profiles (localhost only)."""
    if _is_cloudflare_request():
        return jsonify({"detail": "Localhost only"}), 403
    rf_loaded = reload_rf_model()
    profiles = model1_engine.reload_profiles()
    payload = _build_health_payload()
    payload["reloaded"] = True
    payload["reloaded_at"] = int(time.time() * 1000)
    payload["model2_rf_reloaded"] = bool(rf_loaded)
    payload["profile_count"] = len(profiles)
    logger.info(
        "Hot-reloaded models: model2_rf=%s, enrolled_speakers=%s",
        rf_loaded,
        profiles,
    )
    return jsonify(payload), 200


@app.route("/mobile", methods=["GET"])
def mobile_page():
    """Serve the same-origin mobile phone-tap web app (zero CORS issues)."""
    return render_template("mobile.html")


@app.route("/api/stream", methods=["GET"])
def sse_stream():
    """Real-time Server-Sent Events stream pushing analysis/identify/enroll events."""
    client_q: queue.Queue[str] = queue.Queue(maxsize=64)
    with _sse_lock:
        _sse_clients.append(client_q)

    def _event_generator():
        try:
            yield ": connected\n\n"
            while True:
                try:
                    msg = client_q.get(timeout=15.0)
                    yield msg
                except queue.Empty:
                    yield ": keepalive\n\n"
        except GeneratorExit:
            pass
        finally:
            with _sse_lock:
                try:
                    _sse_clients.remove(client_q)
                except ValueError:
                    pass

    resp = Response(stream_with_context(_event_generator()), mimetype="text/event-stream")
    resp.headers["Cache-Control"] = "no-cache"
    resp.headers["X-Accel-Buffering"] = "no"
    resp.headers["Connection"] = "keep-alive"
    return resp


@app.route("/model1/identify", methods=["POST"])
def model1_identify():
    audio_file = request.files.get("audio") or request.files.get("audio_file")
    if audio_file is None:
        return jsonify({"success": False, "message": "No audio received."}), 400

    audio_bytes: bytes | None = None
    filename = audio_file.filename or "live_chunk.webm"
    try:
        audio_bytes = audio_file.read()
        result = model1_engine.identify(audio_bytes, filename=filename)
        _broadcast_sse("identify", result)
        return jsonify(result), 200
    except InsufficientSpeechError as exc:
        return jsonify({"success": False, "detail": str(exc), "message": str(exc)}), 422
    except Exception as exc:
        logger.exception("Model 1 identification failed: %s", exc)
        return (
            jsonify(
                {
                    "success": False,
                    "speaker": "Unknown",
                    "similarity": 0.0,
                    "margin": 0.0,
                    "decision": "UNKNOWN",
                    "scores": {},
                    "message": str(exc),
                }
            ),
            500,
        )
    finally:
        # Zero-retention: drop audio buffer reference immediately
        audio_bytes = None
        del audio_bytes


@app.route("/api/analyze", methods=["POST"])
def analyze_audio():
    audio_file = request.files.get("audio_file") or request.files.get("audio")
    if audio_file is None:
        return jsonify({"detail": "Missing multipart field 'audio_file'."}), 400

    reference_speaker_id = request.form.get("reference_speaker_id") or None
    claimed_identity = request.form.get("claimed_identity") or None
    raw_source = (request.form.get("source") or "desktop").strip().lower()
    source = "mobile" if raw_source == "mobile" else "desktop"
    org_profile = (request.form.get("org_profile") or "enterprise").strip().lower()
    if org_profile not in {"bank", "enterprise", "consumer"}:
        org_profile = "enterprise"

    raw_flags = request.form.get("context_flags")
    context_flags: list[str] = []
    if raw_flags:
        try:
            parsed = json.loads(raw_flags)
            if isinstance(parsed, list):
                context_flags = [str(f) for f in parsed]
        except Exception:
            context_flags = [s.strip() for s in raw_flags.split(",") if s.strip()]

    audio_bytes: bytes | None = None
    filename = audio_file.filename or "upload.wav"
    t_start = time.perf_counter()
    try:
        audio_bytes = audio_file.read()
        file_size = len(audio_bytes)
        if file_size == 0:
            return jsonify({"detail": "Uploaded audio file is empty."}), 400

        # 1) Model 2 / DSP forensics (WHETHER + WHY)
        dsp = extract_dsp_forensics(audio_bytes, filename=filename)

        # 2) Model 1 speaker verification (WHO)
        model1_res: dict[str, Any] | None = None
        try:
            model1_res = model1_engine.identify(audio_bytes, filename=filename)
        except InsufficientSpeechError as exc:
            return jsonify({"success": False, "detail": str(exc)}), 422
        except Exception as exc:
            logger.warning("Model 1 skipped during /api/analyze: %s", exc)
    except Exception as exc:
        logger.exception("Audio analysis failed: %s", exc)
        return jsonify({"detail": f"Audio analysis failed: {exc}"}), 500
    finally:
        # Zero-retention privacy purge: release raw audio buffer immediately
        audio_bytes = None
        del audio_bytes
        audio_purged_ms = round((time.perf_counter() - t_start) * 1000.0, 1)

    now_ms = int(time.time() * 1000)
    meta = dsp["metadata"]
    deepfake_result = dsp["deepfakeResult"]
    rf_trained = dsp.get("rfSyntheticProb") is not None
    speaker_result = _resolve_speaker_verification(
        model1_res=model1_res,
        reference_speaker_id=reference_speaker_id,
        claimed_identity=claimed_identity,
    )
    risk_result = _evaluate_risk_fusion(
        deepfake_result=deepfake_result,
        speaker_result=speaker_result,
        org_profile=org_profile,
        context_flags=context_flags,
        rf_trained=rf_trained,
    )

    overall_risk = risk_result["overallRisk"]
    status = (
        "ESCALATED"
        if overall_risk == "HIGH"
        else ("UNDER_INVESTIGATION" if overall_risk == "MEDIUM" else "RESOLVED")
    )

    tags = [
        f"Org: {org_profile.upper()}",
        overall_risk,
        "Zero-Retention",
    ]
    if rf_trained:
        tags.append("Model2-RF")
    else:
        tags.append("DSP-Heuristic")
    for ot in risk_result.pop("overrideTags", []):
        if ot not in tags:
            tags.append(ot)
    if model1_res and model1_res.get("decision") == "VERIFIED":
        tags.append(f"Speaker: {model1_res['speaker']}")
    for flag in context_flags[:4]:
        tags.append(flag)

    record: dict[str, Any] = {
        "id": f"INC-{now_ms}-{uuid.uuid4().hex[:6].upper()}",
        "timestamp": now_ms,
        "audioMetadata": {
            "filename": filename,
            "duration": float(meta.get("duration", 0.0)),
            "sampleRate": int(meta.get("sampleRate", 16000)),
            "channels": int(meta.get("channels", 1)),
            "fileSize": file_size,
            "format": str(meta.get("format", "wav")),
            "timestamp": now_ms,
        },
        "features": dsp["features"],
        "deepfakeResult": deepfake_result,
        "speakerResult": speaker_result,
        "riskResult": risk_result,
        "isDemoData": False,
        "status": status,
        "targetIdentityClaimed": claimed_identity or (speaker_result.get("referenceSpeakerName") or "Unclaimed"),
        "notes": (
            f"Processed strictly in RAM (audioPurgedMs={audio_purged_ms}ms, orgProfile={org_profile})."
        ),
        "tags": tags,
        "source": source,
        "audioPurgedMs": audio_purged_ms,
    }

    incidents = _read_json(INCIDENTS_FILE, [])
    if not isinstance(incidents, list):
        incidents = []
    incidents.insert(0, record)
    _write_json(INCIDENTS_FILE, incidents)

    _broadcast_sse("analysis", record)
    return jsonify(record), 200


# ---------------------------------------------------------------------------
# Incidents CRUD
# ---------------------------------------------------------------------------

@app.route("/api/incidents", methods=["GET"])
def get_incidents():
    incidents = _read_json(INCIDENTS_FILE, [])
    return jsonify(incidents if isinstance(incidents, list) else []), 200


@app.route("/api/incidents", methods=["POST"])
def create_incident():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"detail": "Invalid JSON body."}), 400

    record = dict(payload)
    if not record.get("id"):
        record["id"] = f"INC-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6].upper()}"
    if not record.get("timestamp"):
        record["timestamp"] = int(time.time() * 1000)

    incidents = _read_json(INCIDENTS_FILE, [])
    if not isinstance(incidents, list):
        incidents = []
    # Avoid duplicate IDs by replacing if already present
    incidents = [inc for inc in incidents if inc.get("id") != record["id"]]
    incidents.insert(0, record)
    _write_json(INCIDENTS_FILE, incidents)
    return jsonify(record), 200


@app.route("/api/incidents/<incident_id>", methods=["PATCH"])
def update_incident(incident_id: str):
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"detail": "Invalid JSON body."}), 400

    incidents = _read_json(INCIDENTS_FILE, [])
    if not isinstance(incidents, list):
        incidents = []

    updated = None
    for inc in incidents:
        if str(inc.get("id")) == str(incident_id):
            if "status" in payload:
                inc["status"] = payload["status"]
            if "notes" in payload:
                inc["notes"] = payload["notes"]
            if "tags" in payload and isinstance(payload["tags"], list):
                inc["tags"] = payload["tags"]
            updated = inc
            break

    if updated is None:
        return jsonify({"detail": f"Incident {incident_id} not found."}), 404

    _write_json(INCIDENTS_FILE, incidents)
    return jsonify(updated), 200


@app.route("/api/incidents/<incident_id>", methods=["DELETE"])
def delete_incident(incident_id: str):
    if _is_cloudflare_request():
        return jsonify({"detail": "Localhost only"}), 403
    incidents = _read_json(INCIDENTS_FILE, [])
    if not isinstance(incidents, list):
        incidents = []
    new_incidents = [inc for inc in incidents if str(inc.get("id")) != str(incident_id)]
    if len(new_incidents) == len(incidents):
        return jsonify({"detail": f"Incident {incident_id} not found."}), 404
    _write_json(INCIDENTS_FILE, new_incidents)
    return jsonify({"deleted": True, "id": incident_id}), 200


# ---------------------------------------------------------------------------
# Speakers API
# ---------------------------------------------------------------------------

@app.route("/api/speakers", methods=["GET"])
def get_speakers():
    return jsonify(_get_merged_speakers()), 200


@app.route("/api/speakers", methods=["POST"])
def create_speaker():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict) or not payload.get("name"):
        return jsonify({"detail": "JSON body with 'name' is required."}), 400

    name = str(payload["name"]).strip()
    speaker_id = str(payload.get("id") or f"spk-{name.lower().replace(' ', '_')}")
    entry = {
        "id": speaker_id,
        "name": name,
        "role": str(payload.get("role") or "Authorized Speaker"),
        "department": str(payload.get("department") or "General"),
        "enrolledAt": int(payload.get("enrolledAt") or time.time() * 1000),
        "sampleDuration": float(payload.get("sampleDuration") or 15.0),
        "features": payload.get("features")
        or {
            "meanPitch": 150,
            "spectralCentroid": 1800,
            "mfccProfile": [0.5, 0.4, -0.2, 0.3, 0.35, -0.1, 0.15, 0.2],
        },
    }

    meta_map = _load_speakers_meta()
    meta_map[speaker_id] = entry
    _save_speakers_meta(meta_map)
    return jsonify(entry), 200


@app.route("/api/speakers/enroll-audio", methods=["POST"])
def enroll_speaker_audio():
    name = (request.form.get("name") or "").strip()
    if not name:
        return jsonify({"detail": "Missing form field 'name'."}), 400

    role = (request.form.get("role") or "Enrolled Speaker").strip()
    department = (request.form.get("department") or "Biometric Security").strip()

    uploaded_files = request.files.getlist("audio_file") or request.files.getlist("audio")
    if not uploaded_files:
        return jsonify({"detail": "Missing multipart file field 'audio_file'."}), 400

    audio_bytes_list: list[bytes] = []
    filenames: list[str] = []
    try:
        for f in uploaded_files:
            raw = f.read()
            if raw:
                audio_bytes_list.append(raw)
                filenames.append(f.filename or "enroll.wav")
        if not audio_bytes_list:
            return jsonify({"detail": "Uploaded audio file(s) are empty."}), 400

        enroll_res = model1_engine.enroll_speaker(name, audio_bytes_list, filenames=filenames)
        dsp = extract_dsp_forensics(audio_bytes_list[0], filename=filenames[0])
    except InsufficientSpeechError as exc:
        return jsonify({"success": False, "detail": str(exc)}), 422
    except Exception as exc:
        logger.exception("Speaker audio enrollment failed: %s", exc)
        return jsonify({"detail": f"Enrollment failed: {exc}"}), 500
    finally:
        audio_bytes_list.clear()

    safe_name = enroll_res["speaker"]
    speaker_id = f"spk-{safe_name.lower()}"
    entry = {
        "id": speaker_id,
        "name": safe_name,
        "role": role,
        "department": department,
        "enrolledAt": int(time.time() * 1000),
        "sampleDuration": float(enroll_res["total_duration"]),
        "features": {
            "meanPitch": dsp["features"]["pitchF0"]["mean"],
            "spectralCentroid": dsp["features"]["spectralCentroid"],
            "mfccProfile": dsp["mfccProfile"],
        },
    }

    meta_map = _load_speakers_meta()
    meta_map[speaker_id] = entry
    _save_speakers_meta(meta_map)

    _broadcast_sse("enroll", entry)
    return jsonify({"success": True, "speaker": entry, "enrollment": enroll_res}), 200


@app.route("/api/speakers/<speaker_name>", methods=["DELETE"])
def delete_speaker(speaker_name: str):
    """Remove a speaker's .pt voiceprint, reload RAM, and prune speakers_meta.json."""
    try:
        res = model1_engine.delete_speaker(speaker_name)
    except ValueError as exc:
        return jsonify({"deleted": False, "detail": str(exc)}), 400

    meta_map = _load_speakers_meta()
    target_lower = res["speaker"].lower()
    removed_meta = False
    for k in list(meta_map.keys()):
        v = meta_map.get(k) or {}
        if (
            k.lower() in {target_lower, f"spk-{target_lower}"}
            or str(v.get("name", "")).lower() == target_lower
        ):
            meta_map.pop(k, None)
            removed_meta = True

    if removed_meta:
        _save_speakers_meta(meta_map)

    if not res["deleted"] and not removed_meta:
        return jsonify({"deleted": False, "detail": f"Speaker '{speaker_name}' not found."}), 404

    return jsonify(
        {
            "deleted": True,
            "speaker": res["speaker"],
            "enrolled_speakers": res["enrolled_speakers"],
        }
    ), 200


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, threaded=True)
