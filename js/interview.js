// ═══════════════════════════════════════
//  INTERVIEW.JS — Main Interview Controller
//  Orchestrates: questions, TTS, STT, timer,
//  video, emotion, voice analysis, submission
// ═══════════════════════════════════════

// ── STATE ─────────────────────────────
let S = {
  settings:       null,
  questions:      [],
  responses:      [],
  currentIdx:     0,
  currentQ:       null,
  followupMode:   false,
  timerInterval:  null,
  timerRemaining: 180,
  isPaused:       false,
  isReady:        false,
  emotionPerQ:    [],  // emotion summary per question
  voicePerQ:      [],  // voice stats per question
};

// ── INIT ──────────────────────────────
async function init() {
  // Load settings from setup page
  const raw = sessionStorage.getItem('interview_settings');
  if (!raw) {
    showToast('⚠️ No session found. Redirecting…');
    setTimeout(() => window.location.href = '../index.html', 1500);
    return;
  }
  S.settings = JSON.parse(raw);

  // Set persona UI
  const persona = CONFIG.PERSONAS[S.settings.persona];
  document.getElementById('avatarEmoji').textContent = persona.emoji;
  document.getElementById('avatarName').textContent  = persona.name;
  document.getElementById('avatarRole').textContent  = persona.role;
  document.getElementById('hintFrom').textContent    = persona.shortName;

  // Init modules
  TTS.enabled = S.settings.ttsEnabled;
  STT.enabled = S.settings.sttEnabled;
  STT.init();

  // Load ML confidence model (non-blocking)
  ConfidenceModel.load();

  // Start camera if enabled
  if (S.settings.videoEnabled) {
    await Video.startCamera();
    if (S.settings.emotionEnabled) {
      await Emotion.start();
    }
  } else {
    document.getElementById('videoOffState').style.display = 'flex';
  }

  // Generate questions
  setPhase('thinking');
  document.getElementById('qText').innerHTML = '<span class="spin"></span> Generating your personalized questions…';

  S.questions = await generateQuestions(S.settings);
  buildProgressDots();

  // Start first question
  loadQuestion(0);
}

// ── PHASE BADGE ───────────────────────
function setPhase(p) {
  const el = document.getElementById('phaseBadge');
  if (!el) return;
  const map = {
    speaking:   ['speaking',   'Speaking'],
    listening:  ['listening',  'Listening'],
    thinking:   ['thinking',   'Thinking…'],
    evaluating: ['evaluating', 'Evaluating'],
    idle:       ['idle',       'Ready'],
    recording:  ['recording',  '● REC'],
  };
  const [cls, txt] = map[p] || map.idle;
  el.className = `phase-badge ${cls}`;
  el.textContent = txt;
}

// ── PROGRESS DOTS ─────────────────────
function buildProgressDots() {
  const container = document.getElementById('tbProgress');
  container.innerHTML = S.questions.map((_, i) =>
    `<div class="tb-dot" id="td${i}"></div>`
  ).join('');
  updateProgressDots();
}

function updateProgressDots() {
  S.questions.forEach((_, i) => {
    const d = document.getElementById(`td${i}`);
    if (!d) return;
    d.className = 'tb-dot';
    if (i < S.currentIdx) d.classList.add('done');
    if (i === S.currentIdx) d.classList.add('active');
  });
  document.getElementById('tbQnum').textContent =
    `${S.currentIdx + 1}/${S.settings.count}`;
}

// ── LOAD QUESTION ─────────────────────
function loadQuestion(idx) {
  S.currentIdx   = idx;
  S.followupMode = false;
  S.currentQ     = S.questions[idx];

  // Reset UI
  document.getElementById('answerInput').value    = '';
  document.getElementById('answerInput').disabled = true;
  document.getElementById('btnSubmit').disabled   = true;
  document.getElementById('btnVoice').disabled    = true;
  document.getElementById('btnPause').disabled    = true;
  document.getElementById('hintPanel').classList.remove('visible');
  document.getElementById('microFeedback').classList.remove('visible');
  onAnswerType();
  updateProgressDots();
  Emotion.resetForQuestion();

  // Badges
  document.getElementById('qMeta').innerHTML =
    `<span class="q-badge ${S.currentQ.type}">${S.currentQ.type}</span>
     <span class="q-badge ${S.currentQ.difficulty}">${S.currentQ.difficulty}</span>`;

  // Action buttons
  document.getElementById('btnReplay').style.display = S.settings.ttsEnabled ? 'flex' : 'none';
  document.getElementById('btnHint').style.display   = S.settings.hintsEnabled ? 'flex' : 'none';
  document.getElementById('btnSkip').style.display   = 'flex';

  // Submit label
  document.getElementById('btnSubmit').textContent =
    idx < S.settings.count - 1 ? 'Submit Answer →' : 'Finish Interview →';

  // Start timer
  S.timerRemaining = S.currentQ.timeSeconds || 180;
  S.isPaused = false;
  updateTimerDisplay();
  clearInterval(S.timerInterval);
  S.timerInterval = setInterval(tickTimer, 1000);

  // Typewriter + TTS
  setPhase('speaking');
  typewrite(document.getElementById('qText'), S.currentQ.question, 25, () => {
    if (S.settings.ttsEnabled) {
      TTS.speak(S.currentQ.question, { onEnd: enableAnswering });
    } else {
      enableAnswering();
    }
  });
}

