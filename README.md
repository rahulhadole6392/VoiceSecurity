# Voice Security

An AI-powered voice security prototype for **speaker identification and real-time voice threat monitoring**.

The current system combines a React-based security dashboard with a Flask API and a multilingual speaker-identification pipeline using **ECAPA-TDNN** and **Silero VAD**.

---

## 🚀 Current Features

* 🎙️ Real-time microphone-based voice capture
* 👤 Speaker identification using ECAPA-TDNN
* 🌐 Multilingual speaker profiles
* 🔊 Voice Activity Detection using Silero VAD
* 📊 Speaker similarity scoring
* 🛡️ Risk-level assessment in the web dashboard
* 📈 Real-time risk timeline visualization
* 🔌 Frontend-to-Model API integration
* 💻 GPU acceleration when CUDA is available
* 📁 Pre-enrolled speaker embeddings

---

## 🏗️ System Architecture

```text
                 ┌─────────────────────┐
                 │   User Microphone   │
                 └──────────┬──────────┘
                            │
                            ▼
                 ┌─────────────────────┐
                 │   React Frontend    │
                 │    Vite Dashboard   │
                 └──────────┬──────────┘
                            │
                     HTTP API Request
                            │
                            ▼
                 ┌─────────────────────┐
                 │    Flask Backend    │
                 │      Port 5000      │
                 └──────────┬──────────┘
                            │
                            ▼
                 ┌─────────────────────┐
                 │   Silero VAD        │
                 │ Speech Detection    │
                 └──────────┬──────────┘
                            │
                            ▼
                 ┌─────────────────────┐
                 │    ECAPA-TDNN       │
                 │ Speaker Embedding   │
                 └──────────┬──────────┘
                            │
                            ▼
                 ┌─────────────────────┐
                 │ Speaker Profiles    │
                 │   + Similarity      │
                 └──────────┬──────────┘
                            │
                            ▼
                 ┌─────────────────────┐
                 │ Identification +    │
                 │ Risk Assessment     │
                 └──────────┬──────────┘
                            │
                            ▼
                 ┌─────────────────────┐
                 │   Security UI       │
                 └─────────────────────┘
```

---

## 📂 Project Structure

```text
VoiceSecurity-Final/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── services/
│   │   └── types/
│   ├── public/
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── .env.example
│
├── model1/
│   ├── app/
│   │   ├── app.py
│   │   └── templates/
│   │
│   ├── audio/
│   │   ├── preprocessing.py
│   │   ├── vad.py
│   │   └── __init__.py
│   │
│   ├── embeddings/
│   │   └── multilingual/
│   │
│   ├── models/
│   │   └── speaker_model.py
│   │
│   ├── tests/
│   │   └── identify_multilingual.py
│   │
│   └── requirements.txt
│
├── .gitignore
└── README.md
```

---

## 🧠 Model 1 — Speaker Identification

Model 1 uses **ECAPA-TDNN** to generate speaker embeddings from incoming speech.

The live audio is first processed through **Silero VAD** to identify speech regions. The selected speech segment is then passed through ECAPA-TDNN to generate a 192-dimensional speaker embedding.

The embedding is compared against the enrolled speaker profiles using cosine similarity.

### Current decision logic

```text
Live Audio
    ↓
Speech Detection
    ↓
ECAPA-TDNN Embedding
    ↓
Compare with Speaker Profiles
    ↓
Similarity Score
    ↓
Threshold + Margin
    ↓
Speaker Identification
```

The current prototype uses:

```text
Similarity Threshold = 0.45
Required Margin      = 0.05
```

---

## 👤 Enrolled Speaker Profiles

The current demonstration repository contains multilingual speaker embeddings for:

* Aryan
* Mayuresh
* Sakshi
* Shraddha

The embeddings are stored under:

```text
model1/embeddings/multilingual/
```

---

## ⚙️ Requirements

### Frontend

* Node.js
* npm

### Model 1

* Python 3.x
* PyTorch
* Torchaudio
* SpeechBrain
* Silero VAD
* Flask
* Flask-CORS
* NumPy
* SoundFile
* PyYAML
* HyperPyYAML

