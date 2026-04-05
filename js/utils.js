// ═══════════════════════════════════════
//  UTILS.JS — Shared helpers
//  API: Groq (OpenAI-compatible format)
// ═══════════════════════════════════════

// ── TOAST ─────────────────────────────
function showToast(msg, duration) {
  duration = duration || 3500;
  var el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(function() { el.classList.remove('show'); }, duration);
}

// ── TYPEWRITER ────────────────────────
function typewrite(el, text, speed, onDone) {
  speed = speed || 22;
  el.innerHTML = '';
  var cursor = document.createElement('span');
  cursor.className = 'cursor-blink';
  var i = 0;
  var iv = setInterval(function() {
    el.textContent = text.substring(0, i);
    el.appendChild(cursor);
    i++;
    if (i > text.length) {
      clearInterval(iv);
      el.textContent = text;
      if (onDone) onDone();
    }
  }, speed);
  return iv;
}

// ── SLEEP ─────────────────────────────
function sleep(ms) {
  return new Promise(function(r) { setTimeout(r, ms); });
}

// ── FILE TO BASE64 ────────────────────
function fileToBase64(file) {
  return new Promise(function(res, rej) {
    var reader = new FileReader();
    reader.onload  = function(e) { res(e.target.result.split(',')[1]); };
    reader.onerror = rej;
    reader.readAsDataURL(file);
  });
}

// ── WORD COUNT ────────────────────────
function wordCount(text) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

// ── FORMAT TIME ───────────────────────
function formatTime(seconds) {
  var abs = Math.abs(seconds);
  var m   = Math.floor(abs / 60);
  var s   = abs % 60;
  var str = m + ':' + (s < 10 ? '0' : '') + s;
  return seconds < 0 ? '-' + str : str;
}

// ── CLAMP ─────────────────────────────
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// ── ROBUST JSON PARSER ────────────────
// Handles: ```json blocks, preamble text, smart quotes
function parseJSON(text) {
  if (!text || typeof text !== 'string') throw new Error('parseJSON: empty input');

  // 1. Extract from ```json ... ``` or ``` ... ```
  var fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) {
    try { return JSON.parse(fenceMatch[1].trim()); } catch(e) {}
  }

  // 2. Find first { or [ and last } or ] and parse that slice
  var firstBrace   = text.indexOf('{');
  var firstBracket = text.indexOf('[');
  var start = -1;
  if (firstBrace >= 0 && firstBracket >= 0) start = Math.min(firstBrace, firstBracket);
  else if (firstBrace   >= 0) start = firstBrace;
  else if (firstBracket >= 0) start = firstBracket;

  if (start >= 0) {
    var end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
    if (end >= start) {
      try { return JSON.parse(text.substring(start, end + 1)); } catch(e) {}
    }
  }

  // 3. Strip fences + smart quotes, try whole string
  var clean = text
    .replace(/```json/g, '').replace(/```/g, '')
    .replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'")
    .trim();
  return JSON.parse(clean);
}

// ── GROQ API CALL ─────────────────────
// Groq uses OpenAI-compatible format:
//   POST https://api.groq.com/openai/v1/chat/completions
//   Authorization: Bearer <key>
//   Body: { model, messages: [{role, content}], max_tokens, temperature }
// ─────────────────────────────────────
async function callClaude(prompt, maxTokens, systemPrompt) {
  // Note: function kept as callClaude throughout codebase for compatibility
  maxTokens = maxTokens || 1500;

  // Guard: warn if key not set
  if (!CONFIG.GROQ_API_KEY || CONFIG.GROQ_API_KEY === 'YOUR_GROQ_API_KEY_HERE') {
    throw new Error('Groq API key not set — open js/config.js and paste your key from console.groq.com');
  }

  // Build messages array — Groq uses OpenAI format
  var messages = [];

  // System prompt goes as first message with role "system"
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }

  messages.push({ role: 'user', content: prompt });

  var body = {
    model:       CONFIG.MODEL,
    messages:    messages,
    max_tokens:  maxTokens,
    temperature: 0.3   // lower = more consistent/deterministic output
  };

  var res = await fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: {
      'Content-Type':  'application/json',
      'Authorization': 'Bearer ' + CONFIG.GROQ_API_KEY
    },
    body: JSON.stringify(body)
  });

  // Full error logging so you can see exactly what went wrong in F12
  if (!res.ok) {
    var errText = await res.text();
    var errMsg  = 'Groq API ' + res.status;
    try {
      var errJson = JSON.parse(errText);
      errMsg = (errJson.error && errJson.error.message) ? errJson.error.message : errMsg;
    } catch(e) {
      errMsg = errText.substring(0, 300) || errMsg;
    }
    console.error('=== GROQ API ERROR ===');
    console.error('Status  :', res.status);
    console.error('Model   :', CONFIG.MODEL);
    console.error('Message :', errMsg);
    console.error('Full    :', errText);
    console.error('======================');
    throw new Error(errMsg);
  }

  var data = await res.json();

  // OpenAI-compatible response format:
  // data.choices[0].message.content
  if (!data.choices || !data.choices[0] || !data.choices[0].message) {
    console.error('Unexpected Groq response format:', data);
    throw new Error('Unexpected response format from Groq');
  }

  var content = data.choices[0].message.content;
  if (!content || !content.trim()) {
    throw new Error('Empty response from Groq model');
  }

  return content.trim();
}

// ── STORAGE ───────────────────────────
function saveSession(sessionData) {
  var sessions = getSessions().filter(function(s) { return s.id !== sessionData.id; });
  sessions.unshift(sessionData);
  localStorage.setItem('nexus_sessions', JSON.stringify(sessions.slice(0, 20)));
}

function getSessions() {
  try { return JSON.parse(localStorage.getItem('nexus_sessions') || '[]'); }
  catch(e) { return []; }
}

// ── SESSION ID ────────────────────────
function genSessionId() {
  return Date.now() + '_' + Math.random().toString(36).substr(2, 8);
}
