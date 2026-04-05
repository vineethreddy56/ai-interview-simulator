// ═══════════════════════════════════════
//  EMOTION.JS — Facial Emotion Detection
//  Uses face-api.js (TinyFaceDetector + expressions)
//  Also tracks eye contact via landmark positions
// ═══════════════════════════════════════

const Emotion = {
  running:       false,
  modelsLoaded:  false,
  intervalId:    null,
  enabled:       true,

  // Per-question tracking
  emotionLog:    [],   // [{time, emotion, confidence, eyeContact}]
  eyeContactPct: 0,
  eyeContactFrames: 0,
  totalFrames:   0,

  // ── LOAD MODELS ──────────────────────
  async loadModels() {
    if (this.modelsLoaded) return true;
    try {
      showToast('🧠 Loading emotion detection models…');
      const MODEL_URL = CONFIG.FACE_API_MODELS;
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL)
      ]);
      this.modelsLoaded = true;
      showToast('✅ Emotion models ready');
      return true;
    } catch (err) {
      console.error('face-api load error:', err);
      showToast('⚠️ Emotion models unavailable (CDN issue)');
      return false;
    }
  },

  // ── START DETECTION ───────────────────
  async start() {
    if (!this.enabled) return;
    const ok = await this.loadModels();
    if (!ok) return;

    this.running = true;
    this.emotionLog = [];
    this.eyeContactFrames = 0;
    this.totalFrames = 0;

    // Run detection every 800ms (balance accuracy vs performance)
    this.intervalId = setInterval(() => this._detect(), 800);
  },

  stop() {
    this.running = false;
    clearInterval(this.intervalId);
  },

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.start();
    else this.stop();
    return this.enabled;
  },

  // ── DETECT FRAME ─────────────────────
  async _detect() {
    if (!this.running) return;

    const video  = document.getElementById('candidateVideo');
    const canvas = document.getElementById('faceCanvas');
    if (!video || !canvas || video.readyState < 2) return;

    // Match canvas to video size
    canvas.width  = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    try {
      const result = await faceapi
        .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 224 }))
        .withFaceLandmarks(true)
        .withFaceExpressions();

      if (!result) {
        this._updateHUD(null, false);
        return;
      }

      // ── EMOTION ──
      const exprs   = result.expressions;
      const topEm   = Object.entries(exprs).sort((a, b) => b[1] - a[1])[0];
      const emotion = topEm[0];
      const emConf  = topEm[1];

      // ── EYE CONTACT ──
      // Simple heuristic: check if nose tip is roughly centered in the frame
      // and eyes are roughly level (person looking at camera vs away)
      const landmarks = result.landmarks;
      const eyeContact = this._checkEyeContact(landmarks, canvas.width, canvas.height);

      this.totalFrames++;
      if (eyeContact) this.eyeContactFrames++;

      const eyeContactPct = Math.round((this.eyeContactFrames / this.totalFrames) * 100);
      this.eyeContactPct  = eyeContactPct;

      // Log
      this.emotionLog.push({
        time:       Date.now(),
        emotion,
        confidence: emConf,
        eyeContact
      });

      // Draw face box (subtle)
      this._drawFaceBox(ctx, result.detection.box, emotion);

      // Update HUD
      this._updateHUD(emotion, eyeContact, eyeContactPct);

    } catch (err) {
      // Silent — detection errors are normal (face not in frame, etc.)
    }
  },

  // ── EYE CONTACT HEURISTIC ─────────────
  _checkEyeContact(landmarks, frameW, frameH) {
    try {
      // Get key points
      const nose    = landmarks.getNose();
      const leftEye  = landmarks.getLeftEye();
      const rightEye = landmarks.getRightEye();

      if (!nose?.length || !leftEye?.length || !rightEye?.length) return false;

      const noseTip  = nose[3]; // tip of nose
      const lEyeCenter = this._avgPoint(leftEye);
      const rEyeCenter = this._avgPoint(rightEye);

      // Eye level difference (if head is tilted, eyes won't be level)
      const eyeLevelDiff = Math.abs(lEyeCenter.y - rEyeCenter.y);
      const eyeSpan      = Math.abs(lEyeCenter.x - rEyeCenter.x);

      // Nose should be roughly centered between eyes horizontally
      const eyeMidX      = (lEyeCenter.x + rEyeCenter.x) / 2;
      const noseOffset   = Math.abs(noseTip.x - eyeMidX);

      const isLevel     = eyeLevelDiff < eyeSpan * 0.2;  // eyes roughly level
      const isCentered  = noseOffset < eyeSpan * 0.3;     // nose roughly centered

      return isLevel && isCentered;
    } catch {
      return false;
    }
  },

  _avgPoint(pts) {
    const x = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const y = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    return { x, y };
  },

  // ── DRAW FACE BOX ─────────────────────
  _drawFaceBox(ctx, box, emotion) {
    const color = CONFIG.EMOTION_COLORS[emotion] || '#00e5ff';
    ctx.strokeStyle = color;
    ctx.lineWidth   = 1.5;
    ctx.globalAlpha = 0.6;
    ctx.strokeRect(box.x, box.y, box.width, box.height);
    ctx.globalAlpha = 1;
  },

  // ── UPDATE HUD ────────────────────────
  _updateHUD(emotion, eyeContact, eyePct = 0) {
    const dot      = document.getElementById('emotionDot');
    const text     = document.getElementById('emotionText');
    const eyeFill  = document.getElementById('eyeFill');

    if (!emotion) {
      if (text) text.textContent = 'no face';
      if (dot)  dot.style.background = '#666';
      return;
    }

    const color = CONFIG.EMOTION_COLORS[emotion] || '#00e5ff';
    if (dot)  dot.style.background = color;
    if (text) text.textContent = `${emotion} ${eyeContact ? '👁' : ''}`;

    // Eye contact bar
    if (eyeFill) {
      eyeFill.style.width = eyePct + '%';
      eyeFill.style.background = eyePct > 60 ? 'var(--ok)' : eyePct > 30 ? 'var(--warn)' : 'var(--err)';
    }
  },

  // ── GET SESSION SUMMARY ───────────────
  getSessionSummary() {
    if (!this.emotionLog.length) return null;

    // Count emotion frequency
    const counts = {};
    for (const entry of this.emotionLog) {
      counts[entry.emotion] = (counts[entry.emotion] || 0) + 1;
    }

    // Dominant emotion
    const dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'neutral';

    return {
      dominant,
      counts,
      eyeContactPct:  this.eyeContactPct,
      log:            this.emotionLog,
      totalFrames:    this.totalFrames
    };
  },

  // ── RESET FOR NEW QUESTION ────────────
  resetForQuestion() {
    this.emotionLog    = [];
    this.eyeContactFrames = 0;
    this.totalFrames   = 0;
  }
};
