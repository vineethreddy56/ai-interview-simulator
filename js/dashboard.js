// ═══════════════════════════════════════
//  DASHBOARD.JS — Analytics from session history
// ═══════════════════════════════════════

window.addEventListener('DOMContentLoaded', async () => {
  const sessions = getSessions();

  if (!sessions.length) {
    document.getElementById('dashSub').textContent = 'No sessions yet — complete an interview to see analytics.';
    clearSpinners();
    return;
  }

  document.getElementById('dashSub').textContent =
    `Based on ${sessions.length} session${sessions.length > 1 ? 's' : ''}`;

  renderKPIs(sessions);
  renderScoreTrend(sessions);
  renderDimBreakdown(sessions);
  renderEmotionDist(sessions);
  renderInsights(sessions);
  await renderAITip(sessions);
});

function clearSpinners() {
  document.querySelectorAll('.spin').forEach(s => s.remove());
}

// ── KPIs ──────────────────────────────
function renderKPIs(sessions) {
  const scored = sessions.filter(s => s.overallScore);
  const scores = scored.map(s => s.overallScore);

  document.getElementById('kpiSessions').textContent = sessions.length;

  if (scores.length) {
    const avg  = +(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1);
    const best = Math.max(...scores);
    const bestSession = scored.find(s => s.overallScore === best);

    document.getElementById('kpiAvgScore').textContent = avg;
    document.getElementById('kpiBestScore').textContent = best;

    if (bestSession) {
      document.getElementById('kpiBestRole').textContent = bestSession.settings.role;
    }

    // Trend: compare last 3 vs first 3
    if (scores.length >= 4) {
      const first3 = scores.slice(-3).reduce((a, b) => a + b, 0) / 3;
      const last3  = scores.slice(0, 3).reduce((a, b) => a + b, 0) / 3;
      const diff   = +(last3 - first3).toFixed(1);
      const tEl    = document.getElementById('kpiScoreTrend');
      tEl.textContent = diff >= 0 ? `↑ +${diff} vs earlier` : `↓ ${diff} vs earlier`;
      tEl.className   = `kpi-trend ${diff >= 0 ? 'up' : 'down'}`;
    }
  }

  // Avg WPM
  const allVoice = sessions.flatMap(s => (s.voicePerQ || []).filter(Boolean));
  if (allVoice.length) {
    const avgWPM = Math.round(allVoice.reduce((s, v) => s + (v.wpm || 0), 0) / allVoice.length);
    document.getElementById('kpiAvgWPM').textContent = avgWPM || '–';
  }
}

// ── SCORE TREND ───────────────────────
function renderScoreTrend(sessions) {
  const scored = sessions.filter(s => s.overallScore).slice(0, 12).reverse();
  if (scored.length < 2) return;

  const maxScore = Math.max(...scored.map(s => s.overallScore));
  const container = document.getElementById('scoreTrend');

  container.innerHTML = scored.map((s, i) => {
    const h  = Math.max(8, (s.overallScore / 10) * 92);
    const cl = s.overallScore >= 7.5 ? 'var(--ok)' : s.overallScore >= 6 ? 'var(--warn)' : 'var(--err)';
    const d  = new Date(s.date).toLocaleDateString('en', { month: 'short', day: 'numeric' });
    return `
    <div class="st-bar-wrap" title="${s.settings.role} · ${s.overallScore}/10">
      <div class="st-val">${s.overallScore}</div>
      <div class="st-bar" style="height:${h}px;background:${cl}"
        onclick="window.location.href='history.html'"></div>
      <div class="st-lbl">${d}</div>
    </div>`;
  }).join('');
}

// ── DIMENSION BREAKDOWN ───────────────
function renderDimBreakdown(sessions) {
  const withEvals = sessions.filter(s => s.evals?.length);
  if (!withEvals.length) return;

  const dims = ['depth', 'relevance', 'structure', 'clarity'];
  const avgs = {};

  dims.forEach(d => {
    const all = withEvals.flatMap(s => s.evals.map(e => e[d] || 0));
    avgs[d] = +(all.reduce((a, b) => a + b, 0) / all.length).toFixed(1);
  });

  document.getElementById('dimBreakdown').innerHTML = dims.map(d => `
    <div class="db-row">
      <div class="db-lbl">${d.charAt(0).toUpperCase() + d.slice(1)}</div>
      <div class="db-track">
        <div class="db-fill" style="width:0%" data-w="${avgs[d] * 10}%"></div>
      </div>
      <div class="db-val">${avgs[d]}</div>
    </div>`).join('');

  setTimeout(() => {
    document.querySelectorAll('.db-fill').forEach(el => el.style.width = el.dataset.w);
  }, 300);
}

