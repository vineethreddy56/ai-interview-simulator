// ═══════════════════════════════════════
//  REPORT.JS — Evaluation Engine + Report
// ═══════════════════════════════════════

var SESSION = null;

// ── RUBRICS ───────────────────────────
var RUBRICS = {
  technical:
    'Score DEPTH (1-10): 1=no content, 3=names concept only, 5=surface explanation, 7=explains how+tradeoffs, 9=deep internals+edge cases\n' +
    'Score RELEVANCE (1-10): 1=off topic, 3=tangential, 5=partial, 7=addresses all parts, 9=full+anticipates followup\n' +
    'Score STRUCTURE (1-10): 1=impossible to follow, 3=jumps around, 5=reasonable flow, 7=clear progression, 9=perfect with examples\n' +
    'Score CLARITY (1-10): 1=unclear meaning, 3=jargon misused, 5=could be cleaner, 7=precise no confusion, 9=exceptionally clear',

  behavioral:
    'Score DEPTH (1-10) using STAR: 1=completely generic, 3=vague situation, 5=has story but thin Result, 7=full STAR with measurable result, 9=STAR+reflection+lessons\n' +
    'Score RELEVANCE (1-10): 1=unrelated, 3=loosely related, 5=related but incomplete, 7=directly proves the competency, 9=perfect story with outcomes\n' +
    'Score STRUCTURE (1-10): 1=rambling, 3=no resolution, 5=STAR phases not distinct, 7=clear STAR structure, 9=flawless STAR with punchy result\n' +
    'Score CLARITY (1-10): 1=hard to follow, 3=unclear ownership, 5=mostly clear, 7=crystal clear ownership, 9=memorable compelling narrative',

  situational:
    'Score DEPTH (1-10): 1=no explanation, 3=one step only, 5=multi-step missing stakeholders, 7=covers stakeholders+risks+comms, 9=full framework immediate+rootcause+prevention\n' +
    'Score RELEVANCE (1-10): 1=ignores scenario, 3=partial, 5=addresses but misses constraints, 7=directly addresses with constraints, 9=addresses+proactively finds related risks\n' +
    'Score STRUCTURE (1-10): 1=no order, 3=unclear priorities, 5=logical but no framework, 7=clear framework, 9=excellent framework with reasoning\n' +
    'Score CLARITY (1-10): 1=unclear what they would do, 3=vague execution, 5=somewhat specific, 7=clear exact steps, 9=confident sounds experienced'
};

// ── BOOT ─────────────────────────────
window.addEventListener('DOMContentLoaded', async function() {
  var raw = sessionStorage.getItem('interview_result');
  if (!raw) {
    document.getElementById('rpSub').textContent = 'No session found. Please complete an interview first.';
    return;
  }

  SESSION = JSON.parse(raw);
  document.getElementById('rpSub').textContent =
    SESSION.settings.name + ' · ' + SESSION.settings.role + ' · ' +
    new Date(SESSION.date).toLocaleDateString();

  // Step 1: evaluate answers
  showToast('Evaluating your answers…', 8000);
  var evals = await evaluateAllAnswers();

  // Step 2: attach evals
  SESSION.responses.forEach(function(r, i) {
    r.eval = evals[i] || makeDefaultEval();
  });

  // Step 3: focus areas (uses attached evals)
  showToast('Generating feedback…', 5000);
  var focusAreas = await generateFocusAreas();

  // Step 4: overall score — only from non-skipped main questions
  var scorable = SESSION.responses.filter(function(r) {
    return !r.isFollowup && r.answer !== '[Skipped]';
  });

  var avg = 0;
  if (scorable.length > 0) {
    var sum = scorable.reduce(function(s, r) { return s + r.eval.overall; }, 0);
    avg = parseFloat((sum / scorable.length).toFixed(1));
  }

  // Step 5: render
  renderScore(avg);
  renderDimensions(SESSION.responses.filter(function(r) { return !r.isFollowup; }));
  renderEmotionTimeline();
  renderVoiceAnalysis();
  renderEyeContact();
  renderFocusAreas(focusAreas);
  renderReviews();

  SESSION.overallScore = avg;
  SESSION.evals = evals;
  saveSession(SESSION);
  showToast('Report ready!');
});

