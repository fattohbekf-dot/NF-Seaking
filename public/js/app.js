(function () {
  let state = window.NFStorage.loadState();

  const UI = {
    view: 'dashboard',
    listeningPart: 1,
    readingPart: 1,
    writingTask: 'part1',
    speakingPart: 'part1',
    speakingRecActive: false,
    speakingTimerId: null,
    speakingPrepId: null,
    speakingSeconds: 0,
    writingTimerId: null,
    writingSecondsLeft: 1200,
    recognition: null,
    vocabIdx: 0,
    vocabFlipped: false,
    highlightColor: 'hl-yellow',
    adminUnlocked: false
  };

  function toast(msg, duration = 3400) {
    const box = document.getElementById('toast-container');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 250);
    }, duration);
  }

  function getLib() {
    return window.NF_MATERIALS[state.activeSource] || window.NF_MATERIALS.velum;
  }

  function navigate(view) {
    window.NFTools.AudioController.stop();
    stopSpeakingTimers();
    UI.view = view;
    document.querySelectorAll('.view-section').forEach((el) => {
      el.classList.toggle('active', el.id === `view-${view}`);
    });
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function switchSource(src) {
    if (src !== 'velum' && src !== 'jumpinto') return;
    window.NFTools.AudioController.stop();
    state.activeSource = src;
    window.NFStorage.saveState(state);
    toast(src === 'velum' ? '📘 Velum Materials faollashtirildi' : '🚀 JumpInto Materials faollashtirildi');
    renderAll();
  }

  function renderHeader() {
    const planBtn = document.getElementById('plan-badge-btn');
    if (planBtn) {
      if (state.plan === 'premium') {
        planBtn.className = 'plan-badge premium';
        planBtn.innerHTML = '👑 PREMIUM FAOL';
      } else {
        planBtn.className = 'plan-badge basic';
        planBtn.innerHTML = '⚡ BASIC • Premium olish';
      }
    }

    document.querySelectorAll('.source-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.source === state.activeSource);
    });
  }

  function renderDashboard() {
    const lib = getLib();
    const overall = window.NFAIEngine.computeOverallBand([
      state.latestBands.listening,
      state.latestBands.reading,
      state.latestBands.writing,
      state.latestBands.speaking
    ]);

    const ringCircle = document.getElementById('overall-ring-progress');
    const overallNum = document.getElementById('overall-band-num');
    if (overallNum) overallNum.textContent = overall ? overall.toFixed(1) : '—';
    if (ringCircle) {
      const circumference = 2 * Math.PI * 46;
      const pct = overall ? overall / 9 : 0;
      ringCircle.style.strokeDasharray = `${circumference}`;
      ringCircle.style.strokeDashoffset = `${circumference * (1 - pct)}`;
    }

    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('mini-band-l', state.latestBands.listening ? state.latestBands.listening.toFixed(1) : '—');
    setTxt('mini-band-r', state.latestBands.reading ? state.latestBands.reading.toFixed(1) : '—');
    setTxt('mini-band-w', state.latestBands.writing ? state.latestBands.writing.toFixed(1) : '—');
    setTxt('mini-band-s', state.latestBands.speaking ? state.latestBands.speaking.toFixed(1) : '—');

    const weeklyTotal = state.weeklyDays.reduce((a, b) => a + b, 0);
    setTxt('kpi-weekly-tasks', `${weeklyTotal} ta`);
    setTxt('kpi-weekly-mins', `${state.weeklyMinutes} daq`);
    setTxt('kpi-streak', `${state.streakDays} kun`);
    setTxt('kpi-plan-label', state.plan === 'premium' ? 'Premium (Cheksiz)' : 'Basic (Haftalik limit)');

    setTxt('active-lib-title', lib.name);
    setTxt('active-lib-desc', lib.tagline);

    // Part completion badges on Dashboard cards
    const done = state.completedParts[state.activeSource];
    const renderPills = (containerId, total, completedArr, prefix) => {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.innerHTML = Array.from({ length: total }, (_, i) => {
        const label = `${prefix} ${i + 1}`;
        const isDone = completedArr.includes(label);
        return `<span class="part-pill ${isDone ? 'done' : ''}">${isDone ? '✓ ' : ''}${label}</span>`;
      }).join('');
    };
    renderPills('dash-pills-l', 4, done.listening, 'Part');
    renderPills('dash-pills-r', 3, done.reading, 'Part');
    renderPills('dash-pills-w', 2, done.writing, 'Task');
    renderPills('dash-pills-s', 3, done.speaking, 'Part');

    // Exam Countdown
    const countdownEl = document.getElementById('exam-countdown-text');
    if (countdownEl) {
      if (state.examDate) {
        const days = Math.ceil((new Date(state.examDate) - new Date()) / 86400000);
        countdownEl.textContent = days > 0 ? `🎯 Imtihongacha ${days} kun qoldi` : '🎯 Imtihon kuni keldi! Omad!';
      } else {
        countdownEl.textContent = '📅 Imtihon sanasini belgilang';
      }
    }
  }

  // ==================== LISTENING ====================
  function renderListening() {
    const lib = getLib();
    const partObj = lib.listening.find((p) => p.part === UI.listeningPart) || lib.listening[0];
    const quota = window.NFStorage.canUseSkill(state, 'listening');

    const partBtns = document.getElementById('listening-part-btns');
    if (partBtns) {
      partBtns.innerHTML = lib.listening.map((p) =>
        `<button class="part-btn ${p.part === UI.listeningPart ? 'active' : ''}" onclick="window.NFApp.selectListeningPart(${p.part})">Part ${p.part}</button>`
      ).join('');
    }

    document.getElementById('listening-source-badge').textContent = `${lib.name} • Part ${partObj.part}`;
    document.getElementById('listening-title').textContent = partObj.title;
    document.getElementById('listening-context').textContent = partObj.context;
    document.getElementById('listening-quota-badge').textContent = state.plan === 'premium'
      ? '👑 Premium: Cheksiz'
      : `⚡ Basic limit: ${quota.remaining}/${quota.limit} qoldi`;

    // Transcript lines
    const transcriptEl = document.getElementById('listening-transcript');
    if (transcriptEl) {
      transcriptEl.innerHTML = partObj.audioLines.map((line, idx) =>
        `<div class="q-item" id="audio-line-${idx}" style="margin-bottom:8px;padding:10px 14px;">
          <strong style="color:var(--accent-1)">${line.speaker}:</strong> <span>${line.text}</span>
        </div>`
      ).join('');
    }

    // Questions
    const qBox = document.getElementById('listening-questions');
    if (qBox) {
      qBox.innerHTML = partObj.questions.map((q) => renderQuestionHTML(q, 'l')).join('');
    }
    const resBox = document.getElementById('listening-result');
    if (resBox) resBox.innerHTML = '';
  }

  function renderQuestionHTML(q, prefix) {
    if (q.type === 'mcq' || q.type === 'tfng') {
      return `<div class="q-item" id="qcard-${q.id}">
        <div class="q-prompt">${q.prompt}</div>
        <div class="q-options">
          ${q.options.map((opt) => `
            <label class="q-opt">
              <input type="radio" name="ans-${q.id}" value="${opt}">
              <span>${opt}</span>
            </label>
          `).join('')}
        </div>
        <div class="q-expl" id="expl-${q.id}" style="display:none;margin-top:8px;font-size:0.82rem;color:#cbd5e1"></div>
      </div>`;
    }
    return `<div class="q-item" id="qcard-${q.id}">
      <div class="q-prompt">${q.prompt}</div>
      <input type="text" class="text-input" id="input-${q.id}" placeholder="Javobni yozing (1-2 so'z yoki raqam)...">
      <div class="q-expl" id="expl-${q.id}" style="display:none;margin-top:8px;font-size:0.82rem;color:#cbd5e1"></div>
    </div>`;
  }

  function playListeningAudio() {
    const lib = getLib();
    const partObj = lib.listening.find((p) => p.part === UI.listeningPart) || lib.listening[0];
    const rate = parseFloat(document.getElementById('listening-speed')?.value || '1.0');
    const wave = document.getElementById('listening-wave');
    const status = document.getElementById('listening-audio-status');

    window.NFTools.AudioController.playLines(
      partObj.audioLines,
      rate,
      (idx, playing) => {
        if (wave) wave.classList.toggle('playing', playing);
        if (status) status.textContent = playing ? `Ijro etilmoqda: ${idx + 1}/${partObj.audioLines.length}` : 'Tayyor';
        document.querySelectorAll('#listening-transcript .q-item').forEach((el, i) => {
          el.style.borderColor = i === idx ? 'var(--accent-1)' : 'var(--border-subtle)';
        });
      },
      () => {
        if (status) status.textContent = 'Audio tugadi — javoblarni tekshiring!';
      }
    );
  }

  function checkListening() {
    const quota = window.NFStorage.canUseSkill(state, 'listening');
    if (!quota.allowed) {
      toast('⚠️ Haftalik Basic Listening limitingiz tugadi! Premiumni yoqing.');
      openPremiumModal();
      return;
    }

    const lib = getLib();
    const partObj = lib.listening.find((p) => p.part === UI.listeningPart) || lib.listening[0];
    const { correct, total, mistakes } = gradeObjectiveQuestions(partObj.questions);
    const band = window.NFAIEngine.scaleObjectiveToBand(correct, total);

    window.NFStorage.recordActivity(state, {
      source: state.activeSource,
      skill: 'listening',
      partLabel: `Part ${partObj.part}`,
      band,
      minutes: 10,
      mistakeItems: mistakes
    });

    document.getElementById('listening-result').innerHTML = `
      <div class="glass-card ai-feedback-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <h3>🎧 Listening AI Natija (${lib.name} — Part ${partObj.part})</h3>
            <p style="color:var(--text-secondary)">To'g'ri javoblar: <strong>${correct} / ${total}</strong></p>
          </div>
          <div class="criterion-card" style="min-width:130px">
            <div class="score">${band.toFixed(1)}</div>
            <div class="label">IELTS Band</div>
          </div>
        </div>
      </div>`;
    renderAll();
    toast(`🎧 Listening tekshirildi: Band ${band.toFixed(1)}`);
  }

  // ==================== READING ====================
  function renderReading() {
    const lib = getLib();
    const partObj = lib.reading.find((p) => p.part === UI.readingPart) || lib.reading[0];
    const quota = window.NFStorage.canUseSkill(state, 'reading');

    const partBtns = document.getElementById('reading-part-btns');
    if (partBtns) {
      partBtns.innerHTML = lib.reading.map((p) =>
        `<button class="part-btn ${p.part === UI.readingPart ? 'active' : ''}" onclick="window.NFApp.selectReadingPart(${p.part})">Part ${p.part}</button>`
      ).join('');
    }

    document.getElementById('reading-source-badge').textContent = `${lib.name} • ${partObj.level}`;
    document.getElementById('reading-quota-badge').textContent = state.plan === 'premium'
      ? '👑 Premium: Cheksiz'
      : `⚡ Basic limit: ${quota.remaining}/${quota.limit} qoldi`;

    const passageEl = document.getElementById('reading-passage-body');
    if (passageEl) {
      passageEl.innerHTML = `<h3>${partObj.title}</h3>` +
        partObj.paragraphs.map((p, i) => `<p><strong>[Paragraph ${String.fromCharCode(65 + i)}]</strong> ${p}</p>`).join('');
    }

    const qBox = document.getElementById('reading-questions');
    if (qBox) {
      qBox.innerHTML = partObj.questions.map((q) => renderQuestionHTML(q, 'r')).join('');
    }
    const resBox = document.getElementById('reading-result');
    if (resBox) resBox.innerHTML = '';
  }

  function highlightSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      toast('Matndan biror so\'z yoki jumlani belgilang!');
      return;
    }
    const range = sel.getRangeAt(0);
    const passage = document.getElementById('reading-passage-body');
    if (!passage || !passage.contains(range.commonAncestorContainer)) {
      toast('Faqat Reading matni ichidagi qismni belgilashingiz mumkin.');
      return;
    }
    try {
      const span = document.createElement('span');
      span.className = UI.highlightColor;
      range.surroundContents(span);
      sel.removeAllRanges();
    } catch {
      toast('Bir paragraf ichidagi matnni belgilang.');
    }
  }

  function gradeObjectiveQuestions(questions) {
    let correct = 0;
    const mistakes = [];
    questions.forEach((q) => {
      let userVal = '';
      if (q.type === 'mcq' || q.type === 'tfng') {
        const checked = document.querySelector(`input[name="ans-${q.id}"]:checked`);
        userVal = checked ? checked.value.trim() : '';
      } else {
        userVal = (document.getElementById(`input-${q.id}`)?.value || '').trim();
      }
      const isRight = userVal.toLowerCase() === q.answer.toLowerCase();
      if (isRight) correct += 1;
      else {
        mistakes.push({
          date: new Date().toLocaleDateString('uz-UZ'),
          prompt: q.prompt,
          yours: userVal || '(bo\'sh)',
          correct: q.answer,
          explanation: q.explanation
        });
      }

      const card = document.getElementById(`qcard-${q.id}`);
      const expl = document.getElementById(`expl-${q.id}`);
      if (card) {
        card.classList.remove('correct', 'wrong');
        card.classList.add(isRight ? 'correct' : 'wrong');
      }
      if (expl) {
        expl.style.display = 'block';
        expl.innerHTML = isRight
          ? `✅ To'g'ri! <span style="color:#94a3b8">${q.explanation}</span>`
          : `❌ To'g'ri javob: <strong>${q.answer}</strong>. <span style="color:#cbd5e1">${q.explanation}</span>`;
      }
    });
    return { correct, total: questions.length, mistakes };
  }

  function checkReading() {
    const quota = window.NFStorage.canUseSkill(state, 'reading');
    if (!quota.allowed) {
      toast('⚠️ Haftalik Basic Reading limitingiz tugadi! Premiumni yoqing.');
      openPremiumModal();
      return;
    }

    const lib = getLib();
    const partObj = lib.reading.find((p) => p.part === UI.readingPart) || lib.reading[0];
    const { correct, total, mistakes } = gradeObjectiveQuestions(partObj.questions);
    const band = window.NFAIEngine.scaleObjectiveToBand(correct, total);

    window.NFStorage.recordActivity(state, {
      source: state.activeSource,
      skill: 'reading',
      partLabel: `Part ${partObj.part}`,
      band,
      minutes: 15,
      mistakeItems: mistakes
    });

    document.getElementById('reading-result').innerHTML = `
      <div class="glass-card ai-feedback-panel" style="margin-top:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <h3>📖 Reading AI Natija (${lib.name} — Part ${partObj.part})</h3>
            <p style="color:var(--text-secondary)">To'g'ri javoblar: <strong>${correct} / ${total}</strong></p>
          </div>
          <div class="criterion-card" style="min-width:130px">
            <div class="score">${band.toFixed(1)}</div>
            <div class="label">IELTS Band</div>
          </div>
        </div>
      </div>`;
    renderAll();
    toast(`📖 Reading tekshirildi: Band ${band.toFixed(1)}`);
  }

  // ==================== WRITING ====================
  function renderWriting() {
    const lib = getLib();
    const task = lib.writing[UI.writingTask] || lib.writing.part1;
    const quota = window.NFStorage.canUseSkill(state, 'writing');

    document.querySelectorAll('#writing-task-btns .part-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.task === UI.writingTask);
    });

    document.getElementById('writing-source-badge').textContent = `${lib.name} • ${UI.writingTask === 'part1' ? 'Part 1 (Task 1)' : 'Part 2 (Task 2)'}`;
    document.getElementById('writing-quota-badge').textContent = state.plan === 'premium'
      ? '👑 Premium: Cheksiz AI'
      : `⚡ Basic AI: ${quota.remaining}/${quota.limit} qoldi`;

    document.getElementById('writing-title').textContent = task.title;
    document.getElementById('writing-prompt').textContent = task.prompt;
    document.getElementById('writing-visual').innerHTML = task.chartSvg || '';
    document.getElementById('writing-tips').innerHTML = task.tips.map((t) => `<li>${t}</li>`).join('');
    document.getElementById('writing-min-words').textContent = `Tavsiya etilgan minimum: ${task.minWords} so'z`;

    const modelBox = document.getElementById('writing-model-box');
    if (modelBox) {
      if (state.plan === 'premium') {
        modelBox.innerHTML = `<details><summary style="cursor:pointer;font-weight:700;color:var(--gold)">👑 Band 9.0 Model Javobni ko'rish</summary><p style="margin-top:10px;white-space:pre-line;font-size:0.9rem;color:#e2e8f0">${task.modelAnswer}</p></details>`;
      } else {
        modelBox.innerHTML = `<div style="font-size:0.84rem;color:var(--text-secondary)">🔒 <strong>Band 9.0 Model Javob</strong> faqat Premium foydalanuvchilar uchun ochiq. <button class="btn btn-sm btn-gold" onclick="window.NFApp.openPremiumModal()" style="margin-left:8px">Premium olish</button></div>`;
      }
    }
    updateWritingWordCount();
  }

  function updateWritingWordCount() {
    const txt = document.getElementById('writing-textarea')?.value || '';
    const words = window.NFAIEngine.tokenizeWords(txt).length;
    const lib = getLib();
    const task = lib.writing[UI.writingTask] || lib.writing.part1;
    const el = document.getElementById('writing-word-counter');
    if (el) {
      el.textContent = `${words} / ${task.minWords} so'z`;
      el.style.color = words >= task.minWords ? 'var(--success)' : 'var(--warning)';
    }
  }

  function toggleWritingTimer() {
    const btn = document.getElementById('writing-timer-btn');
    const disp = document.getElementById('writing-timer-display');
    if (UI.writingTimerId) {
      clearInterval(UI.writingTimerId);
      UI.writingTimerId = null;
      if (btn) btn.textContent = '⏱ Taymerni boshlash';
      return;
    }
    const lib = getLib();
    const task = lib.writing[UI.writingTask] || lib.writing.part1;
    UI.writingSecondsLeft = task.timeMinutes * 60;
    if (btn) btn.textContent = '⏸ To\'xtatish';
    UI.writingTimerId = setInterval(() => {
      UI.writingSecondsLeft -= 1;
      const m = String(Math.floor(Math.max(0, UI.writingSecondsLeft) / 60)).padStart(2, '0');
      const s = String(Math.max(0, UI.writingSecondsLeft) % 60).padStart(2, '0');
      if (disp) disp.textContent = `${m}:${s}`;
      if (UI.writingSecondsLeft <= 0) {
        clearInterval(UI.writingTimerId);
        UI.writingTimerId = null;
        toast('⏰ Writing vaqti tugadi! AI tekshiruvga yuboring.');
      }
    }, 1000);
  }

  async function evaluateWritingAI() {
    const quota = window.NFStorage.canUseSkill(state, 'writing');
    if (!quota.allowed) {
      toast('⚠️ Haftalik Basic Writing AI limitingiz tugadi!');
      openPremiumModal();
      return;
    }
    const txt = (document.getElementById('writing-textarea')?.value || '').trim();
    if (window.NFAIEngine.tokenizeWords(txt).length < 25) {
      toast('Kamida 25 ta so\'z yozing, shunda AI aniq baholay oladi.');
      return;
    }

    const lib = getLib();
    const task = lib.writing[UI.writingTask] || lib.writing.part1;
    const btn = document.getElementById('writing-ai-btn');
    if (btn) { btn.disabled = true; btn.textContent = '🤖 AI tahlil qilmoqda...'; }

    const res = await window.NFAIEngine.evaluateWithAI({
      skill: 'writing',
      prompt: task.prompt,
      responseText: txt,
      minWords: task.minWords,
      provider: state.aiProvider,
      openaiApiKey: state.openaiApiKey,
      geminiApiKey: state.geminiApiKey
    });

    if (btn) { btn.disabled = false; btn.textContent = '✨ AI orqali Band baholash'; }

    window.NFStorage.recordActivity(state, {
      source: state.activeSource,
      skill: 'writing',
      partLabel: UI.writingTask === 'part1' ? 'Task 1' : 'Task 2',
      band: res.overall,
      minutes: 20
    });

    renderAIFeedback('writing-ai-output', res, 'Writing');
    renderAll();
    toast(`✍️ Writing baholandi: IELTS Band ${res.overall.toFixed(1)}`);
  }

  // ==================== SPEAKING ====================
  function renderSpeaking() {
    const lib = getLib();
    const sp = lib.speaking;
    const quota = window.NFStorage.canUseSkill(state, 'speaking');

    document.querySelectorAll('#speaking-part-btns .part-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.part === UI.speakingPart);
    });

    document.getElementById('speaking-source-badge').textContent = `${lib.name} • ${UI.speakingPart.toUpperCase()}`;
    document.getElementById('speaking-quota-badge').textContent = state.plan === 'premium'
      ? '👑 Premium: Cheksiz AI'
      : `⚡ Basic AI: ${quota.remaining}/${quota.limit} qoldi`;

    const card = document.getElementById('speaking-prompt-card');
    if (card) {
      if (UI.speakingPart === 'part1') {
        card.innerHTML = `<h3>${sp.part1.title}</h3>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">
            ${sp.part1.questions.map((q, i) => `
              <div class="q-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0">
                <span><strong>Q${i + 1}:</strong> ${q}</span>
                <button class="btn btn-sm btn-secondary" onclick="window.NFTools.AudioController.speakSingle('${q.replace(/'/g, "\\'")}')">🔊 Eshitish</button>
              </div>`).join('')}
          </div>`;
      } else if (UI.speakingPart === 'part2') {
        card.innerHTML = `<h3>${sp.part2.title}</h3>
          <div class="q-item" style="margin-top:12px;border-color:var(--accent-1)">
            <p style="font-weight:700;font-size:1.05rem;margin-bottom:8px">${sp.part2.topic}</p>
            <p style="color:var(--text-secondary);font-size:0.86rem;margin-bottom:6px">You should say:</p>
            <ul style="padding-left:20px;color:#cbd5e1;font-size:0.9rem">${sp.part2.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>
            <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
              <button class="btn btn-sm btn-secondary" onclick="window.NFApp.startCuePrep()">⏳ 1 daq Tayyorgarlik</button>
              <button class="btn btn-sm btn-secondary" onclick="window.NFTools.AudioController.speakSingle('${sp.part2.topic.replace(/'/g, "\\'")}')">🔊 Mavzuni eshitish</button>
            </div>
          </div>`;
      } else {
        card.innerHTML = `<h3>${sp.part3.title}</h3>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">
            ${sp.part3.questions.map((q, i) => `
              <div class="q-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0">
                <span><strong>Q${i + 1}:</strong> ${q}</span>
                <button class="btn btn-sm btn-secondary" onclick="window.NFTools.AudioController.speakSingle('${q.replace(/'/g, "\\'")}')">🔊 Eshitish</button>
              </div>`).join('')}
          </div>`;
      }
    }

    // Shadowing & Sample Phrases (JumpInto bonus + Premium)
    const extraEl = document.getElementById('speaking-extra-studio');
    if (extraEl) {
      const clips = sp.shadowingClips || [];
      if (state.plan === 'premium') {
        extraEl.innerHTML = `
          <h4 style="margin-bottom:10px">👑 Band 8.5–9.0 Foydali Iboralar & JumpInto Shadowing</h4>
          <ul style="padding-left:18px;font-size:0.86rem;color:#cbd5e1;margin-bottom:12px">
            ${sp.samplePhrases.map((p) => `<li>"${p}"</li>`).join('')}
          </ul>
          ${clips.map((c) => `
            <div class="q-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px">
              <div><strong>${c.title}</strong><div style="font-size:0.84rem;color:var(--text-secondary)">${c.text}</div></div>
              <button class="btn btn-sm btn-primary" onclick="window.NFTools.AudioController.speakSingle('${c.text.replace(/'/g, "\\'")}', 0.92)">🎙 Shadow</button>
            </div>`).join('')}`;
      } else {
        extraEl.innerHTML = `🔒 <strong>Band 9 Iboralar va Shadowing Studio</strong> Premium foydalanuvchilar uchun. <button class="btn btn-sm btn-gold" onclick="window.NFApp.openPremiumModal()" style="margin-left:8px">Premium ochish</button>`;
      }
    }
  }

  function stopSpeakingTimers() {
    if (UI.speakingTimerId) clearInterval(UI.speakingTimerId);
    if (UI.speakingPrepId) clearInterval(UI.speakingPrepId);
    UI.speakingTimerId = null;
    UI.speakingPrepId = null;
  }

  function startCuePrep() {
    stopSpeakingTimers();
    let sec = 60;
    const timerEl = document.getElementById('speaking-timer-label');
    toast('⏳ 1 daqiqa tayyorgarlik boshlandi!');
    UI.speakingPrepId = setInterval(() => {
      sec -= 1;
      if (timerEl) timerEl.textContent = `Tayyorgarlik: 00:${String(sec).padStart(2, '0')}`;
      if (sec <= 0) {
        clearInterval(UI.speakingPrepId);
        toast('🎙 Tayyorgarlik tugadi! Mikrofonni bosib gapiring.');
      }
    }, 1000);
  }

  function toggleSpeakingMic() {
    const micBtn = document.getElementById('speaking-mic-btn');
    const statusEl = document.getElementById('speaking-mic-status');
    const transcriptBox = document.getElementById('speaking-transcript');

    if (UI.speakingRecActive) {
      UI.speakingRecActive = false;
      if (UI.recognition) { try { UI.recognition.stop(); } catch (_) {} }
      stopSpeakingTimers();
      if (micBtn) micBtn.classList.remove('recording');
      if (statusEl) statusEl.textContent = 'Yozish to\'xtatildi. Endi AI bilan tekshiring!';
      return;
    }

    UI.speakingRecActive = true;
    UI.speakingSeconds = 0;
    if (micBtn) micBtn.classList.add('recording');
    if (statusEl) statusEl.textContent = '🔴 Eshitilmoqda... Ingliz tilida gapiring';

    const timerEl = document.getElementById('speaking-timer-label');
    stopSpeakingTimers();
    UI.speakingTimerId = setInterval(() => {
      UI.speakingSeconds += 1;
      const m = String(Math.floor(UI.speakingSeconds / 60)).padStart(2, '0');
      const s = String(UI.speakingSeconds % 60).padStart(2, '0');
      if (timerEl) timerEl.textContent = `Gapirish vaqti: ${m}:${s}`;
    }, 1000);

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      const rec = new SR();
      rec.lang = 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      let finalStr = transcriptBox.value ? transcriptBox.value + ' ' : '';
      rec.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalStr += e.results[i][0].transcript + ' ';
          else interim += e.results[i][0].transcript;
        }
        transcriptBox.value = (finalStr + interim).trim();
      };
      rec.onerror = () => {
        toast('Mikrofon ruxsati berilmadi yoki brauzer qo\'llamaydi — javobni matn sifatida yozishingiz ham mumkin.');
      };
      try { rec.start(); UI.recognition = rec; } catch (_) {}
    } else {
      toast('Speech-to-Text bu brauzerda yo\'q — taymer ishlayapti, matnni qo\'lda ham kirita olasiz.');
    }
  }

  async function evaluateSpeakingAI() {
    const quota = window.NFStorage.canUseSkill(state, 'speaking');
    if (!quota.allowed) {
      toast('⚠️ Haftalik Basic Speaking AI limitingiz tugadi!');
      openPremiumModal();
      return;
    }
    const txt = (document.getElementById('speaking-transcript')?.value || '').trim();
    if (window.NFAIEngine.tokenizeWords(txt).length < 15) {
      toast('Kamida 15 ta so\'z gapiring yoki transkript maydoniga kiriting.');
      return;
    }

    const lib = getLib();
    const promptText = UI.speakingPart === 'part2'
      ? lib.speaking.part2.topic
      : lib.speaking[UI.speakingPart].questions.join(' | ');

    const btn = document.getElementById('speaking-ai-btn');
    if (btn) { btn.disabled = true; btn.textContent = '🤖 AI baholamoqda...'; }

    const res = await window.NFAIEngine.evaluateWithAI({
      skill: 'speaking',
      prompt: promptText,
      responseText: txt,
      durationSec: Math.max(20, UI.speakingSeconds),
      provider: state.aiProvider,
      openaiApiKey: state.openaiApiKey,
      geminiApiKey: state.geminiApiKey
    });

    if (btn) { btn.disabled = false; btn.textContent = '✨ Speaking AI Baholash'; }

    window.NFStorage.recordActivity(state, {
      source: state.activeSource,
      skill: 'speaking',
      partLabel: UI.speakingPart.replace('part', 'Part '),
      band: res.overall,
      minutes: 10
    });

    renderAIFeedback('speaking-ai-output', res, 'Speaking');
    renderAll();
    toast(`🎙 Speaking baholandi: IELTS Band ${res.overall.toFixed(1)}`);
  }

  function renderAIFeedback(targetId, res, title) {
    const box = document.getElementById(targetId);
    if (!box) return;
    box.innerHTML = `
      <div class="glass-card ai-feedback-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <h3>🤖 ${title} AI Examiner Natijasi</h3>
            <p style="font-size:0.82rem;color:var(--accent-1)">Manba: ${res.source}</p>
          </div>
          <div class="criterion-card" style="min-width:140px;border-color:var(--gold)">
            <div class="score" style="color:var(--gold)">${res.overall.toFixed(1)}</div>
            <div class="label">Overall Band</div>
          </div>
        </div>
        <div class="criteria-grid">
          ${(res.criteria || []).map((c) => `
            <div class="criterion-card">
              <div class="score">${Number(c.score).toFixed(1)}</div>
              <div class="label">${c.name}</div>
            </div>`).join('')}
        </div>
        <p style="margin-bottom:12px;color:#e2e8f0"><strong>Xulosa:</strong> ${res.summaryUz}</p>
        <div class="split-pane" style="gap:14px">
          <div class="q-item" style="margin:0;border-color:rgba(16,185,129,0.4)">
            <strong style="color:#6ee7b7">✅ Kuchli tomonlar:</strong>
            <ul style="padding-left:18px;margin-top:6px;font-size:0.86rem">${(res.strengths || []).map((s) => `<li>${s}</li>`).join('')}</ul>
          </div>
          <div class="q-item" style="margin:0;border-color:rgba(245,158,11,0.4)">
            <strong style="color:#fcd34d">🚀 Yaxshilash bo'yicha tavsiyalar:</strong>
            <ul style="padding-left:18px;margin-top:6px;font-size:0.86rem">${(res.improvements || []).map((s) => `<li>${s}</li>`).join('')}</ul>
          </div>
        </div>
        ${res.correctedSample ? `<div class="q-item" style="margin-top:12px"><strong>✨ Band 8.5 Namuna:</strong><p style="margin-top:4px;font-size:0.88rem;color:#cbd5e1">${res.correctedSample}</p></div>` : ''}
      </div>`;
  }

  // ==================== STATS & TOOLS ====================
  function renderStats() {
    const overall = window.NFAIEngine.computeOverallBand([
      state.latestBands.listening,
      state.latestBands.reading,
      state.latestBands.writing,
      state.latestBands.speaking
    ]);
    const weeklyTotal = state.weeklyDays.reduce((a, b) => a + b, 0);
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('st-overall-band', overall ? overall.toFixed(1) : '—');
    setTxt('st-weekly-total', `${weeklyTotal} ta`);
    setTxt('st-weekly-mins', `${state.weeklyMinutes} daq`);
    setTxt('st-streak', `${state.streakDays} kun`);

    const skillBox = document.getElementById('st-skills-breakdown');
    if (skillBox) {
      const skillsMeta = [
        { key: 'listening', icon: '🎧', title: 'Listening' },
        { key: 'reading', icon: '📖', title: 'Reading' },
        { key: 'writing', icon: '✍️', title: 'Writing' },
        { key: 'speaking', icon: '🎙', title: 'Speaking' }
      ];
      skillBox.innerHTML = skillsMeta.map((s) => {
        const band = state.latestBands[s.key];
        const used = state.weeklyUsage[s.key] || 0;
        const limitTxt = state.plan === 'premium'
          ? `${used} ta (Cheksiz)`
          : `${used} / ${window.NFStorage.BASIC_LIMITS[s.key]} (Haftalik)`;
        return `<div class="glass-card criterion-card" style="padding:16px">
          <div style="font-size:1.3rem">${s.icon}</div>
          <div class="score">${band ? band.toFixed(1) : '—'}</div>
          <div class="label" style="font-weight:700;color:var(--text-primary)">${s.title} Band</div>
          <div style="font-size:0.75rem;color:var(--text-secondary);margin-top:4px">${limitTxt}</div>
        </div>`;
      }).join('');
    }

    const days = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
    const maxVal = Math.max(4, ...state.weeklyDays);
    const chart = document.getElementById('weekly-bar-chart');
    if (chart) {
      chart.innerHTML = state.weeklyDays.map((val, idx) => {
        const h = Math.round((val / maxVal) * 140) + 6;
        return `<div class="bar-col">
          <span class="bar-val">${val}</span>
          <div class="bar-fill" style="height:${h}px"></div>
          <span class="bar-day">${days[idx]}</span>
        </div>`;
      }).join('');
    }

    const vDone = Object.values(state.completedParts.velum).reduce((s, a) => s + a.length, 0);
    const jDone = Object.values(state.completedParts.jumpinto).reduce((s, a) => s + a.length, 0);
    setTxt('stats-velum-count', `${vDone} / 12 part`);
    setTxt('stats-jumpinto-count', `${jDone} / 12 part`);
    const vBar = document.getElementById('stats-velum-bar');
    const jBar = document.getElementById('stats-jumpinto-bar');
    if (vBar) vBar.style.width = `${Math.min(100, Math.round((vDone / 12) * 100))}%`;
    if (jBar) jBar.style.width = `${Math.min(100, Math.round((jDone / 12) * 100))}%`;

    const hist = document.getElementById('stats-history-list');
    if (hist) {
      hist.innerHTML = state.historyLog.length
        ? state.historyLog.slice(0, 8).map((h) => `
          <div class="q-item" style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;margin-bottom:8px">
            <div><strong>${h.source} • ${h.skill} (${h.partLabel})</strong><div style="font-size:0.78rem;color:var(--text-secondary)">${h.date}</div></div>
            <span class="part-pill done">Band ${h.band ? h.band.toFixed(1) : '—'}</span>
          </div>`).join('')
        : '<p style="color:var(--text-secondary)">Hali mashg\'ulot bajarilmagan. Birinchi testni boshlang!</p>';
    }

    // Flashcard
    const card = window.NFTools.VOCAB_DECK[UI.vocabIdx % window.NFTools.VOCAB_DECK.length];
    const vBox = document.getElementById('vocab-flashcard');
    if (vBox) {
      if (state.plan !== 'premium') {
        vBox.innerHTML = `🔒 <strong>C1/C2 Flashcards & Xatolar daftari</strong> Premium foydalanuvchilar uchun. <button class="btn btn-sm btn-gold" onclick="window.NFApp.openPremiumModal()" style="margin-top:10px">30,000 so'm • Premium ochish</button>`;
      } else {
        vBox.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <span class="part-pill done">${card.level}</span>
            <span style="font-size:0.8rem;color:var(--text-secondary)">${UI.vocabIdx + 1}/${window.NFTools.VOCAB_DECK.length}</span>
          </div>
          <h3 style="font-size:1.4rem;color:var(--accent-1)">${card.word} <small style="color:var(--text-secondary);font-size:0.85rem">${card.ipa}</small></h3>
          ${UI.vocabFlipped
            ? `<p style="margin-top:8px"><strong>Ma'nosi:</strong> ${card.uz}</p><p style="font-size:0.86rem;color:#cbd5e1;margin-top:4px"><em>"${card.ex}"</em></p>`
            : `<p style="margin-top:8px;color:var(--text-secondary)">Tarjimasini ko'rish uchun "Aylantirish"ni bosing</p>`}
          <div style="display:flex;gap:8px;margin-top:14px">
            <button class="btn btn-sm btn-secondary" onclick="window.NFApp.flipVocab()">🔄 Aylantirish</button>
            <button class="btn btn-sm btn-primary" onclick="window.NFApp.nextVocab()">Keyingi →</button>
            <button class="btn btn-sm btn-secondary" onclick="window.NFTools.AudioController.speakSingle('${card.word}')">🔊</button>
          </div>`;
      }
    }

    // Mistakes Notebook
    const mBox = document.getElementById('mistakes-notebook');
    if (mBox) {
      if (state.plan !== 'premium') {
        mBox.innerHTML = '<p style="color:var(--text-secondary);font-size:0.86rem">🔒 Xatolar tahlili Premium rejimda saqlanadi.</p>';
      } else if (!state.mistakes.length) {
        mBox.innerHTML = '<p style="color:var(--text-secondary);font-size:0.86rem">Hozircha xatolar yo\'q — ajoyib!</p>';
      } else {
        mBox.innerHTML = state.mistakes.slice(0, 5).map((m) => `
          <div class="q-item" style="padding:10px;margin-bottom:8px">
            <div style="font-size:0.84rem;font-weight:600">${m.prompt}</div>
            <div style="font-size:0.8rem;color:#fca5a5">Sizniki: ${m.yours} → <span style="color:#6ee7b7">To'g'risi: ${m.correct}</span></div>
          </div>`).join('');
      }
    }
  }

  // ==================== PREMIUM & CARD PAYMENT ====================
  function openPremiumModal() {
    const m = document.getElementById('premium-modal');
    if (!m) return;
    document.getElementById('checkout-card-number').textContent = state.ownerConfig.cardNumber;
    document.getElementById('checkout-card-holder').textContent = `${state.ownerConfig.cardHolder} (${state.ownerConfig.bankType})`;
    document.getElementById('checkout-price').textContent = `${Number(state.ownerConfig.priceUzs).toLocaleString('uz-UZ')} so'm`;
    m.classList.add('open');
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
  }

  function copyCardNumber() {
    navigator.clipboard?.writeText(state.ownerConfig.cardNumber.replace(/\s+/g, ''));
    toast('💳 Karta raqami nusxalandi!');
  }

  function getUserId() {
    let id = '';
    try { id = localStorage.getItem('nf_uid') || ''; } catch (_) {}
    if (!id) {
      id = (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : 'u-' + Date.now() + '-' + Math.random().toString(36).slice(2, 14);
      try { localStorage.setItem('nf_uid', id); } catch (_) {}
    }
    return id;
  }

  let pollTimer = null;
  function stopPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  function startPolling() {
    stopPolling();
    let ticks = 0;
    pollTimer = setInterval(async () => {
      ticks++;
      const s = await syncPremium();
      if ((s && s.lastStatus !== 'pending') || ticks > 720) stopPolling(); // ~1 soat
    }, 5000);
  }

  // Premium holati HAR DOIM serverdan olinadi (brauzerdagi qiymatga ishonilmaydi)
  async function syncPremium() {
    try {
      const res = await fetch('/api/status?userId=' + encodeURIComponent(getUserId()), { cache: 'no-store' });
      if (!res.ok) return null;
      const s = await res.json();
      const wasPremium = state.plan === 'premium';
      state.plan = s.premium ? 'premium' : 'basic';
      state.premiumUntil = s.premium ? s.premiumUntil : null;
      window.NFStorage.saveState(state);
      renderAll();
      if (s.premium && !wasPremium) {
        toast('👑 Tabriklaymiz! To\'lovingiz tasdiqlandi, Premium yoqildi!');
        closeModal('premium-modal');
      }
      if (s.lastStatus === 'rejected' && s.lastPaymentId && state.seenRejectedId !== s.lastPaymentId) {
        state.seenRejectedId = s.lastPaymentId;
        window.NFStorage.saveState(state);
        toast('❌ To\'lov tasdiqlanmadi. Ma\'lumotlarni tekshirib qayta yuboring yoki admin bilan bog\'laning.');
      }
      return s;
    } catch (_) {
      return null;
    }
  }

  async function submitCardPayment(e) {
    e.preventDefault();
    const payerName = document.getElementById('pay-user-name').value.trim() || state.userName;
    const senderLast4 = document.getElementById('pay-last4').value.trim();
    const receiptRef = document.getElementById('pay-receipt').value.trim();
    if (!/^\d{4}$/.test(senderLast4) || receiptRef.length < 4) {
      toast('Karta oxirgi 4 ta raqami va chek raqamini to\'g\'ri kiriting!');
      return;
    }

    const btn = e.target.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Yuborilmoqda...'; }
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: getUserId(), userName: payerName, senderLast4, receiptRef })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast('❌ ' + (data.error || 'Xatolik yuz berdi. Qayta urinib ko\'ring.'));
        return;
      }
      toast('📩 Ariza adminga yuborildi! Tasdiqlangach Premium avtomatik yoqiladi.');
      e.target.reset();
      closeModal('premium-modal');
      startPolling();
    } catch (_) {
      toast('❌ Internetga ulanishda xatolik. Qayta urinib ko\'ring.');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '💳 To\'lov qildim — Tasdiqlashga yuborish'; }
    }
  }

  // ==================== ADMIN & SETTINGS ====================
  function renderAdminPanel() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set('cfg-user-name', state.userName);
    set('cfg-exam-date', state.examDate || '');
    set('cfg-ai-provider', state.aiProvider || 'openai');
    set('cfg-openai-key', state.openaiApiKey || '');
    set('cfg-gemini-key', state.geminiApiKey || '');
    set('cfg-season-select', state.seasonMode || 'auto');
  }

  function saveUserSettings(e) {
    e.preventDefault();
    state.userName = document.getElementById('cfg-user-name').value.trim() || 'IELTS Candidate';
    state.examDate = document.getElementById('cfg-exam-date').value;
    state.aiProvider = document.getElementById('cfg-ai-provider').value;
    state.openaiApiKey = document.getElementById('cfg-openai-key').value.trim();
    state.geminiApiKey = document.getElementById('cfg-gemini-key').value.trim();
    state.seasonMode = document.getElementById('cfg-season-select').value;
    window.NFSeason.applySeason(state.seasonMode);
    window.NFStorage.saveState(state);
    renderAll();
    toast('💾 Sozlamalar saqlandi!');
  }

  function cycleSeasonPreview() {
    const order = ['auto', 'winter', 'spring', 'summer', 'autumn'];
    const idx = order.indexOf(state.seasonMode || 'auto');
    state.seasonMode = order[(idx + 1) % order.length];
    window.NFSeason.applySeason(state.seasonMode);
    window.NFStorage.saveState(state);
    const s = state.seasonMode === 'auto' ? window.NFSeason.detectRealSeason() : state.seasonMode;
    toast(`🎨 Fasl mavzusi: ${window.NFSeason.SEASONS[s].uzName} (${state.seasonMode === 'auto' ? 'Avtomatik' : 'Qo\'lda'})`);
  }

  function renderAll() {
    renderHeader();
    renderDashboard();
    if (UI.view === 'listening') renderListening();
    if (UI.view === 'reading') renderReading();
    if (UI.view === 'writing') renderWriting();
    if (UI.view === 'speaking') renderSpeaking();
    if (UI.view === 'stats') renderStats();
    if (UI.view === 'settings') renderAdminPanel();
  }

  window.NFApp = {
    navigate,
    switchSource,
    selectListeningPart: (p) => { window.NFTools.AudioController.stop(); UI.listeningPart = p; renderListening(); },
    playListeningAudio,
    stopListeningAudio: () => window.NFTools.AudioController.stop(),
    checkListening,
    selectReadingPart: (p) => { UI.readingPart = p; renderReading(); },
    setHighlightColor: (c) => { UI.highlightColor = c; highlightSelection(); },
    checkReading,
    selectWritingTask: (t) => { UI.writingTask = t; renderWriting(); },
    updateWritingWordCount,
    toggleWritingTimer,
    evaluateWritingAI,
    selectSpeakingPart: (p) => { UI.speakingPart = p; renderSpeaking(); },
    startCuePrep,
    toggleSpeakingMic,
    evaluateSpeakingAI,
    flipVocab: () => { UI.vocabFlipped = !UI.vocabFlipped; renderStats(); },
    nextVocab: () => { UI.vocabIdx = (UI.vocabIdx + 1) % window.NFTools.VOCAB_DECK.length; UI.vocabFlipped = false; renderStats(); },
    exportReport: () => {
      if (state.plan !== 'premium') { openPremiumModal(); toast('Hisobot eksporti Premium funksiyasi!'); return; }
      window.NFTools.exportWeeklyReport(state);
    },
    openPremiumModal,
    closeModal,
    copyCardNumber,
    submitCardPayment,
    saveUserSettings,
    loadDemoStats: () => {
      state.weeklyDays = [2, 3, 1, 4, 2, 3, 2];
      state.weeklyMinutes = 245;
      state.streakDays = 7;
      state.weeklyUsage = { listening: 2, reading: 2, writing: 1, speaking: 1 };
      state.latestBands = { listening: 7.5, reading: 7.0, writing: 6.5, speaking: 7.5 };
      state.completedParts = {
        velum: { listening: ['Part 1', 'Part 2'], reading: ['Part 1'], writing: ['Task 1'], speaking: ['Part 1'] },
        jumpinto: { listening: ['Part 1'], reading: ['Part 1', 'Part 2'], writing: ['Task 2'], speaking: ['Part 2'] }
      };
      state.historyLog = [
        { id: 1, date: new Date().toLocaleString('uz-UZ'), source: 'Velum', skill: 'LISTENING', partLabel: 'Part 2', band: 7.5 },
        { id: 2, date: new Date().toLocaleString('uz-UZ'), source: 'JumpInto', skill: 'READING', partLabel: 'Part 2', band: 7.0 },
        { id: 3, date: new Date().toLocaleString('uz-UZ'), source: 'Velum', skill: 'WRITING', partLabel: 'Task 2', band: 6.5 },
        { id: 4, date: new Date().toLocaleString('uz-UZ'), source: 'JumpInto', skill: 'SPEAKING', partLabel: 'Part 2', band: 7.5 }
      ];
      window.NFStorage.saveState(state);
      renderAll();
      toast('📊 Namuna haftalik statistika ulandi!');
    },
    resetStats: () => {
      state.weeklyDays = [0, 0, 0, 0, 0, 0, 0];
      state.weeklyMinutes = 0;
      state.streakDays = 1;
      state.weeklyUsage = { listening: 0, reading: 0, writing: 0, speaking: 0 };
      state.latestBands = { listening: 0, reading: 0, writing: 0, speaking: 0 };
      state.completedParts = {
        velum: { listening: [], reading: [], writing: [], speaking: [] },
        jumpinto: { listening: [], reading: [], writing: [], speaking: [] }
      };
      state.historyLog = [];
      state.mistakes = [];
      window.NFStorage.saveState(state);
      renderAll();
      toast('🗑 Statistika tozalandi!');
    },
    cycleSeasonPreview
  };

  document.addEventListener('DOMContentLoaded', () => {
    window.NFSeason.applySeason(state.seasonMode || 'auto');
    window.NFSeason.startCanvasLoop();
    renderAll();
    syncPremium().then((st) => { if (st && st.lastStatus === 'pending') startPolling(); });
  });
})();