// ── ENABLE ANSWERING ──────────────────
function enableAnswering() {
  setPhase('listening');
  document.getElementById('answerInput').disabled = false;
  document.getElementById('answerInput').focus();
  document.getElementById('btnSubmit').disabled = false;
  document.getElementById('btnPause').disabled  = false;
  if (S.settings.sttEnabled && STT.recognition) {
    document.getElementById('btnVoice').disabled = false;
  }
}

// ── TIMER ─────────────────────────────
function tickTimer() {
  if (S.isPaused) return;
  S.timerRemaining--;
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const el = document.getElementById('timerPill');
  el.textContent = formatTime(S.timerRemaining);
  el.className   = 'timer-pill';
  if (S.timerRemaining <= 30)  el.classList.add('danger');
  else if (S.timerRemaining <= 60) el.classList.add('warn');
}

function togglePause() {
  S.isPaused = !S.isPaused;
  document.getElementById('btnPause').textContent = S.isPaused ? '▶ Resume' : '⏸ Pause';
  if (S.isPaused) TTS.stop();
}

// ── WORD COUNT / CONFIDENCE ───────────
function onAnswerType() {
  const text  = document.getElementById('answerInput').value.trim();
  const words = wordCount(text);

  const el = document.getElementById('wordCountEl');
  el.textContent = words + ' words';
  el.className   = 'word-count';
  if (words >= 80) el.classList.add('good');
  else if (words >= 30) el.classList.add('low');

  document.getElementById('btnSubmit').disabled = words < 5;

  // Trigger ML confidence model prediction (debounced)
  updateMLConfidence(text);
}

// ── SUBMIT ANSWER ─────────────────────
async function submitAnswer() {
  const answer = document.getElementById('answerInput').value.trim();
  if (wordCount(answer) < 5) {
    showToast('⚠️ Please give a more complete answer (min 5 words)');
    return;
  }

  if (STT.recording) STT.stopRecording();
  clearInterval(S.timerInterval);

  // Capture emotion + voice stats for this question
  const emotionSummary = Emotion.getSessionSummary();
  const voiceStats     = VoiceAnalysis.getSessionStats();
  S.emotionPerQ.push(emotionSummary);
  S.voicePerQ.push(voiceStats);

  // Save response
  const response = {
    question:    S.currentQ.question,
    type:        S.currentQ.type,
    difficulty:  S.currentQ.difficulty,
    answer,
    wordCount:   wordCount(answer),
    isFollowup:  S.followupMode,
    emotion:     emotionSummary,
    voice:       voiceStats,
    timeUsed:    (S.currentQ.timeSeconds || 180) - S.timerRemaining
  };
  S.responses.push(response);

  // Disable inputs
  document.getElementById('answerInput').disabled = true;
  document.getElementById('btnSubmit').disabled   = true;
  document.getElementById('btnVoice').disabled    = true;

  // Micro-feedback
  if (S.settings.microEnabled) {
    setPhase('evaluating');
    const persona = CONFIG.PERSONAS[S.settings.persona];
    const micro = await generateMicroFeedback(S.currentQ.question, answer, persona.name);
    if (micro) {
      document.getElementById('microText').textContent = micro;
      document.getElementById('microFeedback').classList.add('visible');
      if (S.settings.ttsEnabled) await TTS.speakAsync(micro);
      await sleep(1200);
    }
  }

  // Follow-up
  if (S.settings.followupEnabled && !S.followupMode) {
    await handleFollowup(response);
  } else {
    nextOrFinish();
  }
}

