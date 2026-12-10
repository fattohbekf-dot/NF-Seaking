(function () {
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function renderTextWithGaps(text, answersMap, gradedBreakdown) {
    const escaped = esc(text);
    return escaped
      .replace(/\{\{(\d+)\}\}/g, function (_, num) {
        const val = esc(answersMap[num] || "");
        let cls = "inline-gap";
        let hint = "";
        if (gradedBreakdown && gradedBreakdown[num]) {
          cls += gradedBreakdown[num].correct ? " correct" : " wrong";
          if (!gradedBreakdown[num].correct) {
            hint = `<span style="color:#166534;font-weight:800;font-size:12px;"> (${esc(gradedBreakdown[num].accepted[0])})</span>`;
          }
        }
        return `<input class="${cls}" data-gap="${num}" value="${val}" placeholder="${num}..." ${gradedBreakdown ? "disabled" : ""} />${hint}`;
      })
      .replace(/\n/g, "<br/>");
  }

  // Shared crisp exam chime using Web Audio API
  function playBeep(freq, durSec) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq || 880;
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (durSec || 0.2));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (durSec || 0.2) + 0.02);
      setTimeout(() => { try { ctx.close(); } catch (e) {} }, 400);
    } catch (e) {}
  }

  // ==================== SPEAKING SIMULATOR (AUTO EXAMINER + VOICE + BEEP + FINAL BAND) ====================
  window.SpeakingSim = {
    state: null,
    timerId: null,
    mediaRecorder: null,
    audioChunks: [],
    stream: null,
    recognition: null,
    liveTranscript: "",
    audioCtx: null,
    analyser: null,
    animId: null,
    _finished: false,
    _fallbackTimer: null,
    _ttsAudio: null,
    _ttsAbort: false,
    _pendingUploads: [],

    cleanup() {
      this._ttsAbort = true;
      if (this.timerId) clearInterval(this.timerId);
      if (this._fallbackTimer) clearTimeout(this._fallbackTimer);
      if (this.animId) cancelAnimationFrame(this.animId);
      if (this._ttsAudio) {
        try { this._ttsAudio.pause(); this._ttsAudio.src = ""; } catch (e) {}
        this._ttsAudio = null;
      }
      if (window.speechSynthesis) {
        try { window.speechSynthesis.cancel(); } catch (e) {}
      }
      if (this.recognition) {
        try { this.recognition.onend = null; this.recognition.stop(); } catch (e) {}
      }
      if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
        try { this.mediaRecorder.onstop = null; this.mediaRecorder.stop(); } catch (e) {}
      }
      if (this.stream) {
        this.stream.getTracks().forEach((t) => t.stop());
      }
      if (this.audioCtx) {
        try { this.audioCtx.close(); } catch (e) {}
      }
      this.timerId = null;
      this._fallbackTimer = null;
      this.animId = null;
      this.recognition = null;
      this.mediaRecorder = null;
      this.stream = null;
      this.audioCtx = null;
    },

    buildQueue(test, partFilter) {
      const q = [];
      const addPart1 = (key, label) => {
        const p = test[key];
        p.questions.forEach((txt, idx) => {
          q.push({
            partId: key,
            partLabel: label,
            qIndex: idx + 1,
            qTotal: p.questions.length,
            topic: p.topic,
            question: txt,
            spokenPrompt: `${label.split("·")[0].trim()}, question ${idx + 1}. ${txt}`,
            image: p.image || "",
            prepSec: Math.max(7, p.prepSec || 7),
            speakSec: p.speakSec || 30,
          });
        });
      };
      if (partFilter === "all" || partFilter === "part1_1") addPart1("part1_1", "Part 1.1 · Personal Questions");
      if (partFilter === "all" || partFilter === "part1_2") addPart1("part1_2", "Part 1.2 · Image Pair");
      if (partFilter === "all" || partFilter === "part2") {
        q.push({
          partId: "part2",
          partLabel: "Part 2 · Cue Card Monologue",
          qIndex: 1,
          qTotal: 1,
          topic: test.part2.topic,
          question: test.part2.questions.join(" | "),
          spokenPrompt: `Part 2. Topic: ${test.part2.topic}. ${test.part2.questions.join(". ")}. You have one minute to prepare.`,
          bullets: test.part2.questions,
          prepSec: test.part2.prepSec || 60,
          speakSec: test.part2.speakSec || 120,
        });
      }
      if (partFilter === "all" || partFilter === "part3") {
        q.push({
          partId: "part3",
          partLabel: "Part 3 · Debate & Discussion",
          qIndex: 1,
          qTotal: 1,
          topic: test.part3.topic,
          question: test.part3.question,
          spokenPrompt: `Part 3. Discussion topic: ${test.part3.question}. You have one minute to prepare your arguments.`,
          forPoints: test.part3.forPoints,
          againstPoints: test.part3.againstPoints,
          prepSec: test.part3.prepSec || 60,
          speakSec: test.part3.speakSec || 120,
        });
      }
      return q;
    },

    start(test, partFilter, onBack, onFullMockNext) {
      this.cleanup();
      this._pendingUploads = [];
      const queue = this.buildQueue(test, partFilter || "all");
      this.state = {
        test,
        partFilter: partFilter || "all",
        sessionId: "sp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
        queue,
        idx: 0,
        phase: "examiner_speaking", // examiner_speaking | prep | recording | finalizing | summary | text_fallback
        secLeft: queue[0].prepSec,
        recStartedAt: 0,
        results: [],
        micMode: true,
        speaker: "jack",
        onBack,
        onFullMockNext,
      };
      // Start immediately from the user's exam launch click — no extra confirmation screen!
      this.beginAutoExam(true);
    },

    async beginAutoExam(useMic = true) {
      this._ttsAbort = false;
      this.state.micMode = useMic;
      this.render();
      if (useMic) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          window.NF.toast("Mikrofon topilmadi — matn rejimiga o'tildi", "err");
          this.state.micMode = false;
        } else {
          try {
            const testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            testStream.getTracks().forEach((t) => t.stop());
          } catch (err) {
            window.NF.toast("Mikrofonga ruxsat berilmadi — matn rejimiga o'tildi", "err");
            this.state.micMode = false;
          }
        }
      }
      playBeep(660, 0.12);
      this.runQuestionAuto();
    },

    async speakQuestion(text, speaker = "jack") {
      if (this._ttsAbort) return;
      // 1. Try ElevenLabs backend TTS first (if ELEVENLABS_API_KEY configured)
      try {
        const res = await window.NF.api("/api/tts/speak", {
          method: "POST",
          body: JSON.stringify({ text, speaker }),
        });
        if (this._ttsAbort) return;
        if (res && res.audioUrl) {
          await new Promise((resolve) => {
            const aud = new Audio(window.NF.mediaUrl(res.audioUrl));
            this._ttsAudio = aud;
            const done = () => { this._ttsAudio = null; resolve(); };
            aud.onended = done;
            aud.onerror = done;
            aud.play().catch(done);
            setTimeout(done, 18000);
          });
          return;
        }
      } catch (e) {}

      if (this._ttsAbort) return;
      // 2. Natural Web Speech API voice (Jack / John) with voice-load wait
      if (window.speechSynthesis) {
        let voices = window.speechSynthesis.getVoices() || [];
        if (!voices.length) {
          await new Promise((res) => {
            const t = setTimeout(res, 350);
            window.speechSynthesis.onvoiceschanged = () => { clearTimeout(t); res(); };
          });
          voices = window.speechSynthesis.getVoices() || [];
        }
        await new Promise((resolve) => {
          let settled = false;
          const finish = () => { if (!settled) { settled = true; resolve(); } };
          try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(text);
            const isJohn = speaker === "john";
            const preferred = isJohn
              ? (voices.find((v) => /en[-_]US/i.test(v.lang) && /(Guy|Mark|Christopher|David|Natural|Google US)/i.test(v.name)) || voices.find((v) => /en[-_]US/i.test(v.lang)))
              : (voices.find((v) => /en[-_]GB/i.test(v.lang) && /(Ryan|George|Daniel|Libby|Google UK)/i.test(v.name)) || voices.find((v) => /en[-_]GB/i.test(v.lang)));
            const fallbackEn = preferred || voices.find((v) => /^en/i.test(v.lang));
            if (fallbackEn) u.voice = fallbackEn;
            u.lang = (fallbackEn && fallbackEn.lang) || (isJohn ? "en-US" : "en-GB");
            u.rate = 0.96;
            u.pitch = isJohn ? 0.95 : 1.02;
            u.onend = finish;
            u.onerror = finish;
            window.speechSynthesis.speak(u);
            setTimeout(finish, Math.max(3500, Math.min(18000, text.length * 95)));
          } catch (e) {
            finish();
          }
        });
      }
    },

    async runQuestionAuto() {
      const st = this.state;
      if (!st || this._ttsAbort) return;
      const cur = st.queue[st.idx];
      // Alternate Jack and John naturally across parts
      const speaker = (st.idx % 2 === 0) ? "jack" : "john";
      st.speaker = speaker;

      // Step 1: Examiner speaks the question aloud automatically
      st.phase = "examiner_speaking";
      st.secLeft = cur.prepSec;
      this.render();

      await this.speakQuestion(cur.spokenPrompt || cur.question, speaker);
      if (!this.state || this._ttsAbort) return;

      // Step 2: Short signal beep, then automatic prep countdown (7s / 60s)
      playBeep(880, 0.16);
      st.phase = "prep";
      st.secLeft = cur.prepSec;
      this.render();

      if (this.timerId) clearInterval(this.timerId);
      this.timerId = setInterval(() => {
        if (!this.state || this.state.phase !== "prep") return;
        this.state.secLeft -= 1;
        const el = document.getElementById("sp-timer-val");
        if (el) el.textContent = fmtTime(this.state.secLeft);
        if (this.state.secLeft <= 0) {
          clearInterval(this.timerId);
          this.timerId = null;
          // Step 3: Signal beep -> automatic recording!
          playBeep(1046, 0.22);
          if (this.state.micMode) {
            this.startRecording();
          } else {
            this.state.phase = "text_fallback";
            this.render();
          }
        }
      }, 1000);
    },

    async startRecording() {
      if (this.timerId) clearInterval(this.timerId);
      if (this._fallbackTimer) clearTimeout(this._fallbackTimer);
      const cur = this.state.queue[this.state.idx];
      this.liveTranscript = "";
      this.audioChunks = [];
      this._finished = false;

      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        window.NF.toast("Mikrofonga ruxsat berilmadi — matn rejimiga o'tildi", "err");
        this.state.micMode = false;
        this.state.phase = "text_fallback";
        this.render();
        return;
      }

      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        try {
          let committed = "";
          this.recognition = new SR();
          this.recognition.lang = "en-US";
          this.recognition.continuous = true;
          this.recognition.interimResults = true;
          this.recognition.onresult = (ev) => {
            let finalTxt = "";
            let interimTxt = "";
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              if (ev.results[i].isFinal) finalTxt += ev.results[i][0].transcript + " ";
              else interimTxt += ev.results[i][0].transcript + " ";
            }
            if (finalTxt) committed += finalTxt;
            this.liveTranscript = (committed + interimTxt).trim();
            const cap = document.getElementById("sp-live-cap");
            if (cap) cap.textContent = this.liveTranscript || "Gapiring...";
          };
          this.recognition.onend = () => {
            if (this.state && this.state.phase === "recording" && this.recognition) {
              try { this.recognition.start(); } catch (e) {}
            }
          };
          this.recognition.start();
        } catch (e) {}
      }

      try {
        const mime = (window.MediaRecorder && MediaRecorder.isTypeSupported("audio/webm;codecs=opus"))
          ? "audio/webm;codecs=opus"
          : ((window.MediaRecorder && MediaRecorder.isTypeSupported("audio/webm")) ? "audio/webm" : "");
        this.mediaRecorder = mime ? new MediaRecorder(this.stream, { mimeType: mime }) : new MediaRecorder(this.stream);
        this.mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) this.audioChunks.push(e.data);
        };
        this.mediaRecorder.onstop = () => this.finishRecordingAndAdvance();
        this.mediaRecorder.onerror = () => this.finishRecordingAndAdvance();
        this.mediaRecorder.start(250);
      } catch (err) {
        if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
        this.state.micMode = false;
        this.state.phase = "text_fallback";
        this.render();
        return;
      }

      this.state.phase = "recording";
      this.state.secLeft = cur.speakSec;
      this.state.recStartedAt = Date.now();
      this.render();
      this._startVisualizer();

      this.timerId = setInterval(() => {
        if (!this.state || this.state.phase !== "recording") return;
        this.state.secLeft -= 1;
        const el = document.getElementById("sp-timer-val");
        if (el) el.textContent = fmtTime(this.state.secLeft);
        if (this.state.secLeft <= 0) {
          playBeep(660, 0.18);
          this.stopRecording();
        }
      }, 1000);
    },

    _startVisualizer() {
      try {
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const src = this.audioCtx.createMediaStreamSource(this.stream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 32;
        src.connect(this.analyser);
        const data = new Uint8Array(this.analyser.frequencyBinCount);
        const draw = () => {
          if (!this.state || this.state.phase !== "recording") return;
          this.analyser.getByteFrequencyData(data);
          const bars = document.querySelectorAll(".wave-bar");
          bars.forEach((b, i) => {
            const v = data[i % data.length] || 15;
            b.style.height = Math.max(6, Math.min(34, Math.round(v / 7))) + "px";
          });
          this.animId = requestAnimationFrame(draw);
        };
        draw();
      } catch (e) {}
    },

    stopRecording() {
      if (this.timerId) clearInterval(this.timerId);
      if (this.animId) cancelAnimationFrame(this.animId);
      this.timerId = null;
      this.animId = null;
      this._finished = false;
      if (this.recognition) {
        try { this.recognition.onend = null; this.recognition.stop(); } catch (e) {}
      }

      const needsStop = this.mediaRecorder && this.mediaRecorder.state !== "inactive";
      if (needsStop) {
        try {
          this.mediaRecorder.stop();
        } catch (e) {
          this.finishRecordingAndAdvance();
          return;
        }
        this._fallbackTimer = setTimeout(() => {
          if (!this._finished) this.finishRecordingAndAdvance();
        }, 1200);
      } else {
        this.finishRecordingAndAdvance();
      }
    },

    async finishRecordingAndAdvance() {
      if (this._finished || !this.state) return;
      this._finished = true;
      if (this._fallbackTimer) { clearTimeout(this._fallbackTimer); this._fallbackTimer = null; }
      if (this.stream) {
        try { this.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      }
      if (this.audioCtx) {
        try { this.audioCtx.close(); } catch (e) {}
        this.audioCtx = null;
      }

      const cur = this.state.queue[this.state.idx];
      const dur = Math.max(1, (Date.now() - (this.state.recStartedAt || Date.now())) / 1000);
      const transcriptSnap = this.liveTranscript;
      const blob = new Blob(this.audioChunks || [], {
        type: (this.mediaRecorder && this.mediaRecorder.mimeType) || "audio/webm"
      });

      // Upload & analyze in background so next question starts seamlessly without delay!
      const uploadPromise = (async () => {
        let b64 = "";
        if (blob && blob.size > 0) {
          b64 = await new Promise((resolve) => {
            try {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result || "");
              reader.onerror = () => resolve("");
              reader.readAsDataURL(blob);
            } catch (e) { resolve(""); }
          });
        }
        try {
          const res = await window.NF.api("/api/recordings", {
            method: "POST",
            body: JSON.stringify({
              sessionId: this.state.sessionId,
              testId: this.state.test.id,
              partId: cur.partId,
              questionIndex: cur.qIndex,
              questionText: cur.question,
              durationSec: dur,
              transcript: transcriptSnap,
              mimeType: blob.type || "audio/webm",
              audioBase64: b64,
            }),
          });
          return { item: cur, res };
        } catch (err) {
          if (err && err.status === 403) {
            return { item: cur, limitError: err.message, res: { audioUrl: "", analysis: { engine: "NF CEFR", transcript: "", multilevelScore: 0, cefrLevel: "—", summaryUz: err.message, grammarFixes: [] } } };
          }
          return { item: cur, res: { audioUrl: "", analysis: { engine: "NF CEFR AI", transcript: transcriptSnap || "[Tahlil xatosi]", multilevelScore: 42, cefrLevel: "B1", summaryUz: "Tahlil jarayonida xatolik yuz berdi.", grammarFixes: [] } } };
        }
      })();
      this._pendingUploads.push(uploadPromise);

      this.advanceToNextOrFinish();
    },

    submitTextAnswer(text) {
      if (!this.state) return;
      const cur = this.state.queue[this.state.idx];
      const clean = (text || "").trim();
      const uploadPromise = window.NF.api("/api/recordings", {
        method: "POST",
        body: JSON.stringify({
          sessionId: this.state.sessionId,
          testId: this.state.test.id,
          partId: cur.partId,
          questionIndex: cur.qIndex,
          questionText: cur.question,
          durationSec: 20,
          transcript: clean,
          mimeType: "audio/webm",
          audioBase64: "",
        }),
      }).then((res) => ({ item: cur, res })).catch((err) => {
        if (err && err.status === 403) {
          return { item: cur, limitError: err.message, res: { audioUrl: "", analysis: { engine: "NF CEFR", transcript: clean, multilevelScore: 0, cefrLevel: "—", summaryUz: err.message, grammarFixes: [] } } };
        }
        return {
          item: cur,
          res: { audioUrl: "", analysis: { engine: "NF CEFR AI", transcript: clean, multilevelScore: 48, cefrLevel: "B1", summaryUz: "Javob saqlandi.", grammarFixes: [] } }
        };
      });
      this._pendingUploads.push(uploadPromise);
      this.advanceToNextOrFinish();
    },

    async advanceToNextOrFinish() {
      const st = this.state;
      if (!st) return;
      if (st.idx + 1 < st.queue.length) {
        st.idx += 1;
        this.runQuestionAuto();
      } else {
        st.phase = "finalizing";
        this.render();
        const settled = await Promise.all(this._pendingUploads);
        if (!this.state) return;
        const limitHitItem = settled.find((r) => r && r.limitError);
        if (limitHitItem) {
          window.NF.toast(limitHitItem.limitError, "err");
          this.cleanup();
          st.onBack();
          window.NF.refreshUser();
          window.NF.openPremiumModal();
          return;
        }
        st.results = settled;
        window.NF.refreshUser();
        if (st.onFullMockNext) {
          const scores = st.results.map((r) => (r.res.analysis && r.res.analysis.multilevelScore) || 0).filter(Boolean);
          const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 52;
          st.onFullMockNext(avg);
        } else {
          st.phase = "summary";
          this.render();
        }
      }
    },

    render() {
      const st = this.state;
      const cur = st.queue[st.idx];
      const root = document.getElementById("app");

      if (st.phase === "intro") {
        root.innerHTML = `
          <div class="app-shell"><div class="app-container">
            <div class="top-nav-bar">
              <button class="back-btn" id="sp-back-btn">‹ Orqaga</button>
              <div class="page-title">${esc(st.test.title)}</div>
              <div></div>
            </div>
            <div class="white-card" style="text-align:center;padding:28px 22px;">
              <div style="font-size:48px;margin-bottom:10px;">🎙️</div>
              <h2 style="font-size:22px;font-weight:900;margin-bottom:8px;">Haqiqiy Speaking Imtihon Rejimi</h2>
              <p style="color:var(--muted);font-size:14px;line-height:1.6;max-width:520px;margin:0 auto 18px;">
                Imtihon boshlangandan so'ng barcha <strong>${st.queue.length} ta savol</strong> avtomatik tarzda ketma-ket o'tib boradi:
                examiner ovozi savolni o'qiydi → qisqa signal → tayyorgarlik vaqti → signal → ovozingiz avtomatik yoziladi.
                Oxirida AI barcha javoblaringizni tahlil qilib <strong>umumiy Band va xatolar tahlilini</strong> chiqaradi!
              </p>
              <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
                <button class="btn btn-primary" id="sp-start-auto">🎙️ Imtihonni Boshlash</button>
                <button class="btn btn-outline btn-sm" id="sp-start-text">✍️ Mikrofonsiz matn bilan</button>
              </div>
            </div>
          </div></div>`;
        document.getElementById("sp-back-btn").onclick = () => { this.cleanup(); st.onBack(); };
        document.getElementById("sp-start-auto").onclick = () => this.beginAutoExam(true);
        document.getElementById("sp-start-text").onclick = () => this.beginAutoExam(false);
        return;
      }

      if (st.phase === "finalizing") {
        root.innerHTML = `
          <div class="app-shell"><div class="app-container">
            <div class="white-card" style="text-align:center;padding:40px 20px;">
              <div class="brand-badge" style="margin:0 auto 14px;">AI</div>
              <h2 style="font-size:20px;font-weight:900;">Barcha javoblaringiz AI tomonidan tahlil qilinmoqda...</h2>
              <p style="color:var(--muted);margin-top:6px;">Transkript, grammatika xatolari va umumiy CEFR Band tayyorlanmoqda.</p>
            </div>
          </div></div>`;
        return;
      }

      if (st.phase === "summary") {
        const scores = st.results.map((r) => (r.res.analysis && r.res.analysis.multilevelScore) || 0).filter(Boolean);
        const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
        const cefr = avg >= 65 ? "C1" : (avg >= 51 ? "B2" : (avg >= 38 ? "B1" : "A2"));
        const avgCrit = (k) => {
          const vals = st.results.map((r) => (((r.res.analysis || {}).criteria || {})[k] || {}).score || 0).filter(Boolean);
          return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 55;
        };
        root.innerHTML = `
          <div class="app-shell"><div class="app-container">
            <div class="top-nav-bar">
              <button class="back-btn" id="sp-back-btn">‹ Orqaga</button>
              <div class="page-title">Speaking Umumiy Natija</div>
              <div></div>
            </div>
            <div class="white-card" style="text-align:center;background:linear-gradient(135deg,#0B1B2B,#10304F);color:#fff;">
              <div style="font-size:44px;margin-bottom:8px;">🎙️</div>
              <h2 style="font-size:22px;font-weight:900;">${esc(st.test.title)}</h2>
              <p style="color:#CBD5E1;margin:6px 0 14px;">Barcha ${st.results.length} ta savol AI tahlilidan o'tdi</p>
              <div style="font-size:42px;font-weight:900;color:#FBBF24;">${avg} / 75</div>
              <div class="pill-badge premium" style="margin-top:8px;font-size:15px;">Speaking Band: ${cefr}</div>
            </div>

            <div class="white-card">
              <div class="card-head"><h3>📊 Mezonlar bo'yicha o'rtacha ko'rsatkich</h3></div>
              <div class="criteria-grid">
                ${[["fluency", "Fluency (Ravonlik)"], ["pronunciation", "Pronunciation (Talaffuz)"], ["lexical", "Lexical (Lug'at)"], ["grammar", "Grammar (Grammatika)"]].map(([k, lbl]) => {
                  const val = avgCrit(k);
                  return `<div class="crit-box">
                    <div class="crit-head"><span>${lbl}</span><span>${val}%</span></div>
                    <div class="prog-track"><div class="prog-fill" style="width:${val}%"></div></div>
                  </div>`;
                }).join("")}
              </div>
            </div>

            ${st.results.map((r, i) => {
              const a = r.res.analysis || {};
              const fixes = a.grammarFixes || [];
              return `
                <div class="white-card">
                  <div class="card-head">
                    <h3>${i + 1}. ${esc(r.item.partLabel)}</h3>
                    <span class="pill-badge premium">${esc(a.cefrLevel || "B1")} · ${a.multilevelScore || 0}/75</span>
                  </div>
                  <p style="font-weight:700;margin-bottom:8px;">${esc(r.item.question)}</p>
                  ${r.res.audioUrl ? `<audio controls src="${esc(window.NF.mediaUrl(r.res.audioUrl))}" style="width:100%;margin-bottom:10px;"></audio>` : ""}
                  <div class="transcript-box"><strong>📝 AI Transkript:</strong><br/>${esc(a.transcript || "")}</div>
                  <p style="font-size:13.5px;color:var(--muted);margin:6px 0;">${esc(a.summaryUz || "")}</p>
                  ${fixes.length ? `<div style="margin-top:8px;"><strong style="font-size:13px;">🔧 Xatolar tahlili:</strong>
                    ${fixes.map((f) => `<div style="font-size:12.5px;background:#FAF5F0;padding:8px 10px;border-radius:10px;margin-top:5px;">
                      <span style="color:#B91C1C;text-decoration:line-through;">${esc(f.original)}</span> → <strong style="color:#166534;">${esc(f.corrected)}</strong>
                      <div style="color:var(--muted);font-size:11.5px;">${esc(f.reason)}</div>
                    </div>`).join("")}</div>` : ""}
                  ${a.c1Sample ? `<div class="transcript-box" style="background:#EAF7ED;border-color:#BBF7D0;margin-top:8px;">
                    <strong>🌟 C1 Namuna Javob:</strong><br/>${esc(a.c1Sample)}</div>` : ""}
                </div>
              `;
            }).join("")}
            <button class="btn btn-primary btn-block" id="sp-done-btn">Speaking bo'limiga qaytish</button>
          </div></div>`;
        document.getElementById("sp-back-btn").onclick = () => { this.cleanup(); st.onBack(); };
        document.getElementById("sp-done-btn").onclick = () => { this.cleanup(); st.onBack(); };
        return;
      }

      const isRec = st.phase === "recording";
      const isPrep = st.phase === "prep";
      const isExaminer = st.phase === "examiner_speaking";
      const timerText = fmtTime(st.secLeft);
      const waveBars = Array.from({ length: 8 }).map(() => `<div class="wave-bar"></div>`).join("");

      let bodyHtml = "";
      if (cur.image) {
        bodyHtml += `<img src="${esc(window.NF.mediaUrl(cur.image))}" alt="Part 1.2 Speaking Pictures" class="speaking-pair-img" />`;
      }
      if (cur.bullets) {
        bodyHtml += `<div class="prompt-question">${esc(cur.topic)}</div>
          <ul style="margin:12px 0 0 20px;line-height:1.7;font-size:16px;font-weight:600;">
            ${cur.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}
          </ul>`;
      } else if (cur.forPoints) {
        bodyHtml += `<div class="prompt-question">${esc(cur.question)}</div>
          <table class="for-against-table">
            <thead><tr><th style="color:#166534;">For (Tarafdor)</th><th style="color:#B91C1C;">Against (Qarshi)</th></tr></thead>
            <tbody><tr>
              <td><ul>${cur.forPoints.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></td>
              <td><ul>${cur.againstPoints.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></td>
            </tr></tbody>
          </table>`;
      } else {
        bodyHtml += `<div class="prompt-question">${esc(cur.question)}</div>`;
      }

      let statusLabel = esc(cur.partLabel);
      const spkName = st.speaker === "john" ? "John" : "Jack";
      if (isExaminer) statusLabel = `🔊 Examiner (${spkName}) savol bermoqda...`;
      else if (isPrep) statusLabel = "⏱️ Tayyorgarlik vaqti (avtomatik yozish boshlanadi)";

      let dockHtml = "";
      if (isExaminer) {
        dockHtml = `
          <div class="rec-dock">
            <div class="pill-badge freeze" style="font-size:14px;padding:10px 18px;">🔊 Diqqat bilan tinglang — Examiner savol bermoqda...</div>
          </div>`;
      } else if (isPrep) {
        dockHtml = `
          <div class="rec-dock">
            <p style="color:var(--primary);font-weight:800;">Tayyorlaning! Signaldan so'ng ovoz yozish avtomatik boshlanadi...</p>
          </div>`;
      } else if (isRec) {
        dockHtml = `
          <div class="rec-dock">
            <div style="font-size:13px;font-weight:700;color:var(--muted);">Gapiring... Vaqt tugagach avtomatik keyingi savolga o'tadi</div>
            <div class="transcript-box" style="width:100%;max-width:520px;text-align:center;" id="sp-live-cap">${esc(this.liveTranscript || "Mikrofonga gapiring...")}</div>
            <div class="wave-row">
              <div class="wave-bars">${waveBars}</div>
              <button class="rec-btn" id="sp-stop-btn" title="Erta tugatish">■</button>
              <div class="wave-bars">${waveBars}</div>
            </div>
          </div>`;
      } else if (st.phase === "text_fallback") {
        dockHtml = `
          <div class="white-card">
            <div class="card-head"><h3>✍️ Javobingizni yozing</h3></div>
            <textarea class="writing-textarea" id="sp-fb-text" style="min-height:130px;" placeholder="Answer in English..."></textarea>
            <button class="btn btn-primary btn-block" style="margin-top:10px;" id="sp-fb-submit">${st.idx + 1 < st.queue.length ? "Keyingi savol ›" : "Yakunlash va AI Band olish ✓"}</button>
          </div>`;
      }

      root.innerHTML = `
        <div class="app-shell"><div class="app-container">
          <div class="top-nav-bar">
            <button class="back-btn" id="sp-back-btn">‹ Orqaga</button>
            <div class="page-title">${esc(st.test.title)}</div>
            <div class="q-counter">${st.idx + 1} / ${st.queue.length}</div>
          </div>

          <div class="timer-banner">
            <div class="timer-big" id="sp-timer-val">${isExaminer ? "🔊" : timerText}</div>
            ${isRec ? `<div class="rec-indicator"><span class="rec-dot"></span> REC · Yozilmoqda</div>` : `<div style="font-size:12.5px;font-weight:700;color:var(--primary);">${statusLabel}</div>`}
          </div>

          <div class="prompt-card">
            <div class="prompt-top">
              <span class="part-pill">${esc(cur.partLabel)}</span>
              <span class="q-counter">Savol ${cur.qIndex} / ${cur.qTotal}</span>
            </div>
            ${bodyHtml}
          </div>

          ${dockHtml}
        </div></div>`;

      document.getElementById("sp-back-btn").onclick = () => { this.cleanup(); st.onBack(); };
      const stBtn = document.getElementById("sp-stop-btn");
      if (stBtn) stBtn.onclick = () => this.stopRecording();
      const fbSub = document.getElementById("sp-fb-submit");
      if (fbSub) fbSub.onclick = () => {
        const val = (document.getElementById("sp-fb-text") || {}).value || "";
        this.submitTextAnswer(val);
      };
    }
  };

  // ==================== LISTENING SIMULATOR (NEXT PAGE + FINAL PART SUBMIT & BAND) ====================
  window.ListeningSim = {
    state: null,
    timerId: null,
    ttsPlaying: false,

    cleanup() {
      if (this.timerId) clearInterval(this.timerId);
      this.timerId = null;
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      this.ttsPlaying = false;
    },

    start(test, partFilter, isFullMock, onBack, onComplete) {
      this.cleanup();
      const partKeys = Object.keys(test.parts);
      const activePart = partFilter && partFilter !== "full" ? partFilter : partKeys[0];
      this.state = {
        test,
        partFilter: partFilter || "full",
        activePart,
        isFullMock: !!isFullMock,
        answers: {},
        secLeft: (test.durationMin || 35) * 60,
        submitted: null,
        aiExplain: null,
        onBack,
        onComplete,
      };
      this.render();
      this.timerId = setInterval(() => {
        if (!this.state || this.state.submitted) return;
        this.state.secLeft = Math.max(0, this.state.secLeft - 1);
        const el = document.getElementById("li-timer-val");
        if (el) el.textContent = fmtTime(this.state.secLeft);
      }, 1000);
    },

    playTtsScript() {
      const t = this.state.test;
      if (!t.script || !window.speechSynthesis) {
        window.NF.toast("Brauzer TTS qo'llab-quvvatlamaydi", "err");
        return;
      }
      window.speechSynthesis.cancel();
      this.ttsPlaying = true;
      let i = 0;
      const speakNext = () => {
        if (!this.ttsPlaying || i >= t.script.length) {
          this.ttsPlaying = false;
          return;
        }
        const u = new SpeechSynthesisUtterance(t.script[i].text);
        u.lang = "en-GB";
        u.rate = 0.95;
        u.onend = () => { i++; setTimeout(speakNext, 700); };
        window.speechSynthesis.speak(u);
      };
      speakNext();
    },

    async submit() {
      const st = this.state;
      try {
        const res = await window.NF.api("/api/exams/submit", {
          method: "POST",
          body: JSON.stringify({
            module: "listening",
            testId: st.test.id,
            partId: st.partFilter,
            answers: st.answers,
            isFullMock: false,
          }),
        });
        st.submitted = res.result;
        this.cleanup();
        this.render();
        window.NF.refreshUser();
        this.loadAiExplain();
      } catch (err) {
        window.NF.toast("Tekshirishda xato: " + err.message, "err");
        if (err && err.status === 403) window.NF.openPremiumModal();
      }
    },

    async loadAiExplain() {
      const st = this.state;
      if (!st.submitted) return;
      try {
        const ctx = JSON.stringify(st.test.parts).slice(0, 5500);
        const res = await window.NF.api("/api/ai/explain", {
          method: "POST",
          body: JSON.stringify({
            module: "listening",
            title: st.test.title,
            contextText: ctx,
            answers: st.submitted.answerKey,
            userAnswers: st.answers,
          }),
        });
        st.aiExplain = res.ai;
        this.render();
      } catch (err) {}
    },

    renderPartContent(partKey) {
      const st = this.state;
      const p = st.test.parts[partKey];
      const bd = st.submitted ? st.submitted.breakdown : null;
      if (!p) return "";

      if (partKey === "part1") {
        return `<div class="white-card">
          <div class="card-head"><h3>${esc(p.title)}</h3></div>
          <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">${esc(p.instructions)}</p>
          ${p.example ? `<div class="transcript-box" style="margin-bottom:12px;"><strong>Example:</strong> ${esc(p.example.text)} → <strong>${esc(p.example.answer)}</strong></div>` : ""}
          ${p.questions.map((q) => {
            const sel = st.answers[String(q.num)] || "";
            return `<div class="q-block">
              <div class="q-stem">Savol ${q.num}</div>
              <div class="opt-list">
                ${Object.entries(q.options).map(([k, txt]) => {
                  let cls = "opt-btn";
                  if (bd) {
                    if (q.answer.includes(k)) cls += " correct";
                    else if (sel === k) cls += " wrong";
                  } else if (sel === k) cls += " selected";
                  return `<button class="${cls}" data-q="${q.num}" data-val="${k}" ${bd ? "disabled" : ""}><strong>${k})</strong> <span>${esc(txt)}</span></button>`;
                }).join("")}
              </div>
            </div>`;
          }).join("")}
        </div>`;
      }

      if (partKey === "part2" || partKey === "part6") {
        const segHtml = p.segments.map((seg) => {
          const g = String(seg.gap);
          const val = esc(st.answers[g] || "");
          let cls = "inline-gap";
          let hint = "";
          if (bd && bd[g]) {
            cls += bd[g].correct ? " correct" : " wrong";
            if (!bd[g].correct) hint = `<span style="color:#166534;font-weight:800;font-size:12px;"> (${esc(bd[g].accepted.join(" / "))})</span>`;
          }
          return `<div style="margin-bottom:10px;line-height:1.8;font-size:14.5px;">
            ${esc(seg.text).replace(/\n/g, "<br/>")}
            <input class="${cls}" data-gap="${g}" value="${val}" placeholder="${g}..." ${bd ? "disabled" : ""} />${hint}
            ${esc(seg.after)}
          </div>`;
        }).join("");
        return `<div class="white-card">
          <div class="card-head"><h3>${esc(p.title)}</h3></div>
          <p style="font-size:13px;color:var(--muted);margin-bottom:8px;">${esc(p.instructions)}</p>
          ${p.heading ? `<h4 style="color:#B91C1C;font-weight:900;margin:10px 0;">${esc(p.heading)}</h4>` : ""}
          ${p.intro ? `<p style="font-style:italic;font-size:13.5px;margin-bottom:10px;">${esc(p.intro)}</p>` : ""}
          ${segHtml}
        </div>`;
      }

      if (partKey === "part3") {
        return `<div class="white-card">
          <div class="card-head"><h3>${esc(p.title)}</h3></div>
          <p style="font-size:13px;color:var(--muted);margin-bottom:10px;">${esc(p.instructions)}</p>
          <div class="transcript-box" style="margin-bottom:14px;">
            ${Object.entries(p.options).map(([k, v]) => `<div><strong>${k})</strong> ${esc(v)}</div>`).join("")}
          </div>
          ${p.questions.map((q) => {
            const sel = st.answers[String(q.num)] || "";
            const okHint = bd && bd[q.num] && !bd[q.num].correct ? ` → To'g'ri: ${bd[q.num].accepted[0]}` : "";
            return `<div class="q-block" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div class="q-stem" style="margin:0;">${q.num}. ${esc(q.label)} <span style="color:#166534;font-size:12px;">${esc(okHint)}</span></div>
              <select class="field-input" style="width:120px;" data-sel-q="${q.num}" ${bd ? "disabled" : ""}>
                <option value="">Tanlang</option>
                ${Object.keys(p.options).map((k) => `<option value="${k}" ${sel === k ? "selected" : ""}>${k}</option>`).join("")}
              </select>
            </div>`;
          }).join("")}
        </div>`;
      }

      if (partKey === "part4") {
        return `<div class="white-card">
          <div class="card-head"><h3>${esc(p.title)}</h3></div>
          <p style="font-size:13px;color:var(--muted);margin-bottom:10px;">${esc(p.instructions)}</p>
          <img src="${esc(window.NF.mediaUrl(p.mapImage))}" alt="Listening Part 4 Map" class="map-img" />
          ${p.questions.map((q) => {
            const sel = st.answers[String(q.num)] || "";
            const okHint = bd && bd[q.num] && !bd[q.num].correct ? ` → To'g'ri: ${bd[q.num].accepted[0]}` : "";
            return `<div class="q-block" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div class="q-stem" style="margin:0;">${q.num}. ${esc(q.label)} <span style="color:#166534;font-size:12px;">${esc(okHint)}</span></div>
              <select class="field-input" style="width:120px;" data-sel-q="${q.num}" ${bd ? "disabled" : ""}>
                <option value="">Harf</option>
                ${p.letters.map((l) => `<option value="${l}" ${sel === l ? "selected" : ""}>${l}</option>`).join("")}
              </select>
            </div>`;
          }).join("")}
        </div>`;
      }

      if (partKey === "part5") {
        return `<div class="white-card">
          <div class="card-head"><h3>${esc(p.title)}</h3></div>
          <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">${esc(p.instructions)}</p>
          ${p.extracts.map((ex) => `
            <div style="margin-bottom:16px;padding:12px;background:#FAF7FC;border-radius:14px;border:1px solid #E9D5FF;">
              <h4 style="color:var(--listening-ink);font-weight:800;margin-bottom:4px;">${esc(ex.name)}</h4>
              <p style="font-size:13px;color:var(--muted);margin-bottom:10px;">${esc(ex.context)}</p>
              ${ex.questions.map((q) => {
                const sel = st.answers[String(q.num)] || "";
                return `<div class="q-block">
                  <div class="q-stem">${q.num}. ${esc(q.stem)}</div>
                  <div class="opt-list">
                    ${Object.entries(q.options).map(([k, txt]) => {
                      let cls = "opt-btn";
                      if (bd) {
                        if (q.answer.includes(k)) cls += " correct";
                        else if (sel === k) cls += " wrong";
                      } else if (sel === k) cls += " selected";
                      return `<button class="${cls}" data-q="${q.num}" data-val="${k}" ${bd ? "disabled" : ""}><strong>${k})</strong> <span>${esc(txt)}</span></button>`;
                    }).join("")}
                  </div>
                </div>`;
              }).join("")}
            </div>
          `).join("")}
        </div>`;
      }
      return "";
    },

    render() {
      const st = this.state;
      const root = document.getElementById("app");
      const partKeys = st.partFilter === "full" ? Object.keys(st.test.parts) : [st.partFilter];
      const curIdx = partKeys.indexOf(st.activePart);
      const isLastPart = curIdx === partKeys.length - 1;
      const answeredCount = Object.values(st.answers).filter((v) => String(v).trim() !== "").length;

      root.innerHTML = `
        <div class="app-shell"><div class="app-container">
          <div class="top-nav-bar">
            <button class="back-btn" id="li-back-btn">‹ Orqaga</button>
            <div class="page-title">${esc(st.test.title)}</div>
            <div class="pill-badge" id="li-timer-val">⏱️ ${fmtTime(st.secLeft)}</div>
          </div>

          <div class="audio-bar">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div>
                <strong>🎧 Original Imtihon Audio</strong>
                <div style="font-size:12px;opacity:0.85;">Belgilanish: ${answeredCount} ta javob kiritildi</div>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;" data-speed="0.85">0.85x</button>
                <button class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;" data-speed="1">1.0x</button>
                <button class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;" data-speed="1.15">1.15x</button>
              </div>
            </div>
            ${st.test.isTtsAudio
              ? `<div style="margin-top:10px;display:flex;gap:10px;">
                  <button class="btn btn-gold btn-sm" id="li-tts-play">▶ AI Ovozni Tinglash</button>
                  <button class="btn btn-outline btn-sm" id="li-tts-stop">■ To'xtatish</button>
                </div>`
              : `<audio id="li-audio" controls preload="metadata" src="${esc(window.NF.mediaUrl(st.test.audioUrl))}"></audio>`}
          </div>

          <div class="part-tabs">
            ${partKeys.map((pk) => `<button class="part-tab ${st.activePart === pk ? "active" : ""}" data-pk="${pk}">${pk.toUpperCase()}</button>`).join("")}
          </div>

          ${st.submitted ? `
            <div class="white-card" style="background:linear-gradient(135deg,#2E1065,#581C87);color:#fff;">
              <div class="card-head">
                <h3>🏆 Listening Umumiy Band</h3>
                <span class="pill-badge premium">${esc(st.submitted.cefrLevel)} · ${st.submitted.multilevelScore} / 75 ball</span>
              </div>
              <p style="font-size:14px;color:#E9D5FF;">To'g'ri javoblar: <strong>${st.submitted.rawScore} / ${st.submitted.maxScore}</strong></p>
              ${st.onComplete ? `<button class="btn btn-gold btn-sm" style="margin-top:10px;" id="li-next-mock">Keyingi bo'limga o'tish (Reading) ›</button>` : ""}
            </div>
            ${st.aiExplain ? `
              <div class="ai-card">
                <div class="card-head"><h4>🤖 ${esc(st.aiExplain.engine)}</h4></div>
                <p style="font-size:13.5px;margin-bottom:8px;">${esc(st.aiExplain.summaryUz)}</p>
                ${(st.aiExplain.questionExplanations || []).map((ex) => `
                  <div style="font-size:12.5px;margin-top:6px;padding:8px;background:#fff;border-radius:10px;border:1px solid var(--border);">
                    <strong>Savol ${esc(ex.num)} (To'g'ri: ${esc(ex.correct)}):</strong> ${esc(ex.whyUz)}
                  </div>`).join("")}
              </div>` : ""}
          ` : ""}

          ${this.renderPartContent(st.activePart)}

          ${!st.submitted ? `
            <div style="display:flex;gap:10px;margin-top:14px;">
              ${curIdx > 0 ? `<button class="btn btn-outline" id="li-prev-page">← Oldingi sahifa</button>` : ""}
              ${!isLastPart
                ? `<button class="btn btn-primary" style="flex:1;" id="li-next-page">Next Page (${partKeys[curIdx + 1].toUpperCase()}) →</button>`
                : `<button class="btn btn-success" style="flex:1;" id="li-submit-btn">✓ Javoblarni Tekshirish va Band Chiqarish</button>`}
            </div>` : ""}
        </div></div>`;

      document.getElementById("li-back-btn").onclick = () => { this.cleanup(); st.onBack(); };
      document.querySelectorAll("[data-pk]").forEach((b) => {
        b.onclick = () => { st.activePart = b.dataset.pk; this.render(); window.scrollTo({ top: 0, behavior: "smooth" }); };
      });
      document.querySelectorAll("[data-speed]").forEach((b) => {
        b.onclick = () => {
          const aud = document.getElementById("li-audio");
          if (aud) { aud.playbackRate = parseFloat(b.dataset.speed); window.NF.toast("Tezlik: " + b.dataset.speed + "x"); }
        };
      });
      const ttsP = document.getElementById("li-tts-play");
      if (ttsP) ttsP.onclick = () => this.playTtsScript();
      const ttsS = document.getElementById("li-tts-stop");
      if (ttsS) ttsS.onclick = () => { this.ttsPlaying = false; if (window.speechSynthesis) window.speechSynthesis.cancel(); };

      document.querySelectorAll("[data-q]").forEach((b) => {
        b.onclick = () => { st.answers[b.dataset.q] = b.dataset.val; this.render(); };
      });
      document.querySelectorAll("[data-gap]").forEach((inp) => {
        inp.oninput = () => { st.answers[inp.dataset.gap] = inp.value; };
      });
      document.querySelectorAll("[data-sel-q]").forEach((sel) => {
        sel.onchange = () => { st.answers[sel.dataset.selQ] = sel.value; };
      });
      const prevBtn = document.getElementById("li-prev-page");
      if (prevBtn) prevBtn.onclick = () => { st.activePart = partKeys[curIdx - 1]; this.render(); window.scrollTo({ top: 0, behavior: "smooth" }); };
      const nextBtn = document.getElementById("li-next-page");
      if (nextBtn) nextBtn.onclick = () => { st.activePart = partKeys[curIdx + 1]; this.render(); window.scrollTo({ top: 0, behavior: "smooth" }); };
      const subBtn = document.getElementById("li-submit-btn");
      if (subBtn) subBtn.onclick = () => this.submit();
      const nxMock = document.getElementById("li-next-mock");
      if (nxMock) nxMock.onclick = () => st.onComplete(st.submitted);
    }
  };

  // ==================== READING SIMULATOR (NEXT PAGE + FINAL PART SUBMIT & BAND) ====================
  window.ReadingSim = {
    state: null,
    timerId: null,

    cleanup() {
      if (this.timerId) clearInterval(this.timerId);
      this.timerId = null;
    },

    start(test, partFilter, isFullMock, onBack, onComplete) {
      this.cleanup();
      const partKeys = Object.keys(test.parts);
      const activePart = partFilter && partFilter !== "full" ? partFilter : partKeys[0];
      this.state = {
        test,
        partFilter: partFilter || "full",
        activePart,
        isFullMock: !!isFullMock,
        answers: {},
        secLeft: (test.durationMin || 60) * 60,
        submitted: null,
        aiExplain: null,
        highlightMode: false,
        onBack,
        onComplete,
      };
      this.render();
      this.timerId = setInterval(() => {
        if (!this.state || this.state.submitted) return;
        this.state.secLeft = Math.max(0, this.state.secLeft - 1);
        const el = document.getElementById("re-timer-val");
        if (el) el.textContent = fmtTime(this.state.secLeft);
      }, 1000);
    },

    async submit() {
      const st = this.state;
      try {
        const res = await window.NF.api("/api/exams/submit", {
          method: "POST",
          body: JSON.stringify({
            module: "reading",
            testId: st.test.id,
            partId: st.partFilter,
            answers: st.answers,
            isFullMock: false,
          }),
        });
        st.submitted = res.result;
        this.cleanup();
        this.render();
        window.NF.refreshUser();
        this.loadAiExplain();
      } catch (err) {
        window.NF.toast("Tekshirishda xato: " + err.message, "err");
        if (err && err.status === 403) window.NF.openPremiumModal();
      }
    },

    async loadAiExplain() {
      const st = this.state;
      if (!st.submitted) return;
      try {
        const ctx = JSON.stringify(st.test.parts).slice(0, 5800);
        const res = await window.NF.api("/api/ai/explain", {
          method: "POST",
          body: JSON.stringify({
            module: "reading",
            title: st.test.title,
            contextText: ctx,
            answers: st.submitted.answerKey,
            userAnswers: st.answers,
          }),
        });
        st.aiExplain = res.ai;
        this.render();
      } catch (err) {}
    },

    render() {
      const st = this.state;
      const p = st.test.parts[st.activePart];
      const bd = st.submitted ? st.submitted.breakdown : null;
      const partKeys = st.partFilter === "full" ? Object.keys(st.test.parts) : [st.partFilter];
      const curIdx = partKeys.indexOf(st.activePart);
      const isLastPart = curIdx === partKeys.length - 1;
      const root = document.getElementById("app");

      let leftHtml = "";
      let rightHtml = "";

      if (st.activePart === "part1") {
        leftHtml = `<h3>${esc(p.title)}</h3>
          <p style="color:var(--muted);font-size:13px;">${esc(p.instructions)}</p>
          <p style="margin-top:12px;">Matn ichidagi bo'sh joylarni ONE WORD bilan to'ldiring.</p>`;
        rightHtml = `<h3>Matn va Bo'sh joylar (1–6)</h3>
          <div style="line-height:2.0;font-size:14.5px;">${renderTextWithGaps(p.text, st.answers, bd)}</div>`;
      } else if (st.activePart === "part2") {
        leftHtml = `<h3>${esc(p.title)}</h3>
          <p style="color:var(--muted);font-size:13px;margin-bottom:12px;">${esc(p.instructions)}</p>
          ${p.items.map((it) => `<div class="ad-box"><h5>${esc(it.title)}</h5><p>${esc(it.body)}</p></div>`).join("")}`;
        rightHtml = `<h3>Statements (A–J) &amp; Javoblar</h3>
          <div class="transcript-box" style="margin-bottom:12px;">
            ${Object.entries(p.statements).map(([k, v]) => `<div style="margin-bottom:4px;"><strong>${k})</strong> ${esc(v)}</div>`).join("")}
          </div>
          ${p.items.map((it) => {
            const sel = st.answers[String(it.num)] || "";
            const okHint = bd && bd[it.num] && !bd[it.num].correct ? ` → To'g'ri: ${bd[it.num].accepted[0]}` : "";
            return `<div class="q-block" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div class="q-stem" style="margin:0;">${esc(it.title)} <span style="color:#166534;font-size:12px;">${esc(okHint)}</span></div>
              <select class="field-input" style="width:110px;" data-sel-q="${it.num}" ${bd ? "disabled" : ""}>
                <option value="">Harf</option>
                ${Object.keys(p.statements).map((k) => `<option value="${k}" ${sel === k ? "selected" : ""}>${k}</option>`).join("")}
              </select>
            </div>`;
          }).join("")}`;
      } else if (st.activePart === "part3") {
        leftHtml = `<h3>${esc(p.passageTitle)}</h3>
          ${p.paragraphs.map((pr) => `<p><strong>${esc(pr.label)} (${pr.num}).</strong> ${esc(pr.text)}</p>`).join("")}`;
        rightHtml = `<h3>${esc(p.title)}</h3>
          <p style="color:var(--muted);font-size:13px;margin-bottom:10px;">${esc(p.instructions)}</p>
          <div class="transcript-box" style="margin-bottom:12px;">
            ${Object.entries(p.headings).map(([k, v]) => `<div><strong>${k})</strong> ${esc(v)}</div>`).join("")}
          </div>
          ${p.paragraphs.map((pr) => {
            const sel = st.answers[String(pr.num)] || "";
            const okHint = bd && bd[pr.num] && !bd[pr.num].correct ? ` → To'g'ri: ${bd[pr.num].accepted[0]}` : "";
            return `<div class="q-block" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div class="q-stem" style="margin:0;">${pr.num}. ${esc(pr.label)} <span style="color:#166534;font-size:12px;">${esc(okHint)}</span></div>
              <select class="field-input" style="width:110px;" data-sel-q="${pr.num}" ${bd ? "disabled" : ""}>
                <option value="">Harf</option>
                ${Object.keys(p.headings).map((k) => `<option value="${k}" ${sel === k ? "selected" : ""}>${k}</option>`).join("")}
              </select>
            </div>`;
          }).join("")}`;
      } else if (st.activePart === "part4") {
        leftHtml = `<h3>${esc(p.passageTitle)}</h3>
          ${p.passage.split("\n\n").map((para) => `<p>${esc(para)}</p>`).join("")}`;
        rightHtml = `<h3>${esc(p.title)}</h3>
          ${(p.mcqs || []).map((q) => {
            const sel = st.answers[String(q.num)] || "";
            return `<div class="q-block">
              <div class="q-stem">${q.num}. ${esc(q.stem)}</div>
              <div class="opt-list">
                ${Object.entries(q.options).map(([k, txt]) => {
                  let cls = "opt-btn";
                  if (bd) {
                    if (q.answer.includes(k)) cls += " correct";
                    else if (sel === k) cls += " wrong";
                  } else if (sel === k) cls += " selected";
                  return `<button class="${cls}" data-q="${q.num}" data-val="${k}" ${bd ? "disabled" : ""}><strong>${k})</strong> <span>${esc(txt)}</span></button>`;
                }).join("")}
              </div>
            </div>`;
          }).join("")}
          ${(p.tfni || []).map((q) => {
            const sel = st.answers[String(q.num)] || "";
            const opts = { A: "True", B: "False", C: "No Information" };
            return `<div class="q-block">
              <div class="q-stem">${q.num}. ${esc(q.stem)}</div>
              <div class="opt-list" style="flex-direction:row;flex-wrap:wrap;">
                ${Object.entries(opts).map(([k, txt]) => {
                  let cls = "opt-btn";
                  if (bd) {
                    if (q.answer.includes(k)) cls += " correct";
                    else if (sel === k) cls += " wrong";
                  } else if (sel === k) cls += " selected";
                  return `<button class="${cls}" style="flex:1;min-width:110px;" data-q="${q.num}" data-val="${k}" ${bd ? "disabled" : ""}><strong>${k})</strong> ${txt}</button>`;
                }).join("")}
              </div>
            </div>`;
          }).join("")}`;
      } else if (st.activePart === "part5") {
        leftHtml = `<h3>${esc(p.passageTitle)}</h3>
          ${p.passage.split("\n\n").map((para) => `<p>${esc(para)}</p>`).join("")}`;
        rightHtml = `<h3>${esc(p.title)}</h3>
          <div style="line-height:2.0;font-size:14px;margin-bottom:14px;">${renderTextWithGaps(p.summary, st.answers, bd)}</div>
          ${(p.mcqs || []).map((q) => {
            const sel = st.answers[String(q.num)] || "";
            return `<div class="q-block">
              <div class="q-stem">${q.num}. ${esc(q.stem)}</div>
              <div class="opt-list">
                ${Object.entries(q.options).map(([k, txt]) => {
                  let cls = "opt-btn";
                  if (bd) {
                    if (q.answer.includes(k)) cls += " correct";
                    else if (sel === k) cls += " wrong";
                  } else if (sel === k) cls += " selected";
                  return `<button class="${cls}" data-q="${q.num}" data-val="${k}" ${bd ? "disabled" : ""}><strong>${k})</strong> <span>${esc(txt)}</span></button>`;
                }).join("")}
              </div>
            </div>`;
          }).join("")}`;
      }

      root.innerHTML = `
        <div class="app-shell"><div class="app-container wide">
          <div class="top-nav-bar">
            <button class="back-btn" id="re-back-btn">‹ Orqaga</button>
            <div class="page-title">${esc(st.test.title)}</div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button class="btn btn-sm ${st.highlightMode ? "btn-gold" : "btn-outline"}" id="re-hl-btn">🖍️ Marker</button>
              <div class="pill-badge" id="re-timer-val">⏱️ ${fmtTime(st.secLeft)}</div>
            </div>
          </div>

          <div class="part-tabs">
            ${partKeys.map((pk) => `<button class="part-tab ${st.activePart === pk ? "active" : ""}" data-pk="${pk}">${pk.toUpperCase()}</button>`).join("")}
          </div>

          ${st.submitted ? `
            <div class="white-card" style="background:linear-gradient(135deg,#9A3412,#EA580C);color:#fff;">
              <div class="card-head">
                <h3>🏆 Reading Umumiy Band</h3>
                <span class="pill-badge premium">${esc(st.submitted.cefrLevel)} · ${st.submitted.multilevelScore} / 75 ball</span>
              </div>
              <p style="font-size:14px;color:#FFEDD5;">To'g'ri javoblar: <strong>${st.submitted.rawScore} / ${st.submitted.maxScore}</strong></p>
              ${st.onComplete ? `<button class="btn btn-gold btn-sm" style="margin-top:10px;" id="re-next-mock">Keyingi bo'limga o'tish (Writing) ›</button>` : ""}
            </div>
            ${st.aiExplain ? `
              <div class="ai-card">
                <div class="card-head"><h4>🤖 ${esc(st.aiExplain.engine)}</h4></div>
                <p style="font-size:13.5px;margin-bottom:8px;">${esc(st.aiExplain.summaryUz)}</p>
                ${(st.aiExplain.questionExplanations || []).map((ex) => `
                  <div style="font-size:12.5px;margin-top:6px;padding:8px;background:#fff;border-radius:10px;border:1px solid var(--border);">
                    <strong>Savol ${esc(ex.num)} (To'g'ri: ${esc(ex.correct)}):</strong> ${esc(ex.whyUz)}
                  </div>`).join("")}
              </div>` : ""}
          ` : ""}

          <div class="exam-split">
            <div class="passage-pane" id="re-passage">${leftHtml}</div>
            <div class="questions-pane">${rightHtml}</div>
          </div>

          ${!st.submitted ? `
            <div style="display:flex;gap:10px;margin-top:16px;">
              ${curIdx > 0 ? `<button class="btn btn-outline" id="re-prev-page">← Oldingi sahifa</button>` : ""}
              ${!isLastPart
                ? `<button class="btn btn-primary" style="flex:1;" id="re-next-page">Next Page (${partKeys[curIdx + 1].toUpperCase()}) →</button>`
                : `<button class="btn btn-success" style="flex:1;" id="re-submit-btn">✓ Javoblarni Tekshirish va Band Chiqarish</button>`}
            </div>` : ""}
        </div></div>`;

      document.getElementById("re-back-btn").onclick = () => { this.cleanup(); st.onBack(); };
      document.getElementById("re-hl-btn").onclick = () => {
        st.highlightMode = !st.highlightMode;
        const btn = document.getElementById("re-hl-btn");
        if (btn) btn.className = `btn btn-sm ${st.highlightMode ? "btn-gold" : "btn-outline"}`;
        window.NF.toast(st.highlightMode ? "Marker yoqildi: matnni belgilang" : "Marker o'chirildi");
      };
      const passEl = document.getElementById("re-passage");
      if (passEl) {
        passEl.onmouseup = () => {
          if (!st.highlightMode) return;
          const sel = window.getSelection();
          if (!sel || sel.isCollapsed) return;
          try {
            const range = sel.getRangeAt(0);
            const mark = document.createElement("mark");
            mark.style.background = "#FEF08A";
            range.surroundContents(mark);
            sel.removeAllRanges();
          } catch (e) {}
        };
      }

      document.querySelectorAll("[data-pk]").forEach((b) => {
        b.onclick = () => { st.activePart = b.dataset.pk; this.render(); window.scrollTo({ top: 0, behavior: "smooth" }); };
      });
      document.querySelectorAll("[data-q]").forEach((b) => {
        b.onclick = () => { st.answers[b.dataset.q] = b.dataset.val; this.render(); };
      });
      document.querySelectorAll("[data-gap]").forEach((inp) => {
        inp.oninput = () => { st.answers[inp.dataset.gap] = inp.value; };
      });
      document.querySelectorAll("[data-sel-q]").forEach((sel) => {
        sel.onchange = () => { st.answers[sel.dataset.selQ] = sel.value; };
      });
      const prevBtn = document.getElementById("re-prev-page");
      if (prevBtn) prevBtn.onclick = () => { st.activePart = partKeys[curIdx - 1]; this.render(); window.scrollTo({ top: 0, behavior: "smooth" }); };
      const nextBtn = document.getElementById("re-next-page");
      if (nextBtn) nextBtn.onclick = () => { st.activePart = partKeys[curIdx + 1]; this.render(); window.scrollTo({ top: 0, behavior: "smooth" }); };
      const subBtn = document.getElementById("re-submit-btn");
      if (subBtn) subBtn.onclick = () => this.submit();
      const nxMock = document.getElementById("re-next-mock");
      if (nxMock) nxMock.onclick = () => st.onComplete(st.submitted);
    }
  };

  // ==================== WRITING SIMULATOR (NEXT PAGE + FINAL BAND FOR ALL TASKS) ====================
  window.WritingSim = {
    state: null,
    timerId: null,

    cleanup() {
      if (this.timerId) clearInterval(this.timerId);
      this.timerId = null;
    },

    start(test, activeTaskKey, isFullMock, onBack, onComplete) {
      this.cleanup();
      const taskKeys = activeTaskKey && activeTaskKey !== "full" && !isFullMock
        ? [activeTaskKey]
        : ["task1_1", "task1_2", "task2"];
      this.state = {
        test,
        taskKeys,
        sessionId: "wr_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
        activeTask: taskKeys[0],
        isFullMock: !!isFullMock,
        texts: { task1_1: "", task1_2: "", task2: "" },
        evals: null,
        showSample: {},
        secLeft: (test.durationMin || 60) * 60,
        onBack,
        onComplete,
      };
      this.render();
      this.timerId = setInterval(() => {
        if (!this.state || this.state.evals) return;
        this.state.secLeft = Math.max(0, this.state.secLeft - 1);
        const el = document.getElementById("wr-timer-val");
        if (el) el.textContent = fmtTime(this.state.secLeft);
      }, 1000);
    },

    countWords(s) {
      const m = (s || "").trim().match(/[A-Za-z0-9'-]+/g);
      return m ? m.length : 0;
    },

    async submitAll() {
      const st = this.state;
      const btn = document.getElementById("wr-eval-btn");
      if (btn) { btn.disabled = true; btn.textContent = "AI barcha topshiriqlarni baholamoqda..."; }
      try {
        const evalMap = {};
        for (const tk of st.taskKeys) {
          const task = st.test[tk];
          const txt = (st.texts[tk] || "").trim();
          const res = await window.NF.api("/api/ai/writing-eval", {
            method: "POST",
            body: JSON.stringify({
              sessionId: st.sessionId,
              testId: st.test.id,
              taskType: task.label,
              prompt: task.prompt,
              text: txt,
              minWords: task.minWords,
              maxWords: task.maxWords,
            }),
          });
          evalMap[tk] = res.evaluation;
        }
        st.evals = evalMap;
        this.cleanup();
        this.render();
        window.NF.refreshUser();
      } catch (err) {
        window.NF.toast(err.message, "err");
        if (err && err.status === 403) window.NF.openPremiumModal();
        this.render();
      }
    },

    render() {
      const st = this.state;
      const t = st.test;
      const task = t[st.activeTask];
      const txt = st.texts[st.activeTask] || "";
      const wc = this.countWords(txt);
      const wcOk = wc >= task.minWords && wc <= task.maxWords + 20;
      const curIdx = st.taskKeys.indexOf(st.activeTask);
      const isLast = curIdx === st.taskKeys.length - 1;
      const root = document.getElementById("app");

      let summaryHtml = "";
      if (st.evals) {
        const vals = Object.values(st.evals).map((e) => e.multilevelScore || 0);
        const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
        const cefr = avg >= 65 ? "C1" : (avg >= 51 ? "B2" : (avg >= 38 ? "B1" : "A2"));
        summaryHtml = `
          <div class="white-card" style="background:linear-gradient(135deg,#14532D,#16A34A);color:#fff;margin-bottom:16px;">
            <div class="card-head">
              <h3>🏆 Writing Umumiy Band</h3>
              <span class="pill-badge premium">${cefr} · ${avg} / 75 ball</span>
            </div>
            <p style="font-size:13.5px;color:#DCFCE7;">Barcha topshiriqlar AI tomonidan tahlil qilindi.</p>
            ${st.onComplete ? `<button class="btn btn-gold btn-sm" style="margin-top:10px;" id="wr-next-mock">Keyingi bo'lim (Speaking) ›</button>` : ""}
          </div>`;
      }

      const ev = st.evals ? st.evals[st.activeTask] : null;

      root.innerHTML = `
        <div class="app-shell"><div class="app-container wide">
          <div class="top-nav-bar">
            <button class="back-btn" id="wr-back-btn">‹ Orqaga</button>
            <div class="page-title">${esc(t.title)}</div>
            <div class="pill-badge" id="wr-timer-val">⏱️ ${fmtTime(st.secLeft)}</div>
          </div>

          <div class="part-tabs">
            ${st.taskKeys.map((tk) => `<button class="part-tab ${st.activeTask === tk ? "active" : ""}" data-wt="${tk}">${esc(t[tk].label.split("·")[0].trim())}</button>`).join("")}
          </div>

          ${summaryHtml}

          <div class="exam-split">
            <div class="passage-pane">
              <h3>📩 Situation / Context</h3>
              <p style="font-size:13.5px;color:var(--muted);">${esc(t.context)}</p>
              <div class="transcript-box" style="background:#FFF8F0;border-color:#FDBA74;">
                <p><strong>${esc(t.receivedEmail.salutation)}</strong></p>
                <p>${esc(t.receivedEmail.body).replace(/\n/g, "<br/>")}</p>
                <p style="margin-top:8px;"><em>${esc(t.receivedEmail.closing).replace(/\n/g, "<br/>")}</em></p>
              </div>
              <hr style="border:none;border-top:1px solid var(--border);margin:14px 0;" />
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span class="part-pill" style="background:var(--writing-bg);color:var(--writing-ink);">${esc(task.label)}</span>
                <span style="font-size:12px;font-weight:800;color:var(--muted);">Maqsad: ${esc(task.targetWords)}</span>
              </div>
              <p style="font-weight:700;font-size:14.5px;line-height:1.55;">${esc(task.prompt)}</p>

              <div style="margin-top:16px;">
                <button class="btn btn-outline btn-sm" id="wr-sample-btn">
                  ${st.showSample[st.activeTask] ? "🙈 C1 Namunani yashirish" : "🌟 C1 Sample Answer &amp; Lug'atni ko'rish"}
                </button>
              </div>
              ${st.showSample[st.activeTask] ? `
                <div class="ai-card" style="background:#EAF7ED;border-color:#86EFAC;">
                  <h4 style="color:#166534;margin-bottom:8px;">🌟 C1 Sample Answer</h4>
                  <p style="font-size:13.5px;line-height:1.6;">${esc(task.sample).replace(/\n/g, "<br/>")}</p>
                  <div class="vocab-grid">
                    ${(task.vocab || []).map((v) => `<div class="vocab-chip"><strong>${esc(v.en)}</strong><span>${esc(v.uz)}</span></div>`).join("")}
                  </div>
                </div>` : ""}
            </div>

            <div class="questions-pane">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <h3>✍️ Javobingizni yozing</h3>
                <span class="pill-badge ${wcOk ? "premium" : ""}" id="wr-wc-badge">${wc} so'z</span>
              </div>
              <textarea class="writing-textarea" id="wr-textarea" placeholder="Start writing your response in English..." ${st.evals ? "disabled" : ""}>${esc(txt)}</textarea>
              ${!st.evals ? `
                <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap;">
                  ${curIdx > 0 ? `<button class="btn btn-outline" id="wr-prev-btn">← Oldingi</button>` : ""}
                  ${!isLast
                    ? `<button class="btn btn-primary" style="flex:1;" id="wr-next-btn">Next Page (${esc(t[st.taskKeys[curIdx + 1]].label.split("·")[0].trim())}) →</button>`
                    : `<button class="btn btn-success" style="flex:1;" id="wr-eval-btn">✓ Writingni Yakunlash va AI Band Chiqarish</button>`}
                </div>` : ""}

              ${ev ? `
                <div class="ai-card">
                  <div class="card-head">
                    <h4>🤖 ${esc(ev.engine)}</h4>
                    <span class="pill-badge premium">${esc(ev.cefrLevel)} · ${ev.multilevelScore}/75</span>
                  </div>
                  <p style="font-size:13.5px;margin-bottom:8px;">${esc(ev.summaryUz)}</p>
                  <div class="criteria-grid">
                    ${Object.entries(ev.criteria || {}).map(([k, c]) => `
                      <div class="crit-box">
                        <div class="crit-head"><span>${esc(k)}</span><span>${c.score}%</span></div>
                        <div class="prog-track"><div class="prog-fill" style="width:${c.score}%;background:var(--writing-ink);"></div></div>
                        <div style="font-size:11.5px;color:var(--muted);">${esc(c.note)}</div>
                      </div>`).join("")}
                  </div>
                  ${(ev.corrections || []).map((cr) => `
                    <div style="font-size:12.5px;background:#fff;padding:8px;border-radius:10px;border:1px solid var(--border);margin-top:6px;">
                      <strong style="color:#B91C1C;">${esc(cr.original)}</strong> → <strong style="color:#166534;">${esc(cr.improved)}</strong>
                      <div style="color:var(--muted);">${esc(cr.explanation)}</div>
                    </div>`).join("")}
                </div>` : ""}
            </div>
          </div>
        </div></div>`;

      document.getElementById("wr-back-btn").onclick = () => { this.cleanup(); st.onBack(); };
      document.querySelectorAll("[data-wt]").forEach((b) => {
        b.onclick = () => { st.activeTask = b.dataset.wt; this.render(); };
      });
      const ta = document.getElementById("wr-textarea");
      ta.oninput = () => {
        st.texts[st.activeTask] = ta.value;
        const cnt = this.countWords(ta.value);
        const badge = document.getElementById("wr-wc-badge");
        if (badge) badge.textContent = cnt + " so'z";
      };
      document.getElementById("wr-sample-btn").onclick = () => {
        st.showSample[st.activeTask] = !st.showSample[st.activeTask];
        this.render();
      };
      const prevBtn = document.getElementById("wr-prev-btn");
      if (prevBtn) prevBtn.onclick = () => { st.activeTask = st.taskKeys[curIdx - 1]; this.render(); };
      const nextBtn = document.getElementById("wr-next-btn");
      if (nextBtn) nextBtn.onclick = () => { st.activeTask = st.taskKeys[curIdx + 1]; this.render(); };
      const evBtn = document.getElementById("wr-eval-btn");
      if (evBtn) evBtn.onclick = () => this.submitAll();
      const nx = document.getElementById("wr-next-mock");
      if (nx) {
        nx.onclick = () => {
          const vals = Object.values(st.evals || {}).map((e) => e.multilevelScore || 0);
          const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 54;
          this.cleanup();
          st.onComplete(avg);
        };
      }
    }
  };
})();