// ── EVALUATE ALL ──────────────────────
async function evaluateAllAnswers() {
  // Sequential to avoid rate limits and make debugging easier
  var results = [];
  for (var i = 0; i < SESSION.responses.length; i++) {
    var r = SESSION.responses[i];
    try {
      var ev = await evaluateSingleAnswer(r, i);
      results.push(ev);
    } catch(err) {
      console.error('EVAL ERROR Q' + (i+1) + ':', err);
      results.push(makeDefaultEval());
    }
  }
  return results;
}

// ── EVALUATE ONE ANSWER ───────────────
async function evaluateSingleAnswer(response, idx) {
  // Skipped
  if (!response.answer || response.answer === '[Skipped]') {
    return {
      overall: 0, depth: 0, relevance: 0, structure: 0, clarity: 0,
      grade: 'Skipped', strengths: [],
      improvements: ['This question was skipped — always attempt every question in a real interview.'],
      tip: 'Skipping signals discomfort with this topic. Add it to your study list.',
      idealAnswer: 'A strong candidate always attempts an answer even when unsure, demonstrating their reasoning.'
    };
  }

  var qType  = response.type || 'technical';
  var rubric = RUBRICS[qType] || RUBRICS.technical;
  var words  = response.wordCount || (response.answer.trim().split(/\s+/).length);

  // --- CRITICAL: very explicit prompt that forces exact JSON keys ---
  var systemPrompt =
    'You are an expert interviewer for ' + SESSION.settings.role + ' roles. ' +
    'You respond ONLY with a single valid JSON object. ' +
    'Never write any text before or after the JSON. Never use markdown code fences.';

  var prompt =
    'Evaluate this interview answer and return scores as a JSON object.\n\n' +
    'ROLE: ' + SESSION.settings.role + '\n' +
    'EXPERIENCE LEVEL: ' + SESSION.settings.experience + '\n' +
    'CANDIDATE SKILLS: ' + SESSION.settings.skills + '\n\n' +
    'QUESTION (type=' + qType + ', difficulty=' + (response.difficulty || 'medium') + '):\n' +
    response.question + '\n\n' +
    'ANSWER (' + words + ' words):\n' +
    response.answer + '\n\n' +
    'RUBRIC:\n' + rubric + '\n\n' +
    'PENALTIES (apply to overall only):\n' +
    '- fewer than 20 words: -2 from overall\n' +
    '- no specific examples or numbers: -1 from overall\n\n' +
    'OVERALL SCORE = (depth * 0.35) + (relevance * 0.30) + (structure * 0.20) + (clarity * 0.15) minus any penalties. Minimum 0, maximum 10.\n\n' +
    'GRADE: overall >= 9 is "Exceptional", >= 7.5 is "Strong", >= 6 is "Adequate", >= 4 is "Weak", below 4 is "Poor"\n\n' +
    'Return this exact JSON structure with real numeric values (not the letter X):\n' +
    '{\n' +
    '  "depth": 6,\n' +
    '  "relevance": 6,\n' +
    '  "structure": 5,\n' +
    '  "clarity": 7,\n' +
    '  "overall": 6.1,\n' +
    '  "grade": "Adequate",\n' +
    '  "strengths": ["specific thing they said well"],\n' +
    '  "improvements": ["specific thing missing from their answer"],\n' +
    '  "tip": "one concrete actionable sentence naming a specific technique",\n' +
    '  "idealAnswer": "2-3 sentences on what a strong answer would cover for this question"\n' +
    '}';

  var raw = await callClaude(prompt, 1000, systemPrompt);
  console.log('=== Q' + (idx+1) + ' RAW RESPONSE ===\n' + raw + '\n=================');

  var parsed = parseJSON(raw);

  // Carefully extract each field with type-safe fallbacks
  var depth     = toScore(parsed.depth);
  var relevance = toScore(parsed.relevance);
  var structure = toScore(parsed.structure);
  var clarity   = toScore(parsed.clarity);

  // Recompute overall from dimensions — don't trust Claude's arithmetic
  var computed = (depth * 0.35) + (relevance * 0.30) + (structure * 0.20) + (clarity * 0.15);

  // Apply length penalty ourselves
  if (words < 20) computed -= 2;
  else if (words < 40) computed -= 1;

  // Cap to range
  var overall = parseFloat(Math.max(0, Math.min(10, computed)).toFixed(1));

  // Grade
  var grade =
    overall >= 9.0 ? 'Exceptional' :
    overall >= 7.5 ? 'Strong' :
    overall >= 6.0 ? 'Adequate' :
    overall >= 4.0 ? 'Weak' : 'Poor';

  return {
    overall:      overall,
    depth:        depth,
    relevance:    relevance,
    structure:    structure,
    clarity:      clarity,
    grade:        grade,
    strengths:    toArray(parsed.strengths),
    improvements: toArray(parsed.improvements),
    tip:          toString(parsed.tip),
    idealAnswer:  toString(parsed.idealAnswer)
  };
}

