(function () {
  const STORAGE_KEY = 'nf_ielts_state_v1';

  const BASIC_LIMITS = {
    listening: 2,
    reading: 2,
    writing: 1,
    speaking: 1
  };

  function getMondayKey(d = new Date()) {
    const date = new Date(d);
    const day = date.getDay();
    const diff = date.getDate() - day + (day === 0 ? -6 : 1);
    date.setDate(diff);
    return date.toISOString().slice(0, 10);
  }

  function getDayIndexMonToSun(d = new Date()) {
    const day = d.getDay();
    return day === 0 ? 6 : day - 1; // 0=Mon .. 6=Sun
  }

  function defaultState() {
    return {
      userName: 'IELTS Candidate',
      activeSource: 'velum',
      seasonMode: 'auto',
      plan: 'basic', // 'basic' | 'premium'
      premiumUntil: null,
      examDate: '',
      aiProvider: 'openai', // 'openai' | 'gemini' | 'local'
      openaiApiKey: '',
      geminiApiKey: '',
      weeklyResetKey: getMondayKey(),
      weeklyUsage: { listening: 0, reading: 0, writing: 0, speaking: 0 },
      weeklyDays: [0, 0, 0, 0, 0, 0, 0], // Tasks completed Mon..Sun
      weeklyMinutes: 0,
      streakDays: 1,
      lastStudyDate: new Date().toISOString().slice(0, 10),
      completedParts: {
        velum: { listening: [], reading: [], writing: [], speaking: [] },
        jumpinto: { listening: [], reading: [], writing: [], speaking: [] }
      },
      latestBands: {
        listening: 0,
        reading: 0,
        writing: 0,
        speaking: 0
      },
      historyLog: [],
      mistakes: [],
      masteredVocab: [],
      ownerConfig: {
        cardNumber: '9860 1606 3961 3209',
        cardHolder: 'Toshpolatov Nuriddin',
        bankType: 'Humo • Click',
        priceUzs: 30000,
        telegram: '@nf_ielts_admin'
      },
      paymentRequests: [],
      seenRejectedId: null
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      const merged = {
        ...base,
        ...parsed,
        weeklyUsage: { ...base.weeklyUsage, ...(parsed.weeklyUsage || {}) },
        latestBands: { ...base.latestBands, ...(parsed.latestBands || {}) },
        ownerConfig: { ...base.ownerConfig, ...(parsed.ownerConfig || {}) },
        completedParts: {
          velum: { ...base.completedParts.velum, ...(parsed.completedParts?.velum || {}) },
          jumpinto: { ...base.completedParts.jumpinto, ...(parsed.completedParts?.jumpinto || {}) }
        }
      };

      if (merged.ownerConfig.cardNumber === '8600 1234 5678 9010') {
        merged.ownerConfig.cardNumber = base.ownerConfig.cardNumber;
        merged.ownerConfig.cardHolder = base.ownerConfig.cardHolder;
        merged.ownerConfig.bankType = base.ownerConfig.bankType;
      }

      // Reset weekly stats if a new Monday started
      const currentMon = getMondayKey();
      if (merged.weeklyResetKey !== currentMon) {
        merged.weeklyResetKey = currentMon;
        merged.weeklyUsage = { listening: 0, reading: 0, writing: 0, speaking: 0 };
        merged.weeklyDays = [0, 0, 0, 0, 0, 0, 0];
        merged.weeklyMinutes = 0;
      }

      // Check premium expiry
      if (merged.plan === 'premium' && merged.premiumUntil) {
        if (new Date(merged.premiumUntil) < new Date()) {
          merged.plan = 'basic';
          merged.premiumUntil = null;
        }
      }

      return merged;
    } catch {
      return defaultState();
    }
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function canUseSkill(state, skill) {
    if (state.plan === 'premium') return { allowed: true, remaining: Infinity };
    const used = state.weeklyUsage[skill] || 0;
    const limit = BASIC_LIMITS[skill] || 1;
    return {
      allowed: used < limit,
      used,
      limit,
      remaining: Math.max(0, limit - used)
    };
  }

  function recordActivity(state, { source, skill, partLabel, band, minutes = 12, mistakeItems = [] }) {
    state.weeklyUsage[skill] = (state.weeklyUsage[skill] || 0) + 1;
    const dayIdx = getDayIndexMonToSun();
    state.weeklyDays[dayIdx] = (state.weeklyDays[dayIdx] || 0) + 1;
    state.weeklyMinutes = (state.weeklyMinutes || 0) + minutes;

    const today = new Date().toISOString().slice(0, 10);
    if (state.lastStudyDate !== today) {
      const prev = new Date(state.lastStudyDate);
      const diffDays = Math.round((new Date(today) - prev) / 86400000);
      state.streakDays = diffDays === 1 ? (state.streakDays || 0) + 1 : 1;
      state.lastStudyDate = today;
    }

    const list = state.completedParts[source][skill];
    if (!list.includes(partLabel)) list.push(partLabel);

    if (band > 0) {
      const prevBand = state.latestBands[skill] || 0;
      state.latestBands[skill] = prevBand ? window.NFAIEngine.roundToHalf((prevBand + band) / 2) : band;
    }

    state.historyLog.unshift({
      id: Date.now(),
      date: new Date().toLocaleString('uz-UZ'),
      source: source === 'velum' ? 'Velum' : 'JumpInto',
      skill: skill.toUpperCase(),
      partLabel,
      band
    });
    state.historyLog = state.historyLog.slice(0, 30);

    if (mistakeItems.length) {
      state.mistakes = [...mistakeItems, ...state.mistakes].slice(0, 50);
    }

    saveState(state);
  }

  window.NFStorage = {
    BASIC_LIMITS,
    loadState,
    saveState,
    canUseSkill,
    recordActivity,
    getMondayKey
  };
})();
