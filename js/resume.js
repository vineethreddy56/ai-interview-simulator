// ═══════════════════════════════════════
//  RESUME.JS — Resume upload & AI parsing
//
//  Strategy: Extract text from PDF using PDF.js
//  (browser-side, no server needed), then send
//  plain text to Claude. Works with all models.
// ═══════════════════════════════════════

var dropZone        = document.getElementById('dropZone');
var resumeFileInput = document.getElementById('resumeFile');

// ── DRAG & DROP ───────────────────────
dropZone.addEventListener('dragover', function(e) {
  e.preventDefault();
  dropZone.classList.add('dragover');
});
dropZone.addEventListener('dragleave', function() {
  dropZone.classList.remove('dragover');
});
dropZone.addEventListener('drop', function(e) {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  var file = e.dataTransfer.files[0];
  if (file) processResume(file);
});
resumeFileInput.addEventListener('change', function(e) {
  var file = e.target.files[0];
  if (file) processResume(file);
});

// ── MAIN ENTRY POINT ──────────────────
async function processResume(file) {
  var inner = dropZone.querySelector('.drop-inner');
  if (inner) inner.innerHTML =
    '<div class="drop-icon-big"><span class="spin"></span></div>' +
    '<div class="drop-main">Reading resume…</div>';

  showToast('📄 Extracting resume text…');

  try {
    // Step 1: Extract raw text from the file
    var text = await extractText(file);

    if (!text || text.trim().length < 30) {
      throw new Error('Could not read text from file — only ' + text.length + ' chars extracted');
    }

    console.log('Extracted ' + text.length + ' chars from resume');
    showToast('🧠 Parsing skills with AI…');

    // Step 2: Send plain text to Claude
    var parsed = await parseWithClaude(text, file.name);

    // Step 3: Show results
    showResumeSuccess(file.name, parsed);
    showToast('✅ Resume parsed! Skills extracted.');

  } catch (err) {
    console.error('Resume parse failed:', err.message);

    // Restore drop zone
    if (inner) inner.innerHTML =
      '<div class="drop-icon-big">⬆</div>' +
      '<div class="drop-main">Drop resume here or click to browse</div>' +
      '<div class="drop-types">PDF · DOC · TXT supported</div>';

    showToast('⚠️ Could not read resume (' + err.message.substring(0, 60) + ') — enter skills manually');
  }
}

// ── EXTRACT TEXT FROM FILE ────────────
async function extractText(file) {
  var name = file.name.toLowerCase();

  if (name.endsWith('.pdf')) {
    return await extractFromPDF(file);
  } else {
    // TXT, DOC (as text), etc — just read as text
    return await readAsText(file);
  }
}

// ── PDF TEXT EXTRACTION via PDF.js ────
async function extractFromPDF(file) {
  // Load PDF.js from CDN if not already loaded
  if (!window.pdfjsLib) {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    // Set worker
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  var arrayBuffer = await readAsArrayBuffer(file);
  var pdf         = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  var allText = '';
  for (var i = 1; i <= pdf.numPages; i++) {
    var page    = await pdf.getPage(i);
    var content = await page.getTextContent();
    var pageText = content.items.map(function(item) { return item.str; }).join(' ');
    allText += pageText + '\n';
  }

  return allText.trim();
}

// ── SEND TEXT TO CLAUDE ───────────────
async function parseWithClaude(resumeText, fileName) {
  var systemPrompt =
    'You are a resume parser. You respond ONLY with a valid JSON object. ' +
    'Never write any text before or after the JSON. Never use markdown code fences.';

  var prompt =
    'Parse this resume and return a JSON object.\n\n' +
    'Return this exact structure:\n' +
    '{"name":"full name","title":"job title","skills":["skill1","skill2"],"experience":["Role at Company (year-year)"],"projects":["project name"],"education":"degree info"}\n\n' +
    'Rules:\n' +
    '- skills: list every individual technical skill, tool, language, framework you find\n' +
    '- experience: one string per job entry\n' +
    '- Return ONLY the JSON. No explanation. No markdown.\n\n' +
    'RESUME TEXT:\n' +
    resumeText.substring(0, 6000);

  // Use callClaude so errors surface properly
  var responseText = await callClaude(prompt, 1200, systemPrompt);
  console.log('Claude resume response:', responseText);

  var parsed = parseJSON(responseText);

  // Validate we got something useful
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Claude returned non-object response');
  }

  // Ensure skills is always an array
  if (!Array.isArray(parsed.skills)) {
    parsed.skills = [];
  }

  return parsed;
}

// ── SHOW SUCCESS UI ───────────────────
function showResumeSuccess(fileName, parsed) {
  var inner = dropZone.querySelector('.drop-inner');
  if (inner) inner.innerHTML =
    '<div class="drop-icon-big">✅</div>' +
    '<div class="drop-main">' + fileName + '</div>' +
    '<div class="drop-types">Parsed successfully · click to replace</div>';

  document.getElementById('resumeFileName').textContent = fileName;
  document.getElementById('resumeSuccess').classList.add('visible');

  if (parsed.name && parsed.name.trim()) {
    document.getElementById('candidateName').value = parsed.name.trim();
  }

  var skills = parsed.skills || [];
  if (skills.length) {
    var cloud = document.getElementById('skillCloud');
    cloud.innerHTML = skills.slice(0, 16).map(function(s) {
      return '<span class="skill-chip">' + s + '</span>';
    }).join('');
    document.getElementById('skillsInput').value = skills.join(', ');
  }

  window._resumeData = parsed;
}

// ── FILE READING HELPERS ──────────────
function readAsText(file) {
  return new Promise(function(resolve, reject) {
    var reader = new FileReader();
    reader.onload  = function(e) { resolve(e.target.result); };
    reader.onerror = function()  { reject(new Error('FileReader failed')); };
    reader.readAsText(file);
  });
}

function readAsArrayBuffer(file) {
  return new Promise(function(resolve, reject) {
    var reader = new FileReader();
    reader.onload  = function(e) { resolve(e.target.result); };
    reader.onerror = function()  { reject(new Error('FileReader failed')); };
    reader.readAsArrayBuffer(file);
  });
}

// ── DYNAMIC SCRIPT LOADER ─────────────
function loadScript(src) {
  return new Promise(function(resolve, reject) {
    // Don't load twice
    if (document.querySelector('script[src="' + src + '"]')) { resolve(); return; }
    var s    = document.createElement('script');
    s.src    = src;
    s.onload  = resolve;
    s.onerror = function() { reject(new Error('Failed to load ' + src)); };
    document.head.appendChild(s);
  });
}