// ── TYPE-SAFE HELPERS ─────────────────
function toScore(val) {
  // Handles: 7, "7", "7.5", null, undefined, "N/A"
  var n = parseFloat(val);
  if (isNaN(n)) return 5; // safe middle if Claude returns garbage
  return Math.max(0, Math.min(10, n));
}

function toArray(val) {
  if (Array.isArray(val)) return val.filter(function(s) { return s && s !== '...'; });
  if (typeof val === 'string' && val.length > 3) return [val];
  return [];
}

function toString(val) {
  if (typeof val === 'string' && val.length > 3 && val !== '...') return val;
  return '';
}

function makeDefaultEval() {
  return {
    overall: 0, depth: 0, relevance: 0, structure: 0, clarity: 0,
    grade: 'Error',
    strengths: [],
    improvements: ['Evaluation failed — open browser console (F12) to see the error'],
    tip: 'Check that your API key in js/config.js is valid and has available credits.',
    idealAnswer: ''
  };
}

// ── FOCUS AREAS ───────────────────────
async function generateFocusAreas() {
  var data = SESSION.responses.map(function(r) {
    return {
      q:      r.question.substring(0, 90),
      type:   r.type,
      words:  r.wordCount || 0,
      answer: r.answer === '[Skipped]' ? '[Skipped]' : r.answer.substring(0, 200),
      overall:   r.eval ? r.eval.overall   : null,
      depth:     r.eval ? r.eval.depth     : null,
      structure: r.eval ? r.eval.structure : null,
      issues:    r.eval ? r.eval.improvements : []
    };
  });

  var systemPrompt = 'You are a career coach. Respond ONLY with a valid JSON array. No preamble, no markdown.';

  var prompt =
    'Role: ' + SESSION.settings.role + ' | Experience: ' + SESSION.settings.experience + '\n\n' +
    'Interview data:\n' + JSON.stringify(data) + '\n\n' +
    'Find 3 improvement patterns across ALL answers. Return this exact JSON array:\n' +
    '[{"title":"Short Title","problem":"Specific pattern you saw in their answers","suggestion":"Named technique or method","resources":["Resource 1","Resource 2"]}]';

  try {
    var text = await callClaude(prompt, 900, systemPrompt);
    console.log('Focus areas response:', text);
    var arr = parseJSON(text);
    if (!Array.isArray(arr) || arr.length === 0) throw new Error('bad array');
    return arr;
  } catch(e) {
    console.error('Focus areas error:', e);
    return [
      { title: 'Answer Detail', problem: 'Answers lack specific examples and measurable outcomes', suggestion: 'Use the XYZ format: Accomplished X by doing Y resulting in Z', resources: ['Google XYZ Formula', 'Levels.fyi'] },
      { title: 'Technical Depth', problem: 'Technical explanations stop at naming concepts without explaining trade-offs', suggestion: 'For every technical choice state what you chose, the alternative, and why', resources: ['System Design Primer', 'ByteByteGo'] },
      { title: 'STAR Structure', problem: 'Behavioral answers describe actions but omit quantified results', suggestion: 'End every behavioral answer with a metric: time saved, % improved, team size', resources: ['STAR Method Guide', 'Pramp.com'] }
    ];
  }
}

