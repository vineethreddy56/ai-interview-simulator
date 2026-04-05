// ═══════════════════════════════════════
//  SETUP.JS — Setup screen logic
// ═══════════════════════════════════════

// Persona notes
const PERSONA_NOTES = {
  alex:   'Alex creates a warm, encouraging environment — perfect for building confidence.',
  morgan: 'Morgan is direct and rigorous. Expects precise, structured answers with depth.',
  jordan: 'Jordan runs FAANG-style interviews — scalability, edge cases, and leadership depth.'
};

let selectedPersona = 'alex';

// ── PERSONA SELECTION ─────────────────
function selectPersona(key, el) {
  document.querySelectorAll('.persona-tile').forEach(t => t.classList.remove('selected'));
  el.classList.add('selected');
  selectedPersona = key;
  document.getElementById('personaNote').textContent = PERSONA_NOTES[key];
}

// ── GET ALL SETTINGS ──────────────────
function getSettings() {
  return {
    name:        document.getElementById('candidateName').value.trim() || 'Candidate',
    role:        document.getElementById('targetRole').value,
    experience:  document.getElementById('experience').value,
    skills:      document.getElementById('skillsInput').value.trim(),
    type:        document.getElementById('interviewType').value,
    count:       parseInt(document.getElementById('questionCount').value),
    company:     document.getElementById('companyStyle').value,
    persona:     selectedPersona,
    ttsEnabled:      document.getElementById('togTTS').classList.contains('on'),
    sttEnabled:      document.getElementById('togSTT').classList.contains('on'),
    videoEnabled:    document.getElementById('togVideo').classList.contains('on'),
    emotionEnabled:  document.getElementById('togEmotion').classList.contains('on'),
    hintsEnabled:    document.getElementById('togHints').classList.contains('on'),
    followupEnabled: document.getElementById('togFollowup').classList.contains('on'),
    resumeData:  window._resumeData || null,
    sessionId:   genSessionId(),
    startTime:   Date.now()
  };
}

// ── START INTERVIEW ───────────────────
async function startInterview() {
  const settings = getSettings();

  // Validate
  if (!settings.skills) {
    showToast('⚠️ Please add your skills before starting');
    return;
  }

  const btn = document.getElementById('startBtn');
  btn.disabled = true;
  btn.querySelector('.btn-start-text').textContent = 'GENERATING QUESTIONS…';

  try {
    // Save settings to sessionStorage for interview page
    sessionStorage.setItem('interview_settings', JSON.stringify(settings));

    // Navigate to interview page
    window.location.href = 'pages/interview.html';
  } catch (err) {
    console.error(err);
    showToast('❌ Error starting interview. Check your API key.');
    btn.disabled = false;
    btn.querySelector('.btn-start-text').textContent = 'BEGIN INTERVIEW SESSION';
  }
}
