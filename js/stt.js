// ═══════════════════════════════════════
//  STT.JS — Speech-to-Text (Candidate voice input)
// ═══════════════════════════════════════

const STT = {
  recognition: null,
  recording:   false,
  enabled:     true,
  transcript:  '',

  init() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      console.warn('STT: SpeechRecognition not supported in this browser');
      return false;
    }

    this.recognition = new SR();
    this.recognition.continuous    = true;
    this.recognition.interimResults = true;
    this.recognition.lang          = 'en-US';

    this.recognition.onresult = (e) => {
      let interim = '';
      let final   = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t + ' ';
        else interim += t;
      }
      if (final) {
        const input = document.getElementById('answerInput');
        if (input) {
          input.value += final;
          onAnswerType(); // update word count
        }
        this.transcript += final;
      }
    };

    this.recognition.onerror = (e) => {
      if (e.error !== 'aborted') {
        showToast('⚠️ Voice input error: ' + e.error);
      }
      this.stopRecording();
    };

    this.recognition.onend = () => {
      if (this.recording) {
        // Auto-restart if we're still supposed to be recording
        try { this.recognition.start(); } catch(e) {}
      }
    };

    return true;
  },

  startRecording() {
    if (!this.recognition) {
      showToast('⚠️ Voice input not supported in this browser. Use Chrome.');
      return;
    }
    if (this.recording) return;
    this.recording = true;
    this.transcript = '';
    try {
      this.recognition.start();
    } catch(e) {
      // Already started
    }

    // Update UI
    const btn = document.getElementById('btnVoice');
    if (btn) {
      btn.textContent = '⏹ Stop';
      btn.classList.add('recording-active');
    }
    document.getElementById('voiceViz')?.classList.add('active');
    setPhase('recording');
  },

  stopRecording() {
    if (!this.recording) return;
    this.recording = false;
    try {
      this.recognition.stop();
    } catch(e) {}

    // Update UI
    const btn = document.getElementById('btnVoice');
    if (btn) {
      btn.textContent = '🎤 Voice';
      btn.classList.remove('recording-active');
    }
    document.getElementById('voiceViz')?.classList.remove('active');
    setPhase('listening');
  },

  toggle() {
    if (this.recording) this.stopRecording();
    else this.startRecording();
  }
};