// ── EMOTION DISTRIBUTION ──────────────
function renderEmotionDist(sessions) {
  const allEm = sessions.flatMap(s => (s.emotionPerQ || []).filter(Boolean));
  if (!allEm.length) return;

  const counts = {};
  allEm.forEach(q => {
    if (q.counts) {
      Object.entries(q.counts).forEach(([em, n]) => {
        counts[em] = (counts[em] || 0) + n;
      });
    }
  });

  const total  = Object.values(counts).reduce((a, b) => a + b, 0);
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);

  document.getElementById('emotionDist').innerHTML = sorted.map(([em, n]) => {
    const pct   = Math.round((n / total) * 100);
    const color = CONFIG.EMOTION_COLORS[em] || '#888';
    return `
    <div class="ed-row">
      <div class="ed-lbl">${em}</div>
      <div class="ed-track">
        <div class="ed-fill" style="width:0%;background:${color}" data-w="${pct}%"></div>
      </div>
      <div class="ed-val">${pct}%</div>
    </div>`;
  }).join('');

  setTimeout(() => {
    document.querySelectorAll('.ed-fill').forEach(el => el.style.width = el.dataset.w);
  }, 300);
}

// ── BEST & WORST ──────────────────────
function renderInsights(sessions) {
  const allResponses = sessions.flatMap(s =>
    (s.responses || []).filter(r => r.eval && !r.isFollowup)
  );

  if (!allResponses.length) return;

  const sorted = [...allResponses].sort((a, b) => b.eval.overall - a.eval.overall);
  const best   = sorted[0];
  const worst  = sorted[sorted.length - 1];

  document.getElementById('insightGrid').innerHTML = `
    <div class="insight-card" style="border-left:3px solid var(--ok)">
      <div class="insight-tag" style="color:var(--ok)">🏆 Best Answer</div>
      <div class="insight-q">${best.question.substring(0, 120)}…</div>
      <div class="insight-score" style="color:var(--ok)">${best.eval.overall}/10</div>
      <div style="font-size:.78em;color:var(--tx2);margin-top:6px">${best.eval.strengths?.[0] || ''}</div>
    </div>
    <div class="insight-card" style="border-left:3px solid var(--warn)">
      <div class="insight-tag" style="color:var(--warn)">🎯 Most to Improve</div>
      <div class="insight-q">${worst.question.substring(0, 120)}…</div>
      <div class="insight-score" style="color:var(--warn)">${worst.eval.overall}/10</div>
      <div style="font-size:.78em;color:var(--tx2);margin-top:6px">${worst.eval.improvements?.[0] || ''}</div>
    </div>`;
}

// ── AI IMPROVEMENT TIP ────────────────
async function renderAITip(sessions) {
  const card = document.getElementById('aiTipCard');

  if (!sessions.length) {
    card.innerHTML = `<div style="color:var(--tx2)">Complete your first interview to get a personalized tip.</div>`;
    return;
  }

  const recentScores = sessions.slice(0, 3).map(s => ({
    role: s.settings.role,
    score: s.overallScore,
    weakDim: s.evals ? getWeakestDim(s.evals) : null
  }));

  try {
    const prompt = `Based on this interview performance data, give ONE specific, actionable improvement tip in 2-3 sentences. 
Be concrete — name a specific technique or resource. Do not be generic.

Recent sessions: ${JSON.stringify(recentScores)}

Return ONLY the tip text.`;

    const tip = await callClaude(prompt, 200);
    card.innerHTML = `
      <div style="display:flex;gap:14px;align-items:flex-start">
        <div style="font-size:1.6em;flex-shrink:0">🤖</div>
        <div>
          <div style="font-size:.72em;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--accent);margin-bottom:8px">Personalized for you</div>
          <div style="color:var(--tx);line-height:1.7;font-size:.95em">${tip}</div>
        </div>
      </div>`;
  } catch {
    card.innerHTML = `<div style="color:var(--tx2)">Keep practicing regularly — consistency is the key to interview success.</div>`;
  }
}

function getWeakestDim(evals) {
  const dims = ['depth', 'relevance', 'structure', 'clarity'];
  const avgs = {};
  dims.forEach(d => {
    avgs[d] = evals.reduce((s, e) => s + (e[d] || 0), 0) / evals.length;
  });
  return Object.entries(avgs).sort((a, b) => a[1] - b[1])[0]?.[0];
}