// ── RENDER SCORE ──────────────────────
function renderScore(avg) {
  document.getElementById('scoreNum').textContent = avg;

  var circ   = 2 * Math.PI * 94;
  var offset = circ - (avg / 10) * circ;
  setTimeout(function() {
    document.getElementById('arcFill').style.strokeDashoffset = offset;
  }, 300);

  var verdict, desc;
  if      (avg >= 9.0) { verdict = 'Exceptional 🎉'; desc = 'Outstanding. Rare depth, structure and confidence.'; }
  else if (avg >= 7.5) { verdict = 'Strong 👍';       desc = 'Strong performance with clear technical and communication skills.'; }
  else if (avg >= 6.0) { verdict = 'Adequate 📈';     desc = 'Solid foundation — work on specifics, structure and depth.'; }
  else if (avg >= 4.0) { verdict = 'Developing 💪';   desc = 'Needs more preparation. Study the focus areas below.'; }
  else                 { verdict = 'Needs Work 🔧';   desc = 'Significant gaps identified. Follow the focus areas carefully.'; }

  document.getElementById('scoreVerdict').textContent = verdict;
  document.getElementById('scoreDesc').textContent    = desc;
}

// ── RENDER DIMENSIONS ─────────────────
function renderDimensions(responses) {
  var keys   = ['depth', 'relevance', 'structure', 'clarity'];
  var labels = { depth: 'Depth', relevance: 'Relevance', structure: 'Structure', clarity: 'Clarity' };

  var scored = responses.filter(function(r) { return r.eval && r.answer !== '[Skipped]'; });

  document.getElementById('dimsGrid').innerHTML = keys.map(function(k) {
    var avg = 0;
    if (scored.length > 0) {
      avg = parseFloat((scored.reduce(function(s,r) { return s + (r.eval[k] || 0); }, 0) / scored.length).toFixed(1));
    }
    return '<div class="dim-item">' +
      '<div class="dim-lbl">' + labels[k] + '<span>' + avg + '/10</span></div>' +
      '<div class="dim-track"><div class="dim-fill" style="width:0%" data-w="' + (avg*10) + '%"></div></div>' +
      '</div>';
  }).join('');

  setTimeout(function() {
    document.querySelectorAll('.dim-fill').forEach(function(el) { el.style.width = el.dataset.w; });
  }, 500);
}

// ── RENDER EMOTION TIMELINE ───────────
function renderEmotionTimeline() {
  var container = document.getElementById('emotionTimeline');
  var allLogs = [];
  (SESSION.emotionPerQ || []).filter(Boolean).forEach(function(q, qi) {
    (q.log || []).forEach(function(e) { allLogs.push({ emotion: e.emotion, qi: qi }); });
  });

  if (!allLogs.length) {
    container.innerHTML = '<div style="color:var(--tx2);font-size:.9em;text-align:center;padding:20px">No emotion data — camera or emotion detection was disabled.</div>';
    return;
  }

  var buckets = [];
  var bSize   = Math.max(1, Math.floor(allLogs.length / 60));
  for (var i = 0; i < allLogs.length; i += bSize) {
    var chunk = allLogs.slice(i, i + bSize);
    var counts = {};
    chunk.forEach(function(e) { counts[e.emotion] = (counts[e.emotion] || 0) + 1; });
    var top = Object.entries(counts).sort(function(a,b) { return b[1]-a[1]; })[0];
    buckets.push({ emotion: top[0], count: top[1] });
  }

  var trackHtml = buckets.map(function(b, idx) {
    var h  = 20 + Math.min(60, b.count * 8);
    var qi = Math.floor(idx / (60 / Math.max(SESSION.emotionPerQ.length, 1))) + 1;
    return '<div class="em-segment" data-em="' + b.emotion + '" style="height:' + h + 'px" title="' + b.emotion + ' Q' + qi + '"></div>';
  }).join('');

  var used = [];
  allLogs.forEach(function(e) { if (used.indexOf(e.emotion) < 0) used.push(e.emotion); });
  var legendHtml = used.map(function(em) {
    return '<div class="em-leg-item"><div class="em-leg-dot" style="background:' + (CONFIG.EMOTION_COLORS[em] || '#888') + '"></div>' + em + '</div>';
  }).join('');

  var perQ = (SESSION.emotionPerQ || []).map(function(q, i) {
    if (!q) return '';
    var dom = q.dominant || 'neutral';
    return '<span style="font-family:var(--font-mono);font-size:.74em;color:var(--tx2)">Q' + (i+1) + ': <span style="color:' + (CONFIG.EMOTION_COLORS[dom] || '#888') + ';font-weight:600">' + dom + '</span></span>';
  }).join(' · ');

  container.innerHTML =
    '<div style="font-size:.8em;color:var(--tx2);margin-bottom:12px">Per question: ' + (perQ || 'N/A') + '</div>' +
    '<div class="emotion-track">' + trackHtml + '</div>' +
    '<div class="em-legend">' + legendHtml + '</div>';
}

