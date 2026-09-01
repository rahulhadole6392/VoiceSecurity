from flask import Flask, render_template, request, jsonify
from flask_cors import CORS
import os
import subprocess
import sys


app = Flask(__name__)
CORS(app)

# ==========================================
# SETTINGS
# ==========================================

BASE_FOLDER = "data/speakers"
MULTILINGUAL_FOLDER = "data/multilingual_speakers"

IDENTIFICATION_FOLDER = "data/live_identification"

ALLOWED_SPEAKERS = {
    "ARYAN": "Aryan",
    "SHRADDHA": "Shraddha",
    "SAKSHI": "Sakshi",
    "AYUSH": "Ayush",
    "VINIT": "Vinit",
    "MAYURESH": "Mayuresh"
}


# Create identification folder
os.makedirs(
    IDENTIFICATION_FOLDER,
    exist_ok=True
)


# ==========================================
# HOME PAGE
# ==========================================

@app.route("/")
def home():

    return render_template(
        "index.html"
    )


# ==========================================
# ENROLLMENT PAGE
# ==========================================

@app.route("/enroll/<speaker_code>")
def enrollment_page(
    speaker_code
):

    speaker_code = speaker_code.upper()

    if speaker_code not in ALLOWED_SPEAKERS:

        return "Invalid enrollment link.", 404

    speaker_name = ALLOWED_SPEAKERS[
        speaker_code
    ]

    return render_template(
        "enroll.html",
        speaker_name=speaker_name,
        speaker_code=speaker_code
    )
@app.route("/multilingual/<speaker_code>/hindi")
def hindi_enrollment_page(speaker_code):

    speaker_code = speaker_code.upper()

    if speaker_code not in ALLOWED_SPEAKERS:
        return "Invalid speaker.", 404

    speaker_name = ALLOWED_SPEAKERS[speaker_code]

    return render_template(
        "enroll.html",
        speaker_name=speaker_name,
        speaker_code=speaker_code,
        language="Hindi"
    )
@app.route(
    "/multilingual/<speaker_code>/hindi/upload",
    methods=["POST"]
)
def hindi_enrollment_upload(speaker_code):

    speaker_code = speaker_code.upper()

    if speaker_code not in ALLOWED_SPEAKERS:
        return jsonify({
            "success": False,
            "message": "Invalid speaker."
        }), 400

    speaker_name = ALLOWED_SPEAKERS[speaker_code]

    sample_number = request.form.get("sample")

    if not sample_number:
        return jsonify({
            "success": False,
            "message": "Sample number missing."
        }), 400

    hindi_folder = os.path.join(
        MULTILINGUAL_FOLDER,
        speaker_name,
        "Hindi"
    )

    os.makedirs(
        hindi_folder,
        exist_ok=True
    )

    audio_file = request.files.get("audio")

    if audio_file is None:
        return jsonify({
            "success": False,
            "message": "No audio received."
        }), 400

    filename = f"sample_{sample_number}.webm"

    file_path = os.path.join(
        hindi_folder,
        filename
    )

    audio_file.save(file_path)

    print("\n==============================")
    print("HINDI ENROLLMENT AUDIO RECEIVED")
    print(f"Speaker: {speaker_name}")
    print("Language: Hindi")
    print(f"Sample: {sample_number}")
    print(f"Saved: {file_path}")
    print("==============================")

    return jsonify({
        "success": True,
        "speaker": speaker_name,
        "language": "Hindi",
        "sample": sample_number,
        "file": file_path
    })

# ==========================================
# RECEIVE ENROLLMENT AUDIO
# ==========================================

@app.route(
    "/enroll/<speaker_code>/upload",
    methods=["POST"]
)
def enrollment_upload(
    speaker_code
):

    speaker_code = speaker_code.upper()

    if speaker_code not in ALLOWED_SPEAKERS:

        return jsonify({
            "success": False,
            "message": "Invalid speaker."
        }), 400


    speaker_name = ALLOWED_SPEAKERS[
        speaker_code
    ]


    sample_number = request.form.get(
        "sample"
    )


    if not sample_number:

        return jsonify({
            "success": False,
            "message": "Sample number missing."
        }), 400


    speaker_folder = os.path.join(
        BASE_FOLDER,
        speaker_name
    )


    os.makedirs(
        speaker_folder,
        exist_ok=True
    )


    audio_file = request.files.get(
        "audio"
    )


    if audio_file is None:

        return jsonify({
            "success": False,
            "message": "No audio received."
        }), 400


    filename = (
        f"sample_{sample_number}.webm"
    )


    file_path = os.path.join(
        speaker_folder,
        filename
    )


    audio_file.save(
        file_path
    )


    print(
        "\n=============================="
    )

    print(
        "ENROLLMENT AUDIO RECEIVED"
    )

    print(
        f"Speaker: {speaker_name}"
    )

    print(
        f"Sample: {sample_number}"
    )

    print(
        f"Saved: {file_path}"
    )

    print(
        "=============================="
    )


    return jsonify({
        "success": True,
        "speaker": speaker_name,
        "sample": sample_number,
        "file": file_path
    })


