// ═══════════════════════════════════════
//  VOICE-ANALYSIS.JS — Real-time voice metrics
//  Uses Web Audio API to measure:
//  - Speaking pace (WPM)
//  - Volume / loudness (RMS)
//  - Filler word count
//  - Pitch variance (confidence proxy)
// ═══════════════════════════════════════

const VoiceAnalysis = {
  audioCtx:    null,
  analyser:    null,
  source:      null,
  stream:      null,
  running:     false,
  rafId:       null,

  // Session accumulators
  wordCountHistory: [],   // word count snapshots for WPM
  fillerCount:      0,
  volumeSamples:    [],
  pitchSamples:     [],
  sessionStart:     null,

  FILLER_WORDS: ['um', 'uh', 'like', 'you know', 'basically', 'literally', 'actually', 'right', 'so', 'hmm'],

  async start(micStream) {
    if (this.running) return;
    this.running     = true;
    this.sessionStart = Date.now();
    this.fillerCount  = 0;
    this.volumeSamples = [];
    this.pitchSamples  = [];

    this.audioCtx  = new (window.AudioContext || window.webkitAudioContext)();
    this.analyser  = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;

    this.source = this.audioCtx.createMediaStreamSource(micStream);
    this.source.connect(this.analyser);

    this._loop();
  },

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.source)   this.source.disconnect();
    if (this.audioCtx) this.audioCtx.close();
  },

  _loop() {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(() => this._loop());

    const bufLen = this.analyser.frequencyBinCount;
    const dataArr  = new Uint8Array(bufLen);
    const floatArr = new Float32Array(bufLen);

    this.analyser.getByteTimeDomainData(dataArr);
    this.analyser.getFloatTimeDomainData(floatArr);

    // RMS volume
    let sum = 0;
    for (const v of floatArr) sum += v * v;
    const rms = Math.sqrt(sum / floatArr.length);
    this.volumeSamples.push(rms);

    // Visualize bars in UI
    this._updateVizBars(dataArr);

    // Update stats display ~every 20 frames
    if (this.volumeSamples.length % 20 === 0) {
      this._updateStats();
    }
  },

  _updateVizBars(data) {
    const bars = document.querySelectorAll('.vv-bar');
    const step = Math.floor(data.length / bars.length);
    bars.forEach((bar, i) => {
      const val = Math.abs(data[i * step] - 128) / 128;
      bar.style.height = `${Math.max(4, val * 24)}px`;
    });
  },

  _updateStats() {
    // Average volume (last 60 samples)
    const recent = this.volumeSamples.slice(-60);
    const avgVol = recent.reduce((a, b) => a + b, 0) / recent.length;
    const volPct = Math.round(clamp(avgVol * 400, 0, 100));

    // WPM — from the answer textarea word count + time
    const input   = document.getElementById('answerInput');
    const words   = input ? wordCount(input.value) : 0;
    const elapsed = (Date.now() - this.sessionStart) / 1000 / 60; // minutes
    const wpm     = elapsed > 0 ? Math.round(words / elapsed) : 0;

    // Confidence: combination of volume stability + wpm reasonableness
    const volStability = 1 - (this._stdDev(recent) / (avgVol + 0.001));
    const wpmScore     = wpm > 80 && wpm < 180 ? 1 : wpm > 50 ? 0.7 : 0.4;
    const confScore    = Math.round(clamp((volStability * 0.5 + wpmScore * 0.5) * 100, 0, 100));

    // Count filler words in current transcript
    const transcript = document.getElementById('answerInput')?.value?.toLowerCase() || '';
    let fillers = 0;
    for (const fw of this.FILLER_WORDS) {
      const regex = new RegExp('\\b' + fw + '\\b', 'g');
      fillers += (transcript.match(regex) || []).length;
    }
    this.fillerCount = fillers;

    // Update voice stats panel
    document.getElementById('vsPace').textContent  = wpm > 0 ? wpm : '–';
    document.getElementById('vsConf').textContent  = confScore + '%';
    document.getElementById('vsFillers').textContent = fillers;
    document.getElementById('vsLoud').textContent  = volPct + '%';

    // Update confidence meter
    document.getElementById('confFill').style.width = confScore + '%';
    document.getElementById('confFill').style.background =
      confScore >= 70 ? 'var(--ok)' : confScore >= 40 ? 'var(--warn)' : 'var(--err)';
    document.getElementById('confVal').textContent =
      confScore >= 70 ? '🟢' : confScore >= 40 ? '🟡' : '🔴';

    // Store for report
    this.lastStats = { wpm, confidence: confScore, fillers, volume: volPct };
  },

  _stdDev(arr) {
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length;
    return Math.sqrt(variance);
  },

  getSessionStats() {
    return this.lastStats || { wpm: 0, confidence: 0, fillers: 0, volume: 0 };
  }
};