// ── FOLLOW-UP ─────────────────────────
async function handleFollowup(response) {
  setPhase('thinking');
  const persona = CONFIG.PERSONAS[S.settings.persona];
  const followupQ = await generateFollowup(response.question, response.answer, persona.systemStyle);

  if (!followupQ) { nextOrFinish(); return; }

  S.followupMode = true;
  S.currentQ = {
    question:    followupQ,
    type:        'followup',
    difficulty:  'medium',
    hint:        'Expand on what you said previously with a specific example.',
    timeSeconds: 120
  };

  // Reset UI for follow-up
  document.getElementById('answerInput').value    = '';
  document.getElementById('answerInput').disabled = true;
  document.getElementById('btnSubmit').disabled   = true;
  document.getElementById('microFeedback').classList.remove('visible');
  document.getElementById('hintPanel').classList.remove('visible');

  document.getElementById('qMeta').innerHTML = `<span class="q-badge followup">Follow-up</span>`;
  document.getElementById('btnSubmit').textContent =
    S.currentIdx < S.settings.count - 1 ? 'Submit Answer →' : 'Finish Interview →';

  S.timerRemaining = 120;
  updateTimerDisplay();
  clearInterval(S.timerInterval);
  S.timerInterval = setInterval(tickTimer, 1000);

  setPhase('speaking');
  typewrite(document.getElementById('qText'), followupQ, 25, () => {
    if (S.settings.ttsEnabled) {
      TTS.speak('Follow-up question: ' + followupQ, { onEnd: enableAnswering });
    } else {
      enableAnswering();
    }
  });
}

// ── NEXT OR FINISH ────────────────────
function nextOrFinish() {
  if (S.currentIdx < S.settings.count - 1) {
    loadQuestion(S.currentIdx + 1);
  } else {
    finishInterview();
  }
}

async function finishInterview() {
  clearInterval(S.timerInterval);
  TTS.stop();
  Video.stop();
  Emotion.stop();

  if (S.settings.ttsEnabled) {
    await TTS.speakAsync(
      `Great work ${S.settings.name}. That completes your interview. Let me prepare your performance report.`
    );
  }

  showToast('✅ Interview complete! Generating your report…');

  // Build session object and save
  const sessionData = {
    id:           S.settings.sessionId,
    date:         new Date().toISOString(),
    settings:     S.settings,
    responses:    S.responses,
    emotionPerQ:  S.emotionPerQ,
    voicePerQ:    S.voicePerQ,
  };

  sessionStorage.setItem('interview_result', JSON.stringify(sessionData));

  setTimeout(() => {
    window.location.href = 'report.html';
  }, 800);
}

// ── HINT ──────────────────────────────
async function requestHint() {
  const panel = document.getElementById('hintPanel');
  if (panel.classList.contains('visible')) {
    panel.classList.remove('visible');
    return;
  }
  document.getElementById('hintText').innerHTML = '<span class="spin"></span>';
  panel.classList.add('visible');

  let hint = S.currentQ.hint;
  if (!hint) hint = await generateHint(S.currentQ.question);

  document.getElementById('hintText').textContent = hint;
  if (S.settings.ttsEnabled) TTS.speak(hint, {});
}

// ── REPLAY ────────────────────────────
function replayQuestion() {
  if (TTS.speaking) { TTS.stop(); return; }
  TTS.speak(S.currentQ.question, { onEnd: () => setPhase('listening') });
}

// ── SKIP ─────────────────────────────
function skipQuestion() {
  S.responses.push({
    question:   S.currentQ.question,
    type:       S.currentQ.type,
    difficulty: S.currentQ.difficulty,
    answer:     '[Skipped]',
    wordCount:  0,
    isFollowup: S.followupMode,
    emotion:    null,
    voice:      null
  });
  clearInterval(S.timerInterval);
  showToast('⏭ Question skipped');
  nextOrFinish();
}

// ── VOICE TOGGLE ─────────────────────
function toggleVoice() { STT.toggle(); }

// ── END SESSION ───────────────────────
function confirmEnd() {
  if (confirm('End interview early? Progress will be saved.')) {
    finishInterview();
  }
}

// ── BOOT ─────────────────────────────
window.addEventListener('DOMContentLoaded', init);

// ── ML CONFIDENCE UPDATE (called every ~1s via debounce) ──────
var _confDebounce = null;
function updateMLConfidence(text) {
  clearTimeout(_confDebounce);
  if (!text || text.split(/\s+/).length < 8) return;
  _confDebounce = setTimeout(async function() {
    var result = await getAnswerConfidence(text);
    var score  = result.score;

    // Update confidence fill bar
    var fill = document.getElementById('confFill');
    var val  = document.getElementById('confVal');
    if (fill) {
      fill.style.width      = score + '%';
      fill.style.background = score >= 70 ? 'var(--ok)' : score >= 45 ? 'var(--warn)' : 'var(--err)';
    }
    if (val) {
      val.textContent = score >= 70 ? '🟢' : score >= 45 ? '🟡' : '🔴';
    }

    // Update voice stats panel too
    var vsConf = document.getElementById('vsConf');
    if (vsConf) vsConf.textContent = score + '%';

    // Store for report
    S.lastMLConfidence = result;
    console.log('ML confidence:', result.label, score + '%', '(' + result.modelUsed + ')');
  }, 800);
}
