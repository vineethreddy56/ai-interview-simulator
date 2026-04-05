# GrietInterview — AI Interview Simulator

> A browser-based AI-powered mock interview platform that simulates a real job interview with voice, webcam video, real-time facial emotion detection, custom-trained ML confidence scoring, and AI-generated performance reports.

**B.Tech Final Year Project — Computer Science & Engineering**

---

## What It Does

GrietInterview conducts a complete mock interview entirely in your browser. You upload your resume, select a role and interviewer persona, and the system:

- Generates personalized interview questions based on your actual skills using **Groq LLaMA 3.3 70B**
- Asks questions aloud using **Text-to-Speech** and listens to your spoken answers via **Speech Recognition**
- Tracks your **facial emotions** in real time using three neural network models (face-api.js)
- Scores your **voice confidence** using Web Audio API signal processing (RMS, WPM, filler words)
- Predicts **answer confidence** (HIGH/MEDIUM/LOW) using a **custom-trained ML model** (97–98% accuracy) running in the browser via ONNX
- Generates a detailed **performance report** with rubric-based AI scoring across 4 dimensions

No backend server required. Everything runs client-side.

---

## Quick Start

### Step 1 — Get a free Groq API key
1. Go to [console.groq.com](https://console.groq.com)
2. Sign up free → API Keys → Create Key (takes 2 minutes, no credit card)
3. Open `js/config.js` and replace:
```js
GROQ_API_KEY: 'YOUR_GROQ_API_KEY_HERE'
```

### Step 2 — Serve the project (must use a local server, not file://)

**Option A — VS Code Live Server (recommended)**
```
Install "Live Server" extension → right-click index.html → Open with Live Server
```

**Option B — Python**
```bash
cd ai-interview-simulator
python -m http.server 8080
# Open http://localhost:8080
```

**Option C — Node.js**
```bash
npx serve .
```

### Step 3 — Allow permissions
When Chrome asks, allow **Camera** and **Microphone** access.

> Use **Google Chrome** for full feature support. Firefox lacks SpeechRecognition. Safari has limited support.

---

## ML Model Setup (Optional but Recommended)

The project includes a custom-trained confidence classifier. To use the real model:

1. Open [Google Colab](https://colab.research.google.com)
2. Upload `confidence_classifier_colab.py` (included in this repo)
3. Run all cells — takes about 2 minutes
4. Download `confidence_model.onnx` and `scaler_params.json`
5. Copy both files into `js/ml/`

Without these files the app still works — it uses a rule-based fallback automatically.

---

## Project Structure

```
ai-interview-simulator/
│
├── index.html                        ← Setup / home screen
│
├── confidence_classifier_colab.py    ← ML training script (run in Google Colab)
│
├── css/
│   ├── main.css                      ← Global dark theme, CSS variables
│   ├── setup.css                     ← Setup page
│   ├── interview.css                 ← Interview screen (video panel, Q&A)
│   ├── report.css                    ← Performance report
│   └── dashboard.css                 ← Analytics dashboard + history
│
├── js/
│   ├── config.js                     ← ⚠ ADD YOUR GROQ API KEY HERE
│   ├── utils.js                      ← callGroq(), parseJSON(), storage helpers
│   ├── resume.js                     ← PDF.js text extraction + LLM resume parsing
│   ├── setup.js                      ← Setup screen logic
│   ├── tts.js                        ← Text-to-Speech (AI interviewer voice)
│   ├── stt.js                        ← Speech-to-Text (candidate voice input)
│   ├── voice-analysis.js             ← Web Audio API: RMS, WPM, filler words
│   ├── video.js                      ← WebRTC webcam + MediaRecorder
│   ├── emotion.js                    ← face-api.js: emotion detection + eye contact
│   ├── questions.js                  ← LLM question/followup/hint generation
│   ├── interview.js                  ← Main interview controller
│   ├── dashboard.js                  ← Analytics from localStorage history
│   └── ml/
│       ├── confidence_model.js       ← ONNX model loader + feature extraction
│       ├── confidence_model.onnx     ← Trained model file (add after Colab run)
│       └── scaler_params.json        ← StandardScaler parameters (add after Colab run)
│
└── pages/
    ├── interview.html                ← Interview screen
    ├── report.html                   ← Performance report page
    ├── report.js                     ← AI evaluation engine + report rendering
    ├── dashboard.html                ← Analytics dashboard
    └── history.html                  ← Past session browser
```

---

## AI and ML Components

### 1. Custom Trained ML Model — Confidence Classifier
Trained from scratch in Python (scikit-learn) to classify interview answer confidence.

| Model | Test Accuracy | F1 Score | CV Score |
|---|---|---|---|
| Logistic Regression | 98% | 0.98 | 0.97 |
| **Random Forest (selected)** | **97%** | **0.97** | **0.97** |
| Neural Network (MLP) | 96% | 0.96 | 0.94 |

- **17 hand-crafted features** extracted from answer text: filler word ratio, hedging language ratio, strong verb ratio, numerical specificity, outcome words, technical density, and more
- **Exported to ONNX** (18KB) and deployed in browser via onnxruntime-web
- **Inference time:** < 5ms per prediction
- **Training script:** `confidence_classifier_colab.py`

### 2. Facial Emotion Detection — face-api.js
Three pre-trained neural networks running on the webcam feed:

| Model | Type | Purpose |
|---|---|---|
| TinyFaceDetector | Lightweight CNN | Face bounding box detection |
| FaceExpressionNet | ResNet-based CNN | 7-class emotion classification (~82% on AffectNet) |
| FaceLandmark68TinyNet | CNN | 68 facial landmark points |

- Detects: happy, sad, angry, fearful, disgusted, surprised, neutral
- **Eye contact** estimated geometrically using landmark positions — no hardware needed
- Runs every 800ms, logs emotion per question, shows timeline in report

### 3. LLM — Groq LLaMA 3.3 70B (6 NLP Tasks)

| Task | Description |
|---|---|
| Resume Parsing | Structured JSON extraction from resume text |
| Question Generation | Role/skill-specific questions, never generic |
| Follow-up Questions | Contextual probe based on what candidate said |
| Micro-feedback | 1-2 sentence immediate feedback per answer |
| Answer Evaluation | Rubric-based scoring: depth, relevance, structure, clarity |
| Focus Area Synthesis | 3 improvement patterns across all answers |

### 4. Voice Analysis — Web Audio API
Real-time signal processing from microphone:
- **RMS amplitude** → volume percentage
- **Standard deviation** of volume → stability score
- **WPM** (words per minute) → speaking pace
- **Regex matching** → filler word count (um, uh, like, basically...)
- **Composite confidence score** = (stability × 0.5) + (WPM_score × 0.5)

### 5. Speech-to-Text — Web SpeechRecognition API
- Continuous recognition with interim results
- ~300–500ms final transcript latency
- Auto-restarts on silence while recording

### 6. Text-to-Speech — Web SpeechSynthesis API
- Prefers Google US English voice
- Rate: 0.93, Pitch: 1.05 for natural sound
- Triggers avatar ring animation while speaking

---

## Interviewer Personas

| Persona | Style | Best For |
|---|---|---|
| Alex Chen 😊 | Friendly & supportive | First-time practice, confidence building |
| Morgan Hayes 🎯 | Direct & rigorous | Mid/senior level preparation |
| Jordan Park 🏢 | FAANG-style | Big tech interview preparation |

---

## Performance Report Includes

1. Overall score — animated arc gauge (0–10)
2. Dimension bars — Depth, Relevance, Structure, Clarity
3. Emotion timeline — bar chart across full session
4. Voice analysis — WPM, confidence %, filler count, volume
5. Eye contact — % with advice
6. Focus areas — 3 AI-identified improvement patterns
7. Question review — per-question accordion with strengths, improvements, ideal answer

---

## Session Storage

All data stored in **browser localStorage** — no backend or database needed.
- Up to 20 sessions stored
- Persists across browser restarts
- Dashboard shows score trends, emotion distribution, dimension averages

---

## Technologies

| Category | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript ES6+ |
| LLM API | Groq (LLaMA 3.3 70B) — OpenAI-compatible format |
| ML Training | Python, scikit-learn, pandas, numpy, skl2onnx |
| ML Inference | ONNX Runtime Web (browser-side) |
| Computer Vision | face-api.js (TinyFaceDetector, FaceExpressionNet, FaceLandmark68Tiny) |
| PDF Parsing | PDF.js v3.11.174 |
| Voice Input | Web SpeechRecognition API |
| Voice Output | Web SpeechSynthesis API |
| Audio Analysis | Web Audio API (AudioContext, AnalyserNode) |
| Video | WebRTC getUserMedia, MediaRecorder API |
| Storage | localStorage, sessionStorage |
| Fonts | Bebas Neue, Outfit, JetBrains Mono (Google Fonts) |

---

## Browser Support

| Browser | Support |
|---|---|
| Chrome 90+ | ✅ Full (recommended) |
| Edge 90+ | ✅ Full |
| Firefox | ⚠ No SpeechRecognition (voice input disabled) |
| Safari | ⚠ Limited SpeechRecognition |

---

## Tips for Best Results

- Sit in **good lighting** for accurate emotion detection
- Look at the **camera lens** (not the screen) for eye contact tracking
- Speak at a **natural pace** (80–180 WPM) for best confidence score
- Upload a **real PDF resume** for personalized questions
- Complete **3+ sessions** to see analytics trends on the dashboard

---

## Project Info

**B.Tech Final Year Project**
Department of Computer Science & Engineering

*Built using Groq API, face-api.js, onnxruntime-web, and Web Platform APIs*