The complete Python dependencies are listed in:

```text
model1/requirements.txt
```

---

# 🛠️ Installation

## 1. Clone the repository

```bash
git clone https://github.com/mayureshkhansole2007-byte/VoiceSecurity-Final.git
cd VoiceSecurity-Final
```

---

## 2. Set up Model 1

Navigate to the Model 1 directory:

```bash
cd model1
```

Create and activate a Python virtual environment:

### Windows

```powershell
python -m venv .venv
.venv\Scripts\activate
```

Install dependencies:

```powershell
pip install -r requirements.txt
```

---

## 3. Start the Flask server

From:

```text
VoiceSecurity-Final/model1
```

run:

```powershell
python app/app.py
```

The server runs on:

```text
http://127.0.0.1:5000
```

---

## 4. Start the Frontend

Open a **second terminal**.

Navigate to:

```powershell
cd frontend
```

Install frontend dependencies:

```powershell
npm install
```

Start the development server:

```powershell
npm run dev
```

The dashboard will be available at:

```text
http://localhost:3000
```

---

# 🔌 API

## Model 1 Speaker Identification

### Endpoint

```text
POST /model1/identify
```

### Request

Multipart form-data:

```text
audio = <audio file>
```

### Example

```bash
curl -X POST \
  http://127.0.0.1:5000/model1/identify \
  -F "audio=@sample.webm"
```

### Response

```json
{
  "success": true,
  "speaker": "Mayuresh",
  "similarity": 0.6041,
  "decision": "IDENTIFIED AS Mayuresh",
  "threshold": 0.45,
  "second_best": "Sakshi",
  "second_score": 0.1147,
  "margin": 0.4894,
  "required_margin": 0.05
}
```

---

# 🔄 Frontend ↔ Backend

The frontend communicates with Model 1 through:

```text
frontend/src/services/apiClient.ts
```

The Model 1 endpoint is:

```text
/model1/identify
```

The frontend captures the microphone audio, sends the audio chunk to Flask, receives the identification result, and updates the live security dashboard.

---

# 📊 Example Detection Flow

```text
Microphone
    ↓
5-second live recording
    ↓
WebM audio chunk
    ↓
POST /model1/identify
    ↓
Flask receives audio
    ↓
Silero VAD
    ↓
ECAPA-TDNN
    ↓
Speaker embedding
    ↓
Profile comparison
    ↓
Similarity + margin calculation
    ↓
Identification result
    ↓
React dashboard update
```

---

# 🔐 Security & Runtime Notes

This repository is currently a **hackathon prototype**.

The Flask development server is intended for local demonstration and testing rather than production deployment.

Runtime files such as:

```text
.venv/
node_modules/
__pycache__/
.env.local
temporary live recordings
```

are excluded from version control.

The ECAPA-TDNN pretrained model is retrieved through the SpeechBrain model source rather than being committed as large model-weight files to this repository.

---

# 🔮 Future Development

The planned next stage is to integrate an **anti-spoofing/deepfake detection model** with the existing speaker-identification pipeline.

The intended architecture is:

```text
              Live Voice
                  │
                  ▼
          ┌───────────────┐
          │ Speaker       │
          │ Identification│
          └───────┬───────┘
                  │
                  ▼
          ┌───────────────┐
          │ Anti-Spoofing │
          │ Detection     │
          └───────┬───────┘
                  │
                  ▼
          ┌───────────────┐
          │ Risk Fusion   │
          └───────┬───────┘
                  │
                  ▼
          Security Dashboard
```

This will allow the system to evaluate both:

1. **Who is speaking?**
2. **Is the voice potentially spoofed or synthetic?**

---

## 🎯 Project Goal

The long-term goal is to develop a voice-security system capable of combining **speaker identity verification, anti-spoofing analysis, and real-time security risk assessment** into a unified monitoring interface.

---

## 👥 Team

Developed as a student hackathon project.

The repository is structured into independent frontend and ML components to simplify development, testing, and future model integration.
