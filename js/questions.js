// ═══════════════════════════════════════
//  QUESTIONS.JS — AI Question Generation
// ═══════════════════════════════════════

async function generateQuestions(settings) {
  const resumeCtx = settings.resumeData
    ? `Candidate resume context: ${JSON.stringify(settings.resumeData)}.`
    : '';

  const prompt = `${CONFIG.PERSONAS[settings.persona].systemStyle}

Session ID: ${settings.sessionId}
${resumeCtx}

Generate exactly ${settings.count} UNIQUE, VARIED interview questions for:
- Candidate: ${settings.name}
- Role: ${settings.role}
- Experience: ${settings.experience}
- Skills: ${settings.skills}
- Interview type: ${CONFIG.INTERVIEW_TYPE[settings.type]}
- Company context: ${CONFIG.COMPANY_CONTEXT[settings.company]}

STRICT RULES:
1. NEVER use generic questions like "Tell me about yourself" or "Greatest weakness"
2. Questions MUST reference their specific skills: ${settings.skills}
3. Use real technologies, real patterns, real scenarios from their background
4. Vary difficulty: mix of easy, medium, hard
5. Make each feel like a REAL technical interview, not a quiz
6. For behavioral: require STAR-structured answers
7. For technical: ask about trade-offs, not just definitions
${settings.resumeData ? '8. Reference specific projects or experience from their resume' : ''}

Return ONLY valid JSON array, no markdown, no explanation:
[
  {
    "question": "...",
    "type": "technical|behavioral|situational",
    "difficulty": "easy|medium|hard",
    "hint": "one sentence hint that guides without giving the answer",
    "timeSeconds": 180,
    "expectedKeywords": ["keyword1", "keyword2"]
  }
]`;

  try {
    const text = await callClaude(prompt, 2500);
    const questions = parseJSON(text);
    return questions;
  } catch (err) {
    console.error('Question generation error:', err);
    showToast('⚠️ Using fallback questions (check API key)');
    return getFallbackQuestions(settings);
  }
}

// ── FOLLOW-UP GENERATION ─────────────
async function generateFollowup(question, answer, personaStyle) {
  const prompt = `${personaStyle}

The candidate just answered an interview question. Generate ONE sharp follow-up question that probes deeper into their answer. 
Be specific to what they said — don't ask something generic.

Original question: ${question}
Their answer: ${answer.substring(0, 400)}

Return ONLY the follow-up question text, nothing else.`;

  try {
    return await callClaude(prompt, 150);
  } catch (err) {
    return null;
  }
}

// ── MICRO-FEEDBACK ───────────────────
async function generateMicroFeedback(question, answer, personaName) {
  const prompt = `As ${personaName}, give a 1-2 sentence honest micro-feedback on this answer.
Be specific, concrete, and constructive. No generic praise.

Question: ${question}
Answer: ${answer.substring(0, 500)}

Return ONLY the feedback text.`;

  try {
    return await callClaude(prompt, 200);
  } catch (err) {
    return null;
  }
}

// ── HINT GENERATION ──────────────────
async function generateHint(question) {
  const prompt = `Give a one-sentence interview hint for this question.
Do NOT give the answer or suggest specific content — only guide the thinking approach.

Question: ${question}

Return ONLY the hint text.`;

  try {
    return await callClaude(prompt, 120);
  } catch (err) {
    return 'Think about your personal experience and structure your answer with a clear beginning, middle, and end.';
  }
}

// ── FALLBACK QUESTIONS ────────────────
function getFallbackQuestions(settings) {
  const skill = settings.skills.split(',')[0]?.trim() || 'your main technology';
  return [
    {
      question: `Walk me through how you'd architect a production-ready system using ${skill}. What decisions would you make for scalability and reliability?`,
      type: 'technical', difficulty: 'hard',
      hint: 'Think in layers: data, compute, networking, caching, and failure modes.',
      timeSeconds: 240, expectedKeywords: ['scale', 'database', 'cache', 'architecture']
    },
    {
      question: `Tell me about a time you had to debug a critical production issue under pressure. What was your systematic approach, and what did you learn?`,
      type: 'behavioral', difficulty: 'medium',
      hint: 'Structure with STAR: Situation → Task → Action → Result.',
      timeSeconds: 180, expectedKeywords: ['logs', 'monitoring', 'root cause', 'rollback']
    },
    {
      question: `How do you approach code reviews — both as a reviewer and as the author being reviewed?`,
      type: 'behavioral', difficulty: 'easy',
      hint: 'Think about what makes feedback constructive vs. discouraging.',
      timeSeconds: 150, expectedKeywords: ['feedback', 'standards', 'learning', 'collaboration']
    },
    {
      question: `If you discovered a major security vulnerability 1 hour before a product launch, how would you handle it?`,
      type: 'situational', difficulty: 'hard',
      hint: 'Consider all stakeholders: engineering, product, legal, and customers.',
      timeSeconds: 200, expectedKeywords: ['risk', 'escalation', 'communication', 'decision']
    },
    {
      question: `What's the most technically challenging feature you've built? Walk me through the engineering decisions and trade-offs you made.`,
      type: 'technical', difficulty: 'medium',
      hint: 'Pick something with real trade-offs — complexity vs. simplicity, speed vs. accuracy.',
      timeSeconds: 180, expectedKeywords: ['trade-off', 'decision', 'challenge', 'solution']
    },
  ].slice(0, settings.count);
}