# ==========================================
# LIVE IDENTIFICATION PAGE
# ==========================================

@app.route("/identify")
def identify_page():

    return render_template(
        "identify.html"
    )


# ==========================================
# RECEIVE LIVE AUDIO
# ==========================================

@app.route(
    "/identify/upload",
    methods=["POST"]
)
def identify_upload():

    audio_file = request.files.get(
        "audio"
    )


    if audio_file is None:

        return jsonify({
            "success": False,
            "message": "No audio received."
        }), 400


    # --------------------------------------
    # Save temporary identification audio
    # --------------------------------------

    test_audio = os.path.join(
        IDENTIFICATION_FOLDER,
        "live_test.webm"
    )


    audio_file.save(
        test_audio
    )


    print(
        "\n=============================="
    )

    print(
        "LIVE IDENTIFICATION AUDIO RECEIVED"
    )

    print(
        f"Audio: {test_audio}"
    )

    print(
        "Running speaker identification..."
    )

    print(
        "=============================="
    )


    # --------------------------------------
    # Run existing identification system
    # --------------------------------------

    try:

        result = subprocess.run(
    [
        sys.executable,
        "-m",
        "tests.identify_multilingual",
        test_audio
    ],
    capture_output=True,
    text=True
)


    except Exception as error:

        print(
            "Identification process failed:"
        )

        print(error)


        return jsonify({
            "success": False,
            "message": str(error)
        }), 500


    # --------------------------------------
    # Print complete ML output
    # --------------------------------------

    print(
        result.stdout
    )


    if result.returncode != 0:

        print(
            "ERROR:"
        )

        print(
            result.stderr
        )


        return jsonify({
            "success": False,
            "message": (
                "Speaker identification failed."
            ),
            "details": result.stderr
        }), 500


    # --------------------------------------
    # Parse speaker scores
    # --------------------------------------

    scores = {}

    lines = result.stdout.splitlines()

    inside_comparison = False


    for line in lines:

        stripped = line.strip()


        if stripped == "SPEAKER COMPARISON":

            inside_comparison = True

            continue


        if inside_comparison:

            if stripped.startswith(
                "FINAL IDENTIFICATION"
            ):

                break


            if ":" in stripped:

                parts = stripped.split(
                    ":",
                    1
                )


                speaker = parts[0].strip()

                score_text = parts[1].strip()


                try:

                    score = float(
                        score_text
                    )

                    scores[speaker] = score

                except ValueError:

                    pass


    # --------------------------------------
    # Parse final result
    # --------------------------------------

    best_speaker = None
    best_score = None
    decision = "UNKNOWN"

    for line in lines:

        stripped = line.strip()


        if stripped.startswith(
            "Best match:"
        ):

            best_speaker = (
                stripped
                .split(":", 1)[1]
                .strip()
            )


        elif stripped.startswith(
            "Similarity:"
        ):

            try:

                best_score = float(
                    stripped
                    .split(":", 1)[1]
                    .strip()
                )

            except ValueError:

                pass


        elif stripped.startswith(
            "Decision:"
        ):

            decision = (
                stripped
                .split(":", 1)[1]
                .strip()
            )


    # --------------------------------------
    # Print final server result
    # --------------------------------------

    print(
        "\n=============================="
    )

    print(
        "LIVE IDENTIFICATION RESULT"
    )

    print(
        "=============================="
    )

    print(
        f"Best speaker: {best_speaker}"
    )

    print(
        f"Similarity: {best_score}"
    )

    print(
        f"Decision: {decision}"
    )

    print(
        "=============================="
    )


    # --------------------------------------
    # Send result to phone
    # --------------------------------------

    return jsonify({

        "success": True,

        "speaker": best_speaker,

        "similarity": best_score,

        "decision": decision,

        "scores": scores

    })