// ── RENDER VOICE ANALYSIS ─────────────
function renderVoiceAnalysis() {
  var all = (SESSION.voicePerQ || []).filter(Boolean);
  if (!all.length) return;

  var avgOf = function(k) { return Math.round(all.reduce(function(s,v) { return s+(v[k]||0); }, 0) / all.length); };
  var sumOf  = function(k) { return all.reduce(function(s,v) { return s+(v[k]||0); }, 0); };

  document.getElementById('vaWPM').textContent     = avgOf('wpm') || '–';
  document.getElementById('vaConf').textContent    = avgOf('confidence') ? avgOf('confidence') + '%' : '–';
  document.getElementById('vaFillers').textContent = sumOf('fillers');

  var eyeData = (SESSION.emotionPerQ || []).filter(Boolean);
  if (eyeData.length) {
    var avgEye = Math.round(eyeData.reduce(function(s,e) { return s+(e.eyeContactPct||0); }, 0) / eyeData.length);
    document.getElementById('vaEye').textContent = avgEye + '%';
  }
}

// ── RENDER EYE CONTACT ────────────────
function renderEyeContact() {
  var eyeData = (SESSION.emotionPerQ || []).filter(Boolean);
  if (!eyeData.length) return;
  var avg = Math.round(eyeData.reduce(function(s,e) { return s+(e.eyeContactPct||0); }, 0) / eyeData.length);
  document.getElementById('eyePct').textContent    = avg + '%';
  document.getElementById('eyePct').style.color    = avg >= 60 ? 'var(--ok)' : avg >= 35 ? 'var(--warn)' : 'var(--err)';
  document.getElementById('eyeTxt').textContent    =
    avg >= 70 ? 'Excellent eye contact throughout.' :
    avg >= 50 ? 'Good eye contact. Look at the camera lens more consistently.' :
    avg >= 30 ? 'Moderate. Avoid glancing at notes or screen while speaking.' :
                'Low eye contact. Practice looking at the camera — signals confidence.';
}

// ── RENDER FOCUS AREAS ────────────────
function renderFocusAreas(areas) {
  document.getElementById('focusGrid').innerHTML = areas.map(function(f) {
    return '<div class="focus-card">' +
      '<h3>' + f.title + '</h3>' +
      '<p><strong>Pattern:</strong> ' + f.problem + '</p>' +
      '<p><strong>Fix:</strong> ' + f.suggestion + '</p>' +
      '<div class="resource-row">' +
      (f.resources || []).map(function(r) { return '<span class="res-tag">📚 ' + r + '</span>'; }).join('') +
      '</div></div>';
  }).join('');
}

