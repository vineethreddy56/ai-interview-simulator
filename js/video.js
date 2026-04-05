// ═══════════════════════════════════════
//  VIDEO.JS — WebRTC Webcam Management
// ═══════════════════════════════════════

const Video = {
  stream:      null,
  cameraOn:    false,
  micOn:       false,
  recorder:    null,
  chunks:      [],
  recording:   false,

  // ── START CAMERA ─────────────────────
  async startCamera() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
        audio: true
      });

      const video = document.getElementById('candidateVideo');
      video.srcObject = this.stream;

      this.cameraOn = true;
      this.micOn    = true;

      // Hide "off" state
      document.getElementById('videoOffState').style.display = 'none';

      // Update button states
      document.getElementById('btnToggleCam').textContent   = '📹 Camera On';
      document.getElementById('btnToggleCam').classList.add('active');
      document.getElementById('btnToggleMic').textContent   = '🎤 Mic On';
      document.getElementById('btnToggleMic').classList.add('active');

      // Start audio analysis
      const audioTrack = this.stream;
      await VoiceAnalysis.start(this.stream);

      // Start recording
      this.startRecording();

      return this.stream;
    } catch (err) {
      console.error('Camera access error:', err);
      if (err.name === 'NotAllowedError') {
        showToast('⚠️ Camera access denied. Enable in browser settings.');
      } else {
        showToast('⚠️ Could not access camera: ' + err.message);
      }
      document.getElementById('videoOffState').style.display = 'flex';
      return null;
    }
  },

  // ── TOGGLE CAMERA ─────────────────────
  toggleCamera() {
    if (!this.stream) return;
    const videoTrack = this.stream.getVideoTracks()[0];
    if (!videoTrack) return;

    this.cameraOn = !this.cameraOn;
    videoTrack.enabled = this.cameraOn;

    const btn = document.getElementById('btnToggleCam');
    if (this.cameraOn) {
      btn.textContent = '📹 Camera On';
      btn.classList.add('active');
      document.getElementById('videoOffState').style.display = 'none';
    } else {
      btn.textContent = '📷 Camera Off';
      btn.classList.remove('active');
      document.getElementById('videoOffState').style.display = 'flex';
    }
  },

  // ── TOGGLE MIC ────────────────────────
  toggleMic() {
    if (!this.stream) return;
    const audioTrack = this.stream.getAudioTracks()[0];
    if (!audioTrack) return;

    this.micOn = !this.micOn;
    audioTrack.enabled = this.micOn;

    const btn = document.getElementById('btnToggleMic');
    btn.textContent = this.micOn ? '🎤 Mic On' : '🔇 Mic Off';
    btn.classList.toggle('active', this.micOn);
  },

  // ── START RECORDING ───────────────────
  startRecording() {
    if (!this.stream || this.recording) return;
    try {
      this.chunks  = [];
      this.recorder = new MediaRecorder(this.stream, {
        mimeType: 'video/webm;codecs=vp9,opus'
      });

      this.recorder.ondataavailable = e => {
        if (e.data.size > 0) this.chunks.push(e.data);
      };

      this.recorder.start(1000); // collect data every second
      this.recording = true;
    } catch (err) {
      console.warn('MediaRecorder not supported:', err);
    }
  },

  // ── STOP & GET RECORDING ──────────────
  stopRecording() {
    return new Promise(res => {
      if (!this.recorder || !this.recording) { res(null); return; }

      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: 'video/webm' });
        this.recording = false;
        res(blob);
      };

      this.recorder.stop();
    });
  },

  // ── STOP ALL ──────────────────────────
  stop() {
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    VoiceAnalysis.stop();
  }
};

// Button functions wired to HTML onclick
function toggleCamera()  { Video.toggleCamera(); }
function toggleMic()     { Video.toggleMic(); }
function toggleEmotionDetection() {
  const on = Emotion.toggle();
  const btn = document.getElementById('btnToggleEmotion');
  btn.textContent = on ? '😐 Emotion On' : '😐 Emotion Off';
  btn.classList.toggle('active', on);
}