# ==========================================
# MODEL 1 API — MULTILINGUAL IDENTIFICATION
# ==========================================

@app.route(
    "/model1/identify",
    methods=["POST"]
)
def model1_identify():

    audio_file = request.files.get("audio")

    if audio_file is None:

        return jsonify({
            "success": False,
            "message": "No audio received."
        }), 400

    # --------------------------------------
    # Save temporary audio
    # --------------------------------------

    test_audio = os.path.join(
        IDENTIFICATION_FOLDER,
        "model1_live.webm"
    )

    audio_file.save(test_audio)

    print("\n==============================")
    print("MODEL 1 API REQUEST")
    print("==============================")
    print(f"Audio: {test_audio}")

    # --------------------------------------
    # Run multilingual Model 1
    # --------------------------------------

    try:

        result = subprocess.run(
            [
                sys.executable,
                "-m",
                "tests.identify_multilingual",
                test_audio
            ],
            capture_output=True,
            text=True
        )

    except Exception as error:

        print("Model 1 process failed:")
        print(error)

        return jsonify({
            "success": False,
            "message": str(error)
        }), 500

    # --------------------------------------
    # Show Model 1 output
    # --------------------------------------

    print(result.stdout)

    if result.returncode != 0:

        print("MODEL 1 ERROR:")
        print(result.stderr)

        return jsonify({
            "success": False,
            "message": "Model 1 identification failed.",
            "details": result.stderr
        }), 500

    lines = result.stdout.splitlines()

    # --------------------------------------
    # Parse speaker scores
    # --------------------------------------

    scores = {}

    inside_comparison = False

    for line in lines:

        stripped = line.strip()

        if stripped == "SPEAKER COMPARISON":

            inside_comparison = True
            continue

        if inside_comparison:

            if stripped == "FINAL IDENTIFICATION":

                break

            if ":" in stripped:

                parts = stripped.split(":", 1)

                speaker = parts[0].strip()
                score_text = parts[1].strip()

                try:

                    scores[speaker] = float(score_text)

                except ValueError:

                    pass

    # --------------------------------------
    # Parse final result
    # --------------------------------------

    best_speaker = None
    best_score = None
    threshold = 0.45

    second_best = None
    second_score = None
    margin = None
    required_margin = 0.05
    decision = "UNKNOWN / UNCERTAIN"

    for line in lines:

        stripped = line.strip()

        if stripped.startswith("Best match:"):

            best_speaker = (
                stripped.split(":", 1)[1].strip()
            )

        elif stripped.startswith("Similarity:"):

            try:

                best_score = float(
                    stripped.split(":", 1)[1].strip()
                )

            except ValueError:

                pass

        elif stripped.startswith("Threshold:"):

            try:

                threshold = float(
                    stripped.split(":", 1)[1].strip()
                )

            except ValueError:

                pass

        elif stripped.startswith("Second best:"):

            second_best = (
                stripped.split(":", 1)[1].strip()
            )

        elif stripped.startswith("Second score:"):

            try:

                second_score = float(
                    stripped.split(":", 1)[1].strip()
                )

            except ValueError:

                pass

        elif stripped.startswith("Margin:"):

            try:

                margin = float(
                    stripped.split(":", 1)[1].strip()
                )

            except ValueError:

                pass

        elif stripped.startswith("Required margin:"):

            try:

                required_margin = float(
                    stripped.split(":", 1)[1].strip()
                )

            except ValueError:

                pass

        elif stripped.startswith("Decision:"):

            decision = (
                stripped.split(":", 1)[1].strip()
            )

    # --------------------------------------
    # Return Model 1 result to React
    # --------------------------------------

    print("\n==============================")
    print("MODEL 1 API RESULT")
    print("==============================")
    print(f"Speaker: {best_speaker}")
    print(f"Similarity: {best_score}")
    print(f"Decision: {decision}")
    print("==============================")

    return jsonify({

        "success": True,

        "speaker": best_speaker,

        "similarity": best_score,

        "threshold": threshold,

        "second_best": second_best,

        "second_score": second_score,

        "margin": margin,

        "required_margin": required_margin,

        "decision": decision,

        "scores": scores

    })
# ==========================================
# RUN SERVER
# ==========================================

if __name__ == "__main__":

    print(
        "=============================="
    )

    print(
        "VOICE SECURITY SERVER"
    )

    print(
        "=============================="
    )

    print("Starting HTTP server...")

app.run(
    host="0.0.0.0",
    port=5000
)