// ── RENDER REVIEWS ────────────────────
function renderReviews() {
  document.getElementById('reviewList').innerHTML = SESSION.responses.map(function(r, i) {
    var ev    = r.eval || makeDefaultEval();
    var score = ev.overall;
    var grade = ev.grade || '';

    var scoreColor =
      score >= 7.5 ? 'var(--ok)'   :
      score >= 6.0 ? 'var(--warn)' :
      score >= 4.0 ? '#f97316'     : 'var(--err)';

    var qShort   = r.question.length > 90 ? r.question.substring(0, 90) + '…' : r.question;
    var ansShort = r.answer === '[Skipped]'
      ? '<em>Skipped</em>'
      : '"' + r.answer.substring(0, 400) + (r.answer.length > 400 ? '…' : '') + '"';

    var em = (SESSION.emotionPerQ || [])[i];
    var emBadge = (em && em.dominant)
      ? '<span style="font-size:.7em;padding:2px 8px;border-radius:20px;background:rgba(0,0,0,.3);color:' + (CONFIG.EMOTION_COLORS[em.dominant] || '#888') + ';font-family:var(--font-mono)">' + em.dominant + '</span>'
      : '';

    // Mini dimension sparkbars
    var sparkBars = ['depth','relevance','structure','clarity'].map(function(d) {
      var v = ev[d] || 0;
      var c = v >= 7 ? 'var(--ok)' : v >= 5 ? 'var(--warn)' : 'var(--err)';
      return '<div style="flex:1;text-align:center">' +
        '<div style="height:4px;background:var(--card2);border-radius:2px;margin-bottom:3px">' +
        '<div style="width:' + (v*10) + '%;height:100%;background:' + c + ';border-radius:2px"></div></div>' +
        '<div style="font-family:var(--font-mono);font-size:.65em;color:var(--tx2)">' + d.substring(0,3) + ' ' + v + '</div>' +
        '</div>';
    }).join('');

    var strengthsHtml    = ev.strengths.length
      ? ev.strengths.map(function(s) { return '<li>' + s + '</li>'; }).join('')
      : '<li style="color:var(--tx3);font-style:italic">No notable strengths identified</li>';
    var improvementsHtml = ev.improvements.length
      ? ev.improvements.map(function(s) { return '<li>' + s + '</li>'; }).join('')
      : '<li>Keep practicing</li>';

    var idealBlock = ev.idealAnswer
      ? '<div style="margin-top:14px;padding:14px;background:rgba(0,229,255,.06);border:1px solid rgba(0,229,255,.2);border-radius:8px">' +
        '<div style="font-size:.7em;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--accent);margin-bottom:8px">What a strong answer covers</div>' +
        '<div style="font-size:.88em;color:var(--tx);line-height:1.7">' + ev.idealAnswer + '</div></div>'
      : '';

    var voiceHtml = r.voice
      ? '<div style="margin-top:12px;display:flex;gap:7px;flex-wrap:wrap">' +
        '<span style="font-family:var(--font-mono);font-size:.73em;color:var(--tx2);padding:3px 9px;background:var(--card2);border-radius:6px">' + (r.voice.wpm||0) + ' wpm</span>' +
        '<span style="font-family:var(--font-mono);font-size:.73em;color:var(--tx2);padding:3px 9px;background:var(--card2);border-radius:6px">' + (r.voice.confidence||0) + '% conf</span>' +
        '<span style="font-family:var(--font-mono);font-size:.73em;color:var(--tx2);padding:3px 9px;background:var(--card2);border-radius:6px">' + (r.voice.fillers||0) + ' fillers</span>' +
        '<span style="font-family:var(--font-mono);font-size:.73em;color:var(--tx2);padding:3px 9px;background:var(--card2);border-radius:6px">' + (r.wordCount||0) + ' words</span>' +
        '</div>'
      : '';

    return '<div class="review-card" id="rv' + i + '">' +
      '<div class="review-head" onclick="document.getElementById(\'rv' + i + '\').classList.toggle(\'open\')">' +
        '<div class="rv-qnum">Q' + (i+1) + (r.isFollowup ? ' ↳' : '') + '</div>' +
        '<div class="rv-q">' + qShort + '</div>' +
        emBadge +
        '<div class="rv-score" style="color:' + scoreColor + '">' + score + '</div>' +
        '<div class="rv-chevron">▾</div>' +
      '</div>' +
      '<div class="review-body">' +
        '<div style="margin-bottom:12px;display:flex;align-items:center;gap:10px">' +
          '<span style="font-family:var(--font-mono);font-size:.72em;padding:3px 10px;border-radius:20px;border:1px solid ' + scoreColor + '55;color:' + scoreColor + '">' + grade + '</span>' +
        '</div>' +
        '<div style="display:flex;gap:8px;padding:10px;background:var(--card2);border-radius:8px;margin-bottom:12px">' + sparkBars + '</div>' +
        '<div class="my-answer">' + ansShort + '</div>' +
        '<div class="fb-cols">' +
          '<div class="fb-col str"><h4>Strengths</h4><ul>' + strengthsHtml + '</ul></div>' +
          '<div class="fb-col imp"><h4>Improve</h4><ul>' + improvementsHtml + '</ul></div>' +
        '</div>' +
        '<div class="tip-row"><strong>💡 Tip</strong><p>' + (ev.tip || 'Keep practicing with structured examples.') + '</p></div>' +
        idealBlock +
        voiceHtml +
      '</div>' +
    '</div>';
  }).join('');
}
