// ═══════════════════════════════════════
//  CONFIG EXAMPLE — copy this to config.js
//  and fill in your Groq API key
//
//  Get your free key at: https://console.groq.com
// ═══════════════════════════════════════

const CONFIG = {

  // Paste your Groq API key here
  GROQ_API_KEY: 'YOUR_GROQ_API_KEY_HERE',

  API_URL: 'https://api.groq.com/openai/v1/chat/completions',
  MODEL:   'llama-3.3-70b-versatile',

  FACE_API_MODELS: 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model',

  PERSONAS: {
    alex:   { name:'Alex Chen',   emoji:'😊', role:'Senior Engineer, 8 yrs',   shortName:'Alex',   desc:'Friendly & supportive.',  systemStyle:'You are Alex Chen, a friendly senior engineer. Encourage candidates warmly.' },
    morgan: { name:'Morgan Hayes', emoji:'🎯', role:'Staff Engineer, 12 yrs',   shortName:'Morgan', desc:'Direct & rigorous.',       systemStyle:'You are Morgan Hayes, a rigorous staff engineer. Expect precision and depth.' },
    jordan: { name:'Jordan Park',  emoji:'🏢', role:'FAANG Principal, 15 yrs',  shortName:'Jordan', desc:'FAANG-style.',             systemStyle:'You are Jordan Park, a FAANG principal. Probe scalability, edge cases, and trade-offs.' }
  },

  COMPANY_CONTEXT: {
    general:    'suitable for any company or industry',
    faang:      'optimised for Google, Meta, Amazon, Apple, or Microsoft-level interviews',
    startup:    'designed for fast-moving startup environments',
    consulting: 'aligned with consulting frameworks like MECE',
    finance:    'relevant to fintech and trading systems'
  },

  INTERVIEW_TYPE: {
    mixed:         '60% technical + 40% behavioral STAR questions',
    technical:     '100% technical deep-dive questions',
    behavioral:    '100% behavioral questions using the STAR framework',
    system_design: 'System design and architecture questions'
  },

  DEFAULT_TIME_PER_Q: 180,

  EMOTION_COLORS: {
    happy:'#22c55e', neutral:'#8892a4', surprised:'#f59e0b',
    fearful:'#a78bfa', disgusted:'#f97316', angry:'#ef4444', sad:'#3b82f6'
  }
};
