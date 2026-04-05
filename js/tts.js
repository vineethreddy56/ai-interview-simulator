// ═══════════════════════════════════════
//  TTS.JS — Text-to-Speech (AI Interviewer voice)
// ═══════════════════════════════════════

const TTS = {
  synth:    window.speechSynthesis,
  speaking: false,
  enabled:  true,
  voice:    null,

  // Initialize — pick best available voice
  init() {
    const loadVoices = () => {
      const voices = this.synth.getVoices();
      // Prefer Google US English or any US English
      this.voice =
        voices.find(v => v.name.includes('Google') && v.lang === 'en-US') ||
        voices.find(v => v.lang === 'en-US') ||
        voices.find(v => v.lang.startsWith('en')) ||
        voices[0] || null;
    };
    loadVoices();
    this.synth.addEventListener('voiceschanged', loadVoices);
  },

  // Speak text, call onEnd when done
  speak(text, { onEnd = null, rate = 0.93, pitch = 1.05 } = {}) {
    if (!this.enabled || !this.synth) {
      if (onEnd) onEnd();
      return;
    }
    this.synth.cancel();

    const utter = new SpeechSynthesisUtterance(text);
    utter.rate   = rate;
    utter.pitch  = pitch;
    utter.volume = 1;
    if (this.voice) utter.voice = this.voice;

    utter.onstart = () => {
      this.speaking = true;
      document.getElementById('avatarRings')?.classList.add('speaking');
      document.getElementById('waveform')?.classList.add('active');
      setPhase('speaking');
    };

    utter.onend = () => {
      this.speaking = false;
      document.getElementById('avatarRings')?.classList.remove('speaking');
      document.getElementById('waveform')?.classList.remove('active');
      if (onEnd) onEnd();
    };

    utter.onerror = () => {
      this.speaking = false;
      document.getElementById('avatarRings')?.classList.remove('speaking');
      document.getElementById('waveform')?.classList.remove('active');
      if (onEnd) onEnd();
    };

    this.synth.speak(utter);
  },

  // Speak and return a Promise
  speakAsync(text, opts = {}) {
    return new Promise(res => this.speak(text, { ...opts, onEnd: res }));
  },

  stop() {
    this.synth.cancel();
    this.speaking = false;
    document.getElementById('avatarRings')?.classList.remove('speaking');
    document.getElementById('waveform')?.classList.remove('active');
  }
};

// Initialize on load
TTS.init();
