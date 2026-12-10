(function () {
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const NF = {
    token: localStorage.getItem("nf_token") || "",
    config: null,
    exams: null,
    user: null,
    tab: "home",
    subView: null,
    activeModule: null,
    payPollId: null,
    tgWebApp: null,

    useLocalFallback: location.protocol === "file:",

    mediaUrl(p) {
      if (!p) return "";
      if (/^(data:|blob:|https?:)/i.test(p)) return p;
      const clean = String(p).replace(/^\/+/, "");
      if (location.protocol === "file:" || location.pathname.indexOf("/public/") !== -1) {
        return "../" + clean;
      }
      return "/" + clean;
    },

    toast(msg, type = "") {
      const root = document.getElementById("toast-root");
      const el = document.createElement("div");
      el.className = "toast " + type;
      el.textContent = msg;
      root.appendChild(el);
      setTimeout(() => el.remove(), 3500);
    },

    sectionLimit() {
      return (this.config && this.config.sectionLimit) || (this.user && this.user.sectionLimit) || 2;
    },

    sectionRemaining(mod) {
      const u = this.user;
      const lim = this.sectionLimit();
      if (!u) return lim;
      if (u.isPremium) return 999999;
      if (u.sectionRemaining && typeof u.sectionRemaining[mod] === "number") return u.sectionRemaining[mod];
      return u.remainingMocks != null ? u.remainingMocks : lim;
    },

    sectionUsed(mod) {
      const u = this.user;
      const lim = this.sectionLimit();
      if (!u) return 0;
      if (u.sectionUsage && typeof u.sectionUsage[mod] === "number") return u.sectionUsage[mod];
      return Math.max(0, lim - this.sectionRemaining(mod));
    },

    _localStoreGet(k, defVal) {
      try {
        const raw = localStorage.getItem("nf_local_" + k);
        return raw ? JSON.parse(raw) : defVal;
      } catch (e) { return defVal; }
    },
    _localStoreSet(k, val) {
      try { localStorage.setItem("nf_local_" + k, JSON.stringify(val)); } catch (e) {}
    },

    _localGrade(module, testId, answers, partFilter) {
      const ex = window.NF_BUNDLE_EXAMS;
      const scoring = ex.scoring;
      const list = module === "listening" ? ex.listening : ex.reading;
      const t = list.find((x) => x.id === testId);
      if (!t) return null;
      const key = {};
      const parts = t.parts;
      if (module === "listening") {
        if ((partFilter === "full" || partFilter === "part1") && parts.part1) parts.part1.questions.forEach((q) => { key[String(q.num)] = q.answer; });
        if ((partFilter === "full" || partFilter === "part2") && parts.part2) Object.entries(parts.part2.answers).forEach(([k, v]) => { key[String(k)] = v; });
        if ((partFilter === "full" || partFilter === "part3") && parts.part3) parts.part3.questions.forEach((q) => { key[String(q.num)] = q.answer; });
        if ((partFilter === "full" || partFilter === "part4") && parts.part4) parts.part4.questions.forEach((q) => { key[String(q.num)] = q.answer; });
        if ((partFilter === "full" || partFilter === "part5") && parts.part5) parts.part5.extracts.forEach((e) => e.questions.forEach((q) => { key[String(q.num)] = q.answer; }));
        if ((partFilter === "full" || partFilter === "part6") && parts.part6) Object.entries(parts.part6.answers).forEach(([k, v]) => { key[String(k)] = v; });
      } else {
        if ((partFilter === "full" || partFilter === "part1") && parts.part1) Object.entries(parts.part1.answers).forEach(([k, v]) => { key[String(k)] = v; });
        if ((partFilter === "full" || partFilter === "part2") && parts.part2) parts.part2.items.forEach((it) => { key[String(it.num)] = it.answer; });
        if ((partFilter === "full" || partFilter === "part3") && parts.part3) parts.part3.paragraphs.forEach((p) => { key[String(p.num)] = p.answer; });
        if ((partFilter === "full" || partFilter === "part4") && parts.part4) {
          (parts.part4.mcqs || []).forEach((q) => { key[String(q.num)] = q.answer; });
          (parts.part4.tfni || []).forEach((q) => { key[String(q.num)] = q.answer; });
        }
        if ((partFilter === "full" || partFilter === "part5") && parts.part5) {
          Object.entries(parts.part5.gapAnswers || {}).forEach(([k, v]) => { key[String(k)] = v; });
          (parts.part5.mcqs || []).forEach((q) => { key[String(q.num)] = q.answer; });
        }
      }
      let okCnt = 0;
      const bd = {};
      Object.entries(key).forEach(([qnum, acc]) => {
        const u = String(answers[qnum] || "").trim().toLowerCase().replace(/\s+/g, " ");
        const accList = (Array.isArray(acc) ? acc : [acc]).map((a) => String(a).trim().toLowerCase());
        const ok = u !== "" && accList.includes(u);
        if (ok) okCnt++;
        bd[qnum] = { user: answers[qnum] || "", accepted: Array.isArray(acc) ? acc : [acc], correct: ok };
      });
      const total = Object.keys(key).length;
      const scaled = Math.round((okCnt / Math.max(1, total)) * 35);
      const tbl = module === "listening" ? scoring.listening : scoring.reading;
      const multi = total > 0 ? (tbl[String(scaled)] || 0) : 0;
      const band = scoring.cefrBands.find((b) => multi >= b.min && multi <= b.max) || { level: "A2" };
      return { title: t.title, rawScore: okCnt, maxScore: total, multilevelScore: multi, cefrLevel: band.level, breakdown: bd, answerKey: key };
    },

    _syncLocalQuota(u) {
      const lim = 2;
      const secs = ["reading", "speaking", "listening", "writing"];
      u.sectionUsage = u.sectionUsage || { reading: 0, speaking: 0, listening: 0, writing: 0 };
      u.sectionLimit = lim;
      u.basicLimit = lim;
      u.sectionRemaining = {};
      u.exhaustedSections = [];
      secs.forEach((s) => {
        const used = Number(u.sectionUsage[s] || 0);
        u.sectionUsage[s] = used;
        const rem = u.isPremium ? 999999 : Math.max(0, lim - used);
        u.sectionRemaining[s] = rem;
        if (!u.isPremium && rem <= 0) u.exhaustedSections.push(s);
      });
      u.allSectionsExhausted = !u.isPremium && u.exhaustedSections.length === secs.length;
      u.totalFreeLimit = lim * secs.length;
      u.totalFreeRemaining = u.isPremium ? 999999 : secs.reduce((acc, s) => acc + u.sectionRemaining[s], 0);
      u.remainingMocks = u.isPremium ? 999999 : Math.min(...secs.map((s) => u.sectionRemaining[s]));
      return u;
    },

    _localConsumeSection(u, mod, sessionId = "", maxCalls = 1) {
      this._syncLocalQuota(u);
      if (u.isPremium) return;
      const labels = { reading: "Reading", speaking: "Speaking", listening: "Listening", writing: "Writing" };
      if (sessionId) {
        const sess = this._localStoreGet("sessions", {});
        const cur = sess[sessionId];
        if (cur && cur.module === mod && cur.count < maxCalls) {
          cur.count += 1;
          this._localStoreSet("sessions", sess);
          return;
        }
      }
      if ((u.sectionUsage[mod] || 0) >= 2) {
        const err = new Error(`${labels[mod] || mod} bo'limi uchun bepul limit tugadi (2/2). Barcha 4 ta bo'lim uchun Premiumga o'ting — oyiga 30,000 so'm!`);
        err.status = 403;
        throw err;
      }
      u.sectionUsage[mod] = (u.sectionUsage[mod] || 0) + 1;
      if (sessionId) {
        const sess = this._localStoreGet("sessions", {});
        sess[sessionId] = { module: mod, count: 1 };
        this._localStoreSet("sessions", sess);
      }
      this._syncLocalQuota(u);
    },

    async _localApi(url, opts = {}) {
      const body = opts.body ? JSON.parse(opts.body) : {};
      const today = new Date().toISOString().slice(0, 10);
      if (url === "/api/config/public") {
        return {
          brandName: "NF CEFR",
          googleClientId: "",
          basicLimit: 2,
          sectionLimit: 2,
          sections: ["reading", "speaking", "listening", "writing"],
          premiumPriceUzs: 30000,
          premiumPeriodDays: 30,
          card: { number: "9860 1606 3961 3209", raw: "9860160639613209", holder: "Nuriddin Toshpo'latov", type: "Humo" },
          clickMerchantId: "", clickServiceId: "", paymeMerchantId: ""
        };
      }
      if (url === "/api/exams") return window.NF_BUNDLE_EXAMS;
      if (url === "/api/auth/google") {
        const email = (body.email || "").trim().toLowerCase();
        const name = (body.name || "").trim() || email.split("@")[0] || "Talaba";
        if (!email || !email.includes("@")) throw new Error("Google email manzilini kiriting");
        let u = this._localStoreGet("user", null);
        if (!u || u.email !== email) {
          u = this._syncLocalQuota({ id: "local_" + Date.now(), email, name, plan: "basic", fullMocksUsed: 0, isPremium: false, xp: 20, level: 1, streakDays: 1, todayTasks: 0, activityMap: [{ date_str: today, tasks_completed: 1 }], latestPayment: null });
        } else {
          u.name = name;
          this._syncLocalQuota(u);
        }
        this._localStoreSet("user", u);
        return { token: "local_tok_" + u.id, user: u };
      }
      let u = this._localStoreGet("user", null);
      if (!u) { const err = new Error("Unauthorized"); err.status = 401; throw err; }
      this._syncLocalQuota(u);
      if (url === "/api/auth/me") return { user: u };
      if (url === "/api/auth/logout") return { ok: true };
      if (url === "/api/attempts") return { attempts: this._localStoreGet("attempts", []) };
      if (url === "/api/recordings") {
        if ((opts.method || "GET").toUpperCase() === "GET") return { recordings: this._localStoreGet("recordings", []) };
        this._localConsumeSection(u, "speaking", body.sessionId || "", 10);
        const txt = (body.transcript || "").trim();
        const words = txt ? txt.split(/\s+/).filter(Boolean) : [];
        const dur = Math.max(1, Number(body.durationSec || 1));
        const multi = words.length ? Math.min(75, Math.max(36, 40 + Math.round(words.length * 0.4))) : 36;
        const cefr = multi >= 65 ? "C1" : (multi >= 51 ? "B2" : (multi >= 38 ? "B1" : "A2"));
        const analysis = {
          engine: "NF CEFR Smart Speech Analyzer",
          transcript: txt || "[Brauzer nutqni matnga o'gira olmadi, lekin ovozingiz saqlandi — qayta eshitishingiz mumkin!]",
          multilevelScore: multi, cefrLevel: cefr,
          summaryUz: words.length ? `${dur.toFixed(1)} soniyada ${words.length} ta so'z gapirdingiz. Taxminiy daraja: ${cefr} (${multi}/75 ball).` : "Audio yozib olindi! Pastdagi pleyer orqali qayta eshitib ko'ring.",
          criteria: {
            fluency: { score: Math.min(92, 45 + words.length), note: `${dur.toFixed(1)} sek` },
            pronunciation: { score: 68, note: "Audio saqlandi — qayta eshitib tekshiring" },
            lexical: { score: Math.min(90, 45 + new Set(words).size), note: `${new Set(words).size} xil so'z` },
            grammar: { score: 65, note: "C1 namuna bilan solishtiring" }
          },
          grammarFixes: [],
          c1Sample: "From my perspective, this is an especially relevant topic today. To begin with, it directly shapes our daily routines and long-term productivity."
        };
        const recs = this._localStoreGet("recordings", []);
        recs.unshift({ id: "rec_" + Date.now(), test_id: body.testId, part_id: body.partId, question_text: body.questionText, audioUrl: body.audioBase64, transcript: analysis.transcript, aiAnalysis: analysis, created_at: new Date().toISOString() });
        this._localStoreSet("recordings", recs.slice(0, 15));
        u.xp += 10; u.todayTasks = Math.min(3, (u.todayTasks || 0) + 1); this._localStoreSet("user", u);
        return { recordingId: recs[0].id, audioUrl: body.audioBase64, analysis, user: u };
      }
      if (url === "/api/exams/check-limit") {
        const mod = (body.module || "full_mock").toLowerCase();
        const labels = { reading: "Reading", speaking: "Speaking", listening: "Listening", writing: "Writing" };
        if (!u.isPremium) {
          if (labels[mod]) {
            if ((u.sectionRemaining[mod] || 0) <= 0) {
              const err = new Error(`${labels[mod]} bo'limi uchun bepul limit tugadi (2/2). Barcha 4 ta bo'lim uchun Premiumga o'ting — oyiga 30,000 so'm!`);
              err.status = 403; throw err;
            }
            return { remaining: u.sectionRemaining[mod], plan: u.plan, module: mod, sectionRemaining: u.sectionRemaining };
          }
          if (u.exhaustedSections.length > 0) {
            const names = u.exhaustedSections.map((s) => labels[s]).join(", ");
            const err = new Error(`${names} bo'limi uchun bepul limit tugadi (2/2). Barcha 4 ta bo'lim va Full Mock uchun Premiumga o'ting — oyiga 30,000 so'm!`);
            err.status = 403; throw err;
          }
        }
        return { remaining: u.remainingMocks, plan: u.plan, module: mod, sectionRemaining: u.sectionRemaining };
      }
      if (url === "/api/exams/submit") {
        if (body.module === "listening" || body.module === "reading") {
          this._localConsumeSection(u, body.module);
          const res = this._localGrade(body.module, body.testId, body.answers || {}, body.partId || "full");
          const atts = this._localStoreGet("attempts", []);
          atts.unshift({ id: "att_" + Date.now(), module: body.module, test_id: body.testId, part_id: body.partId || "full", raw_score: res.rawScore, max_score: res.maxScore, multilevel_score: res.multilevelScore, cefr_level: res.cefrLevel, created_at: new Date().toISOString() });
          this._localStoreSet("attempts", atts.slice(0, 40));
          u.xp += 15; this._localStoreSet("user", u);
          return { attemptId: atts[0].id, result: res, user: u };
        }
        if (body.module === "full_mock") {
          const liRes = this._localGrade("listening", body.listeningId, body.listeningAnswers || {}, "full");
          const reRes = this._localGrade("reading", body.readingId, body.readingAnswers || {}, "full");
          const scores = [liRes ? liRes.multilevelScore : 0, reRes ? reRes.multilevelScore : 0, Number(body.writingScore || 0), Number(body.speakingScore || 0)].filter((x) => x > 0);
          const overall = Math.round(scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length));
          const cefr = overall >= 65 ? "C1" : (overall >= 51 ? "B2" : (overall >= 38 ? "B1" : "A2"));
          u.fullMocksUsed = (u.fullMocksUsed || 0) + 1;
          this._syncLocalQuota(u);
          u.xp += 25; this._localStoreSet("user", u);
          return { overallScore: overall, cefrLevel: cefr, listening: liRes, reading: reRes, user: u };
        }
      }
      if (url === "/api/ai/writing-eval") {
        this._localConsumeSection(u, "writing", body.sessionId || "", 3);
        this._localStoreSet("user", u);
        const wc = (body.text || "").trim().split(/\s+/).filter(Boolean).length;
        const multi = Math.min(75, Math.max(35, Math.round(35 + Math.min(wc, 200) * 0.18)));
        const cefr = multi >= 65 ? "C1" : (multi >= 51 ? "B2" : "B1");
        return { user: u, evaluation: { engine: "NF CEFR Smart Writing Grader", wordCount: wc, multilevelScore: multi, cefrLevel: cefr, summaryUz: `Matn hajmi: ${wc} so'z. Taxminiy natija: ${cefr} (${multi}/75 ball).`, criteria: { taskAchievement: { score: 75, note: `${wc} so'z` }, coherence: { score: 72, note: "Paragraf tuzilmasi" }, lexical: { score: 70, note: "Akademik lug'at" }, grammar: { score: 72, note: "Gap tuzilishi" } }, corrections: [] } };
      }
      if (url === "/api/ai/explain") {
        const expl = [];
        Object.entries(body.answers || {}).forEach(([k, acc]) => {
          const uVal = String((body.userAnswers || {})[k] || "").trim().toLowerCase();
          const list = Array.isArray(acc) ? acc : [acc];
          if (!list.map((a) => String(a).toLowerCase()).includes(uVal)) {
            expl.push({ num: k, correct: list.join(" / "), whyUz: `Siz '${uVal || "bo‘sh"}' belgiladingiz. To'g'ri javob: ${list.join(" / ")}.` });
          }
        });
        return { ai: { engine: "NF CEFR Smart Exam Coach", summaryUz: `${Object.keys(body.answers || {}).length - expl.length} ta to'g'ri topildi.`, transcriptOrNotes: "Xato qilingan savollar bo'yicha to'g'ri javoblar ro'yxati:", questionExplanations: expl.slice(0, 15) } };
      }
      if (url === "/api/tts/speak") {
        return { fallback: "webspeech", audioUrl: "" };
      }
      if (url === "/api/payments/create") {
        const pay = { id: "PAY-" + Math.random().toString(36).slice(2, 8).toUpperCase(), amount_uzs: 30000, method: body.method || "humo_card", status: "pending", created_at: new Date().toISOString() };
        u.latestPayment = pay; this._localStoreSet("user", u);
        return { payment: pay, message: "To'lovingiz amalga oshirildi va jarayonda! To'liq Telegram Bot tasdiqlashi uchun start_nf_sever.bat orqali serverni ishga tushiring." };
      }
      if (url === "/api/payments/status") {
        return { plan: u.plan, isPremium: u.isPremium, latestPayment: u.latestPayment };
      }
      return {};
    },

    async api(url, opts = {}) {
      if (this.useLocalFallback || location.protocol === "file:") {
        this.useLocalFallback = true;
        return this._localApi(url, opts);
      }
      const method = String(opts.method || "GET").toUpperCase();
      // Render bepul tarifida server uxlab qolishi mumkin (uyg'onishi ~50 soniya):
      // GET so'rovlarni qayta urinib ko'ramiz, lokal rejimga O'TMAYMIZ.
      const maxTry = method === "GET" ? 7 : 2;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (let attempt = 1; ; attempt++) {
        const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
        if (this.token) headers["Authorization"] = "Bearer " + this.token;
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const ms = url.startsWith("/api/recordings") || url.startsWith("/api/ai/") ? 45000 : 20000;
        const tid = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
        try {
          const res = await fetch(url, Object.assign({}, opts, { headers, signal: ctrl ? ctrl.signal : undefined }));
          if (tid) clearTimeout(tid);
          const ctype = res.headers.get("content-type") || "";
          // Server uyg'onayotganda Render 502/503/504 qaytaradi -> qayta urinamiz
          if (res.status >= 502 && res.status <= 504 && attempt < maxTry) { await wait(4000); continue; }
          // Faqat statik hosting (Netlify va h.k.) /api/* uchun JSON bo'lmagan javob bersa lokal rejim
          if (url.startsWith("/api/") && res.status < 500 && !ctype.includes("application/json")) {
            this.useLocalFallback = true;
            return this._localApi(url, opts);
          }
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            const err = new Error(data.error || "So'rov xatosi");
            err.status = res.status;
            err.data = data;
            throw err;
          }
          return data;
        } catch (e) {
          if (tid) clearTimeout(tid);
          if (e && typeof e.status === "number") throw e;
          if (attempt < maxTry) { await wait(3000); continue; }
          throw e;
        }
      }
    },

    async refreshUser() {
      if (!this.token) return;
      try {
        const res = await this.api("/api/auth/me");
        this.user = res.user;
        this.managePaymentPolling();
        if (!window.SpeakingSim.state && !window.ListeningSim.state && !window.ReadingSim.state && !window.WritingSim.state) {
          this.render();
        }
      } catch (e) {
        if (e.status === 401) {
          this.token = "";
          localStorage.removeItem("nf_token");
          this.user = null;
          this.render();
        }
      }
    },

    managePaymentPolling() {
      const isPending = this.user && this.user.latestPayment && this.user.latestPayment.status === "pending" && !this.user.isPremium;
      if (isPending && !this.payPollId) {
        this.payPollId = setInterval(async () => {
          try {
            const st = await this.api("/api/payments/status");
            if (st.isPremium) {
              clearInterval(this.payPollId);
              this.payPollId = null;
              await this.refreshUser();
              this.toast("🎉 To'lov tasdiqlandi! Premium limit ochildi!", "ok");
              this.closeModal();
              this.render();
            } else if (st.latestPayment && st.latestPayment.status === "rejected") {
              clearInterval(this.payPollId);
              this.payPollId = null;
              await this.refreshUser();
              this.toast("To'lov rad etildi. Qayta urinib ko'ring.", "err");
              this.render();
            }
          } catch (e) {}
        }, 4000);
      } else if (!isPending && this.payPollId) {
        clearInterval(this.payPollId);
        this.payPollId = null;
      }
    },

    initTelegramWebApp() {
      if (window.Telegram && window.Telegram.WebApp) {
        this.tgWebApp = window.Telegram.WebApp;
        try {
          this.tgWebApp.ready();
          this.tgWebApp.expand();
        } catch (e) {}
      }
    },

    async init() {
      this.initTelegramWebApp();
      try {
        const [cfg, exams] = await Promise.all([
          this.api("/api/config/public"),
          this.api("/api/exams"),
        ]);
        this.config = cfg;
        this.exams = exams;
        if (this.token) {
          try {
            const me = await this.api("/api/auth/me");
            this.user = me.user;
            this.managePaymentPolling();
          } catch (e) {
            if (e && e.status === 401) {
              this.token = "";
              localStorage.removeItem("nf_token");
            } else {
              throw e; // tarmoq/server xatosi: akkauntdan chiqarib yubormaymiz
            }
          }
        }
        // Auto-authenticate inside Telegram Mini App if opened from Bot "Открыть"
        if (!this.user && this.tgWebApp && this.tgWebApp.initData) {
          try {
            await this.loginWithTelegramWebApp(this.tgWebApp.initData, true);
            return;
          } catch (e) {}
        }
        this.render();
      } catch (err) {
        document.getElementById("app").innerHTML = `<div class="boot-loader"><p>Server bilan ulanishda xato: ${esc(err.message)}</p></div>`;
      }
    },

    async loginWithTelegramWebApp(initData, silent = false) {
      const res = await this.api("/api/auth/telegram-webapp", {
        method: "POST",
        body: JSON.stringify({ initData }),
      });
      this.token = res.token;
      localStorage.setItem("nf_token", res.token);
      this.user = res.user;
      this.managePaymentPolling();
      if (!silent) this.toast("Xush kelibsiz, " + res.user.name + "!", "ok");
      this.render();
    },

    async loginWithGoogleAccessToken(accessToken) {
      try {
        const res = await this.api("/api/auth/google", {
          method: "POST",
          body: JSON.stringify({ accessToken }),
        });
        this.token = res.token;
        localStorage.setItem("nf_token", res.token);
        this.user = res.user;
        this.managePaymentPolling();
        this.toast("Xush kelibsiz, " + res.user.name + "!", "ok");
        this.render();
      } catch (err) {
        this.toast(err.message, "err");
      }
    },

    async loginWithGoogleCredential(credential) {
      try {
        const res = await this.api("/api/auth/google", {
          method: "POST",
          body: JSON.stringify({ credential }),
        });
        this.token = res.token;
        localStorage.setItem("nf_token", res.token);
        this.user = res.user;
        this.managePaymentPolling();
        this.toast("Xush kelibsiz, " + res.user.name + "!", "ok");
        this.render();
      } catch (err) {
        this.toast(err.message, "err");
      }
    },

    async loginWithLocalGoogle(email, name) {
      try {
        const res = await this.api("/api/auth/google", {
          method: "POST",
          body: JSON.stringify({ email, name }),
        });
        this.token = res.token;
        localStorage.setItem("nf_token", res.token);
        this.user = res.user;
        this.managePaymentPolling();
        this.toast("Xush kelibsiz, " + res.user.name + "!", "ok");
        this.render();
      } catch (err) {
        this.toast(err.message, "err");
      }
    },

    async logout() {
      try { await this.api("/api/auth/logout", { method: "POST", body: "{}" }); } catch (e) {}
      this.token = "";
      this.user = null;
      localStorage.removeItem("nf_token");
      this.render();
    },

    closeModal() {
      document.getElementById("modal-root").innerHTML = "";
    },

    // ==================== PREMIUM PAYMENT MODAL ====================
    openPremiumModal() {
      const cfg = this.config;
      const u = this.user;
      const latest = u && u.latestPayment;
      const isPending = latest && latest.status === "pending" && !u.isPremium;
      let selectedMethod = "humo_card";
      let receiptBase64 = "";

      const renderModal = () => {
        const hasClick = Boolean(cfg.clickMerchantId && cfg.clickServiceId);
        const hasPayme = Boolean(cfg.paymeMerchantId);
        const clickUrl = hasClick
          ? `https://my.click.uz/services/pay?service_id=${encodeURIComponent(cfg.clickServiceId)}&merchant_id=${encodeURIComponent(cfg.clickMerchantId)}&amount=${cfg.premiumPriceUzs}&transaction_param=${encodeURIComponent(u.id)}`
          : "";
        const paymeUrl = hasPayme
          ? `https://checkout.paycom.uz/${btoa(`m=${cfg.paymeMerchantId};ac.user_id=${u.id};a=${cfg.premiumPriceUzs * 100}`)}`
          : "";

        document.getElementById("modal-root").innerHTML = `
          <div class="modal-backdrop" id="pay-backdrop">
            <div class="modal-box">
              <button class="modal-close" id="pay-close">✕</button>
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
                <span style="font-size:26px;">💎</span>
                <div>
                  <h2 style="font-size:20px;font-weight:900;">NF CEFR Premium</h2>
                  <p style="font-size:13px;color:var(--muted);">Barcha 4 ta bo'lim (Reading, Speaking, Listening, Writing) + Full Mock cheksiz · <strong>oyiga 30,000 so'm</strong></p>
                </div>
              </div>

              ${isPending ? `
                <div class="pending-banner">
                  <div style="font-weight:900;font-size:15px;margin-bottom:4px;">⏳ To'lovingiz ko'rib chiqilmoqda</div>
                  <p style="font-size:13px;line-height:1.5;">
                    To'lov ID: <strong>${esc(latest.id)}</strong> (${latest.amount_uzs.toLocaleString()} so'm · ${esc(latest.method.toUpperCase())}).<br/>
                    Tasdiqlangach avtomatik tarzda Premium tarifga o'tasiz.
                  </p>
                </div>
              ` : ""}

              <div class="card-box">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;opacity:0.8;">
                  <span>HUMO QABUL KARTASI</span>
                  <span style="background:rgba(255,255,255,0.18);padding:3px 8px;border-radius:999px;font-weight:800;">${esc(cfg.card.type)}</span>
                </div>
                <div class="card-num-row">
                  <div class="card-num">${esc(cfg.card.number)}</div>
                  <button class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;" id="copy-card-btn">📋 Nusxa</button>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
                  <span>${esc(cfg.card.holder)}</span>
                  <span>Summa: 30,000 so'm</span>
                </div>
              </div>

              <div class="field-label">To'lov usulini tanlang:</div>
              <div class="pay-methods">
                <button class="pay-method-btn ${selectedMethod === "humo_card" ? "active" : ""}" data-pm="humo_card">💳 Humo P2P</button>
                <button class="pay-method-btn ${selectedMethod === "click" ? "active" : ""}" data-pm="click">⚡ Click</button>
                <button class="pay-method-btn ${selectedMethod === "payme" ? "active" : ""}" data-pm="payme">🟢 Payme</button>
              </div>

              ${selectedMethod === "click" ? `
                <div class="transcript-box" style="margin-bottom:10px;">
                  <strong>Click orqali to'lash:</strong><br/>
                  Click ilovasida "O'tkazmalar" bo'limidan <code>${esc(cfg.card.number)}</code> (${esc(cfg.card.holder)}) kartasiga <strong>30,000 so'm</strong> o'tkazing.
                  ${hasClick ? `<br/><a href="${esc(clickUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="margin-top:8px;">⚡ Click orqali to'lash</a>` : ""}
                </div>` : ""}
              ${selectedMethod === "payme" ? `
                <div class="transcript-box" style="margin-bottom:10px;">
                  <strong>Payme orqali to'lash:</strong><br/>
                  Payme ilovasida "Kartaga o'tkazma" bo'limidan <code>${esc(cfg.card.number)}</code> (${esc(cfg.card.holder)}) kartasiga <strong>30,000 so'm</strong> o'tkazing.
                  ${hasPayme ? `<br/><a href="${esc(paymeUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="margin-top:8px;">🟢 Payme orqali to'lash</a>` : ""}
                </div>` : ""}

              <div class="field-group">
                <label class="field-label">Sizning kartangiz oxirgi 4 raqami (ixtiyoriy):</label>
                <input class="field-input" id="pay-last4" maxlength="4" placeholder="Masalan: 1234" />
              </div>
              <div class="field-group">
                <label class="field-label">Chek / Izoh (ixtiyoriy):</label>
                <input class="field-input" id="pay-note" placeholder="To'lov vaqti yoki izoh..." />
              </div>
              <div class="field-group">
                <label class="field-label">To'lov cheki rasmi (ixtiyoriy):</label>
                <input type="file" accept="image/*" id="pay-file" class="field-input" style="padding:8px;" />
              </div>

              <button class="btn btn-gold btn-block" id="pay-submit-btn">✅ To'lov qildim</button>
            </div>
          </div>`;

        document.getElementById("pay-close").onclick = () => this.closeModal();
        document.getElementById("pay-backdrop").onclick = (e) => { if (e.target.id === "pay-backdrop") this.closeModal(); };
        document.getElementById("copy-card-btn").onclick = () => {
          navigator.clipboard && navigator.clipboard.writeText(cfg.card.raw);
          this.toast("Karta raqami nusxalandi: " + cfg.card.number, "ok");
        };
        document.querySelectorAll("[data-pm]").forEach((b) => {
          b.onclick = () => { selectedMethod = b.dataset.pm; renderModal(); };
        });
        document.getElementById("pay-file").onchange = (ev) => {
          const file = ev.target.files[0];
          if (!file) return;
          const rd = new FileReader();
          rd.onloadend = () => { receiptBase64 = rd.result; };
          rd.readAsDataURL(file);
        };
        document.getElementById("pay-submit-btn").onclick = async () => {
          const btn = document.getElementById("pay-submit-btn");
          btn.disabled = true;
          btn.textContent = "Yuborilmoqda...";
          try {
            const res = await this.api("/api/payments/create", {
              method: "POST",
              body: JSON.stringify({
                method: selectedMethod,
                senderCardLast4: document.getElementById("pay-last4").value,
                receiptNote: document.getElementById("pay-note").value,
                receiptImageBase64: receiptBase64,
              }),
            });
            await this.refreshUser();
            this.toast(res.message, "ok");
            renderModal();
          } catch (err) {
            this.toast(err.message, "err");
            btn.disabled = false;
            btn.textContent = "✅ To'lov qildim";
          }
        };
      };
      renderModal();
    },

    // ==================== FULL MULTILEVEL MOCK ORCHESTRATOR ====================
    async startFullMock(mockPkg) {
      try {
        await this.api("/api/exams/check-limit", { method: "POST", body: JSON.stringify({ module: "full_mock" }) });
      } catch (err) {
        this.toast(err.message, "err");
        this.openPremiumModal();
        return;
      }

      const liTest = this.exams.listening.find((x) => x.id === mockPkg.listeningId);
      const reTest = this.exams.reading.find((x) => x.id === mockPkg.readingId);
      const wrTest = this.exams.writing.find((x) => x.id === mockPkg.writingId);
      const spTest = this.exams.speaking.find((x) => x.id === mockPkg.speakingId);

      const session = {
        pkg: mockPkg,
        listeningRes: null,
        readingRes: null,
        writingScore: 0,
        speakingScore: 0,
      };

      const abortToHome = () => {
        this.subView = null;
        this.tab = "home";
        this.render();
      };

      window.ListeningSim.start(liTest, "full", true, abortToHome, (liRes) => {
        session.listeningRes = liRes;
        window.ReadingSim.start(reTest, "full", true, abortToHome, (reRes) => {
          session.readingRes = reRes;
          window.WritingSim.start(wrTest, "task1_1", true, abortToHome, (wrScore) => {
            session.writingScore = wrScore;
            window.SpeakingSim.start(spTest, "all", abortToHome, async (spScore) => {
              session.speakingScore = spScore;
              try {
                const fin = await this.api("/api/exams/submit", {
                  method: "POST",
                  body: JSON.stringify({
                    module: "full_mock",
                    testId: mockPkg.id,
                    isFullMock: true,
                    listeningId: mockPkg.listeningId,
                    listeningAnswers: this.extractAnswersFromBreakdown(session.listeningRes),
                    readingId: mockPkg.readingId,
                    readingAnswers: this.extractAnswersFromBreakdown(session.readingRes),
                    writingScore: session.writingScore,
                    speakingScore: session.speakingScore,
                  }),
                });
                this.user = fin.user;
                this.showFullMockResult(mockPkg, fin, session);
              } catch (err) {
                this.toast(err.message, "err");
                abortToHome();
              }
            });
          });
        });
      });
    },

    extractAnswersFromBreakdown(res) {
      const out = {};
      if (!res || !res.breakdown) return out;
      for (const [k, v] of Object.entries(res.breakdown)) out[k] = v.user || "";
      return out;
    },

    showFullMockResult(mockPkg, fin, session) {
      const liS = session.listeningRes ? session.listeningRes.multilevelScore : 0;
      const reS = session.readingRes ? session.readingRes.multilevelScore : 0;
      document.getElementById("app").innerHTML = `
        <div class="app-shell"><div class="app-container">
          <div class="white-card" style="text-align:center;background:linear-gradient(135deg,#0B1B2B,#10304F);color:#fff;">
            <div style="font-size:46px;margin-bottom:8px;">🎓</div>
            <h1 style="font-size:24px;font-weight:900;">${esc(mockPkg.title)} Yakunlandi!</h1>
            <p style="color:#CBD5E1;margin:6px 0 16px;">NF CEFR Multilevel Umumiy Sertifikat Natijasi</p>
            <div style="font-size:44px;font-weight:900;color:#FBBF24;">${fin.overallScore} / 75</div>
            <div class="pill-badge premium" style="margin-top:8px;font-size:15px;">Daraja: ${esc(fin.cefrLevel)}</div>
          </div>
          <div class="modules-grid">
            <div class="module-card listening"><div class="mod-title">Listening</div><div style="font-size:24px;font-weight:900;">${liS} / 75</div></div>
            <div class="module-card reading"><div class="mod-title">Reading</div><div style="font-size:24px;font-weight:900;">${reS} / 75</div></div>
            <div class="module-card writing"><div class="mod-title">Writing</div><div style="font-size:24px;font-weight:900;">${session.writingScore} / 75</div></div>
            <div class="module-card speaking"><div class="mod-title">Speaking</div><div style="font-size:24px;font-weight:900;">${session.speakingScore} / 75</div></div>
          </div>
          <button class="btn btn-primary btn-block" id="fm-home-btn">Bosh sahifaga qaytish</button>
        </div></div>`;
      document.getElementById("fm-home-btn").onclick = () => { this.tab = "home"; this.render(); };
    },

    // ==================== RENDER SCREENS ====================
    renderAuth() {
      const cfg = this.config;
      const hasRealGoogle = Boolean(cfg && cfg.googleClientId);
      const hasTgWebApp = Boolean(this.tgWebApp && this.tgWebApp.initData);

      document.getElementById("app").innerHTML = `
        <div class="auth-shell">
          <div class="auth-circle-tr"></div>
          <div class="auth-circle-bl"></div>

          <div class="auth-topbar">
            <div class="logo-row">
              <div class="brand-badge sm">NF</div>
              <span>NF CEFR</span>
              <span class="logo-sub">MULTILEVEL</span>
            </div>
            <span class="pill-badge basic">A2 – C1</span>
          </div>

          <div class="auth-center">
            <h1 class="auth-headline">Ingliz tilida ishonch bilan gapiring 😉</h1>
            <p class="auth-sub">NF CEFR — O'zbekiston DTM Multilevel haqiqiy imtihon simulyatori: Speaking ovoz yozish &amp; AI transkript, Listening, Reading va Writing.</p>

            <div class="auth-card">
              <div class="promo-banner">
                <h3>🎁 Basic tarif: Har bir bo'limdan 2 martadan bepul</h3>
                <p>Reading, Speaking, Listening va Writing — har biridan 2 ta bepul urinish. Oyiga 30,000 so'm Premium bilan barcha 4 ta bo'lim cheksiz!</p>
              </div>

              ${hasTgWebApp ? `
                <button class="tg-btn" id="tg-webapp-login">✈️ Telegram orqali kirish</button>
              ` : ""}

              <button class="google-btn" id="google-quick-btn">
                <svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.6 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.3 0-9.7-3.4-11.3-8.1l-6.5 5C9.6 39.6 16.3 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.2 5.7l6.2 5.2C41 35.6 44 30.3 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
                Google (Gmail) orqali kirish
              </button>
              ${hasRealGoogle ? `<div id="g-btn-slot" style="display:flex;justify-content:center;margin-top:10px;"></div>` : ""}

              <div class="auth-divider">yoki Gmail manzilingizni kiriting</div>

              <div class="field-group">
                <label class="field-label">Ismingiz</label>
                <input class="field-input" id="login-name" placeholder="Ism Familiya" />
              </div>
              <div class="field-group">
                <label class="field-label">Gmail manzilingiz (@gmail.com)</label>
                <input class="field-input" id="login-email" type="email" placeholder="ismingiz@gmail.com" />
              </div>
              <button class="btn btn-primary btn-block" id="login-submit-btn">Gmail bilan davom etish →</button>
            </div>
          </div>

          <div class="landing-preview">
            <div class="lp-stat"><strong>12 ta</strong><span>Speaking Mock</span></div>
            <div class="lp-stat"><strong>6 ta</strong><span>Listening + MP3</span></div>
            <div class="lp-stat"><strong>6 ta</strong><span>Reading Split-UI</span></div>
            <div class="lp-stat"><strong>8 ta</strong><span>Writing + C1 Namuna</span></div>
          </div>

          <div class="live-pill" style="margin-top:18px;">
            <span class="live-dot"></span>
            <span>NF CEFR · Rasmiy DTM Multilevel formati</span>
          </div>
        </div>`;

      const tgBtn = document.getElementById("tg-webapp-login");
      if (tgBtn) {
        tgBtn.onclick = () => this.loginWithTelegramWebApp(this.tgWebApp.initData, false);
      }

      const subBtn = document.getElementById("login-submit-btn");
      subBtn.onclick = () => {
        const email = document.getElementById("login-email").value.trim().toLowerCase();
        const name = document.getElementById("login-name").value.trim();
        if (!email || !email.endsWith("@gmail.com")) {
          this.toast("Iltimos haqiqiy @gmail.com manzilingizni kiriting!", "err");
          return;
        }
        this.loginWithLocalGoogle(email, name);
      };
      const qBtn = document.getElementById("google-quick-btn");
      if (qBtn) {
        qBtn.onclick = () => {
          // If real Google Client ID is configured, open real Google OAuth2 Gmail chooser popup!
          if (hasRealGoogle && window.google && window.google.accounts && window.google.accounts.oauth2) {
            const client = window.google.accounts.oauth2.initTokenClient({
              client_id: cfg.googleClientId,
              scope: "openid email profile",
              callback: (tokenResponse) => {
                if (tokenResponse && tokenResponse.access_token) {
                  this.loginWithGoogleAccessToken(tokenResponse.access_token);
                }
              },
            });
            client.requestAccessToken({ prompt: "select_account" });
            return;
          }
          const emailEl = document.getElementById("login-email");
          const nameEl = document.getElementById("login-name");
          if (emailEl.value.trim().toLowerCase().endsWith("@gmail.com")) {
            this.loginWithLocalGoogle(emailEl.value.trim().toLowerCase(), nameEl.value.trim());
            return;
          }
          // Open clean Google Account Chooser modal asking for their Google Gmail account
          let saved = [];
          try { saved = JSON.parse(localStorage.getItem("nf_saved_google_accounts") || "[]"); } catch (e) {}
          document.getElementById("modal-root").innerHTML = `
            <div class="modal-backdrop" id="g-acc-bd">
              <div class="modal-box" style="max-width:420px;">
                <button class="modal-close" id="g-acc-close">✕</button>
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
                  <svg width="26" height="26" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.6 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.3 0-9.7-3.4-11.3-8.1l-6.5 5C9.6 39.6 16.3 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.2 5.7l6.2 5.2C41 35.6 44 30.3 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
                  <div>
                    <h2 style="font-size:18px;font-weight:900;">Google (Gmail) hisobi</h2>
                    <p style="font-size:12.5px;color:var(--muted);">NF CEFR ga kirish uchun Gmail hisobingizni kiriting</p>
                  </div>
                </div>
                ${saved.length ? `
                  <div style="margin-bottom:12px;">
                    <div class="field-label">Saqlangan Gmail hisoblar:</div>
                    ${saved.map((acc, idx) => `
                      <button class="exam-list-item" style="width:100%;text-align:left;padding:10px 12px;" data-saved-g="${idx}">
                        <div style="display:flex;align-items:center;gap:10px;">
                          <div class="exam-num" style="border-radius:50%;">${esc((acc.name || "G")[0].toUpperCase())}</div>
                          <div><div style="font-weight:800;font-size:13.5px;">${esc(acc.name)}</div><div style="font-size:12px;color:var(--muted);">${esc(acc.email)}</div></div>
                        </div>
                        <span>→</span>
                      </button>`).join("")}
                  </div>` : ""}
                <div class="field-group">
                  <label class="field-label">Google Gmail manzilingiz (@gmail.com)</label>
                  <input class="field-input" id="g-modal-email" type="email" placeholder="ismingiz@gmail.com" />
                </div>
                <div class="field-group">
                  <label class="field-label">To'liq ismingiz</label>
                  <input class="field-input" id="g-modal-name" placeholder="Ism Familiya" />
                </div>
                <button class="btn btn-primary btn-block" id="g-modal-submit">Gmail bilan davom etish →</button>
              </div>
            </div>`;
          document.getElementById("g-acc-close").onclick = () => this.closeModal();
          document.getElementById("g-acc-bd").onclick = (e) => { if (e.target.id === "g-acc-bd") this.closeModal(); };
          document.querySelectorAll("[data-saved-g]").forEach((btn) => {
            btn.onclick = () => {
              const acc = saved[Number(btn.dataset.savedG)];
              if (acc) {
                this.closeModal();
                this.loginWithLocalGoogle(acc.email, acc.name);
              }
            };
          });
          document.getElementById("g-modal-submit").onclick = () => {
            const em = document.getElementById("g-modal-email").value.trim().toLowerCase();
            const nm = document.getElementById("g-modal-name").value.trim();
            if (!em || !em.endsWith("@gmail.com")) {
              this.toast("Iltimos haqiqiy @gmail.com manzilini kiriting!", "err");
              return;
            }
            if (!nm) {
              this.toast("Iltimos ismingizni kiriting!", "err");
              return;
            }
            const nextSaved = [{ email: em, name: nm }].concat(saved.filter((x) => x.email !== em)).slice(0, 4);
            try { localStorage.setItem("nf_saved_google_accounts", JSON.stringify(nextSaved)); } catch (e) {}
            this.closeModal();
            this.loginWithLocalGoogle(em, nm);
          };
          setTimeout(() => { const inp = document.getElementById("g-modal-email"); if (inp) inp.focus(); }, 50);
        };
      }
      if (hasRealGoogle && window.google && window.google.accounts) {
        window.google.accounts.id.initialize({
          client_id: cfg.googleClientId,
          callback: (resp) => this.loginWithGoogleCredential(resp.credential),
        });
        window.google.accounts.id.renderButton(document.getElementById("g-btn-slot"), {
          theme: "outline", size: "large", width: 360, shape: "pill",
        });
      }
    },

    renderBottomNav() {
      const tabs = [
        { id: "home", icon: "🏠", label: "Bosh sahifa" },
        { id: "fullmock", icon: "🎓", label: "Full Mock" },
        { id: "history", icon: "📊", label: "Natijalar" },
        { id: "profile", icon: "👤", label: "Profil" },
      ];
      return `<nav class="bottom-nav"><div class="bottom-nav-inner">
        ${tabs.map((t) => `<button class="nav-tab ${this.tab === t.id && !this.subView ? "active" : ""}" data-nav="${t.id}">
          <span class="nav-icon">${t.icon}</span><span>${t.label}</span>
        </button>`).join("")}
      </div></nav>`;
    },

    bindBottomNav() {
      document.querySelectorAll("[data-nav]").forEach((b) => {
        b.onclick = () => {
          this.subView = null;
          this.activeModule = null;
          this.tab = b.dataset.nav;
          this.render();
        };
      });
    },

    renderHome() {
      const u = this.user;
      const ex = this.exams;
      const xpInLevel = u.xp % 400;
      const pct = Math.round((xpInLevel / 400) * 100);
      const actSet = {};
      (u.activityMap || []).forEach((a) => { actSet[a.date_str] = a.tasks_completed; });

      const cols = [];
      const today = new Date();
      for (let w = 12; w >= 0; w--) {
        const cells = [];
        for (let d = 6; d >= 0; d--) {
          const dt = new Date(today);
          dt.setDate(today.getDate() - (w * 7 + d));
          const iso = dt.toISOString().slice(0, 10);
          const cnt = actSet[iso] || 0;
          const cls = cnt >= 3 ? "l3" : (cnt === 2 ? "l2" : (cnt === 1 ? "l1" : ""));
          cells.push(`<div class="heat-cell ${cls}" title="${iso}: ${cnt} ta mashq"></div>`);
        }
        cols.push(`<div class="heatmap-col">${cells.join("")}</div>`);
      }

      const pendingPay = u.latestPayment && u.latestPayment.status === "pending" && !u.isPremium;
      const lim = this.sectionLimit();
      const remR = this.sectionRemaining("reading");
      const remS = this.sectionRemaining("speaking");
      const remL = this.sectionRemaining("listening");
      const remW = this.sectionRemaining("writing");
      const totalRem = u.isPremium ? 999999 : (remR + remS + remL + remW);
      const totalLim = lim * 4;
      const anyExhausted = !u.isPremium && (remR <= 0 || remS <= 0 || remL <= 0 || remW <= 0);
      const allExhausted = !u.isPremium && (remR <= 0 && remS <= 0 && remL <= 0 && remW <= 0);
      const modFooterBadge = (rem) => u.isPremium
        ? `💎 Cheksiz`
        : (rem > 0 ? `${rem}/${lim} bepul` : `🔒 Limit tugadi`);

      document.getElementById("app").innerHTML = `
        <div class="app-shell">
          <div class="app-container">
            <div class="home-header">
              <div class="greeting">
                <h1>Salom, ${esc(u.name)} 👋</h1>
                <p>NF CEFR · Multilevel Tayyorgarlik Platformasi</p>
              </div>
              <div class="header-pills">
                <span class="pill-badge freeze">❄️ Freeze</span>
                <span class="pill-badge streak">🔥 ${u.streakDays} kun</span>
                ${u.isPremium
                  ? `<span class="pill-badge premium">💎 PREMIUM${u.premiumUntil ? " · " + new Date(u.premiumUntil).toLocaleDateString("uz-UZ") + " gacha" : ""}</span>`
                  : `<button class="pill-badge basic" id="hdr-upg-btn">${pendingPay ? "⏳ To'lov ko'rib chiqilmoqda" : (allExhausted ? "🔒 Limit tugadi · 💎 30,000/oy" : `Basic (${totalRem}/${totalLim} bepul) · 💎 30,000/oy`)}</button>`}
              </div>
            </div>

            ${pendingPay ? `
              <div class="pending-banner" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                <div>
                  <strong>⏳ To'lovingiz ko'rib chiqilmoqda</strong>
                  <div style="font-size:12.5px;">Tasdiqlangach avtomatik tarzda Premium tarifga o'tasiz (${esc(u.latestPayment.id)}).</div>
                </div>
                <button class="btn btn-outline btn-sm" id="chk-pay-btn">Holat</button>
              </div>` : ""}

            <div class="challenge-card" id="home-challenge-card">
              <div class="challenge-left">
                <div class="trophy-circle">🏆</div>
                <div>
                  <div class="challenge-title">Bugungi vazifa &amp; C1 Lug'at</div>
                  <div class="challenge-sub">${u.todayTasks}/3 bajarildi · Level ${u.level} (${u.xp} XP)</div>
                </div>
              </div>
              <div class="challenge-timer">C1 Flashcards →</div>
            </div>

            <div class="fullmock-hero">
              <div>
                <div class="limit-tag">${u.isPremium
                  ? "💎 Cheksiz Full Mock &amp; 4 ta bo'lim"
                  : (anyExhausted
                    ? "🔒 Bo'lim limiti tugadi — Barcha 4 ta bo'lim uchun Premium (oyiga 30,000 so'm)"
                    : `🎁 Har bir bo'limda 2 tadan bepul (R:${remR}/${lim} · S:${remS}/${lim} · L:${remL}/${lim} · W:${remW}/${lim})`)}</div>
                <h2>Full Multilevel Imtihon Simulyatori</h2>
                <p>Listening (35m) + Reading (60m) + Writing (60m) + Speaking (15m) — haqiqiy DTM sertifikat imtihoni formatida!</p>
              </div>
              <button class="btn btn-gold" id="home-fm-btn">🎓 Full Mock Boshlash</button>
            </div>

            <div class="modules-grid">
              <div class="module-card speaking" data-mod="speaking">
                <div>
                  <div class="mod-icon">🎙️</div>
                  <div class="mod-title">Speaking</div>
                  <div class="mod-sub">Part 1.1, 1.2, 2, 3 + AI ovoz transkript</div>
                </div>
                <div class="mod-footer"><span>${ex.speaking.length} ta to'plam · ${modFooterBadge(remS)}</span><span class="mod-arrow">→</span></div>
              </div>

              <div class="module-card writing" data-mod="writing">
                <div>
                  <div class="mod-icon">✍️</div>
                  <div class="mod-title">Writing</div>
                  <div class="mod-sub">Task 1.1, 1.2, 2 + C1 namuna javoblar</div>
                </div>
                <div class="mod-footer"><span>${ex.writing.length} ta to'plam · ${modFooterBadge(remW)}</span><span class="mod-arrow">→</span></div>
              </div>

              <div class="module-card reading" data-mod="reading">
                <div>
                  <div class="mod-icon">📖</div>
                  <div class="mod-title">Reading</div>
                  <div class="mod-sub">5 part turi + Split-screen + Marker</div>
                </div>
                <div class="mod-footer"><span>${ex.reading.length} ta to'plam · ${modFooterBadge(remR)}</span><span class="mod-arrow">→</span></div>
              </div>

              <div class="module-card listening" data-mod="listening">
                <div>
                  <div class="mod-icon">🎧</div>
                  <div class="mod-title">Listening</div>
                  <div class="mod-sub">6 part turi + Original MP3 + Xarita</div>
                </div>
                <div class="mod-footer"><span>${ex.listening.length} ta to'plam · ${modFooterBadge(remL)}</span><span class="mod-arrow">→</span></div>
              </div>
            </div>

            <div class="white-card">
              <div class="card-head">
                <h3>📈 Level ${u.level} Progressi</h3>
                <span style="font-size:13px;font-weight:800;color:var(--primary);">${400 - xpInLevel} XP keyingi levelgacha</span>
              </div>
              <div class="prog-track" style="height:10px;"><div class="prog-fill" style="width:${pct}%;background:#F59E0B;"></div></div>
              <div class="card-head" style="margin-top:16px;margin-bottom:8px;">
                <h3>🗓️ So'nggi 3 oylik faollik</h3>
                <span style="font-size:12px;color:var(--muted);">13 hafta</span>
              </div>
              <div class="heatmap-grid">${cols.join("")}</div>
            </div>
          </div>
          ${this.renderBottomNav()}
        </div>`;

      this.bindBottomNav();
      const upg = document.getElementById("hdr-upg-btn");
      if (upg) upg.onclick = () => this.openPremiumModal();
      const chk = document.getElementById("chk-pay-btn");
      if (chk) chk.onclick = () => this.openPremiumModal();
      document.getElementById("home-fm-btn").onclick = () => { this.tab = "fullmock"; this.render(); };
      document.getElementById("home-challenge-card").onclick = () => { this.subView = "vocab"; this.render(); };
      document.querySelectorAll("[data-mod]").forEach((c) => {
        c.onclick = () => {
          this.activeModule = c.dataset.mod;
          this.subView = "module-hub";
          this.render();
        };
      });
    },

    renderModuleHub() {
      const mod = this.activeModule;
      const ex = this.exams;
      const meta = {
        speaking: { title: "Speaking", color: "blue", sub: "3 qismli to'liq speaking imtihon va alohida mashqlar", dur: "15 min", list: ex.speaking },
        writing: { title: "Writing", color: "green", sub: "Task 1.1, Task 1.2 va Task 2 — C1 namunalar bilan", dur: "60 min", list: ex.writing },
        reading: { title: "Reading", color: "orange", sub: "5 xil topshiriq turi, 35 savol va matn markeri", dur: "60 min", list: ex.reading },
        listening: { title: "Listening", color: "purple", sub: "6 xil topshiriq turi, 35 savol va original MP3", dur: "35 min", list: ex.listening },
      }[mod];

      const builders = {
        speaking: [
          { part: "part1_1", title: "Part 1.1 Practice", desc: "Shaxsiy savollarga 30 soniyada javob bering.", dur: "3 min", stars: "★☆☆☆☆" },
          { part: "part1_2", title: "Part 1.2 Practice", desc: "Ikki rasmni taqqoslab tasvirlang.", dur: "3 min", stars: "★★☆☆☆" },
          { part: "part2", title: "Part 2 Practice", desc: "Cue card mavzusi bo'yicha 2 daqiqalik monolog.", dur: "4 min", stars: "★★★☆☆" },
          { part: "part3", title: "Part 3 Practice", desc: "For / Against jadvali asosida bahs.", dur: "5 min", stars: "★★★★★" },
        ],
        writing: [
          { part: "task1_1", title: "Task 1.1 · Informal Email", desc: "Do'stingizga ~50 so'zlik qisqa xat yozing.", dur: "10 min", stars: "★★☆☆☆" },
          { part: "task1_2", title: "Task 1.2 · Formal Email", desc: "Tashkilotchiga 120–150 so'zlik rasmiy xat.", dur: "20 min", stars: "★★★☆☆" },
          { part: "task2", title: "Task 2 · Blog Post / Essay", desc: "180–200 so'zlik fikr-mulohaza inshosi.", dur: "30 min", stars: "★★★★★" },
        ],
        reading: [
          { part: "part1", title: "Part 1 · Gap Fill (1–6)", desc: "Matndagi so'zlar bilan bo'sh joylarni to'ldiring.", dur: "10 min", stars: "★★☆☆☆" },
          { part: "part2", title: "Part 2 · Matching Texts (7–14)", desc: "E'lonlar va gaplarni moslashtiring.", dur: "12 min", stars: "★★★☆☆" },
          { part: "part3", title: "Part 3 · Headings (15–20)", desc: "Paragraflarga sarlavha tanlang.", dur: "12 min", stars: "★★★★☆" },
          { part: "part4", title: "Part 4 · MCQ & T/F/NI (21–29)", desc: "Akademik matn tahlili.", dur: "15 min", stars: "★★★★★" },
          { part: "part5", title: "Part 5 · Summary & MCQ (30–35)", desc: "Yakuniy xulosa va savollar.", dur: "12 min", stars: "★★★★★" },
        ],
        listening: [
          { part: "part1", title: "Part 1 · Short Replies (1–8)", desc: "Qisqa gaplarga mos javob tanlang.", dur: "6 min", stars: "★☆☆☆☆" },
          { part: "part2", title: "Part 2 · Note Gap Fill (9–14)", desc: "Monologdan 1 so'z/raqam yozib oling.", dur: "6 min", stars: "★★☆☆☆" },
          { part: "part3", title: "Part 3 · Speakers (15–18)", desc: "4 ta spikerni mos variantga ulang.", dur: "6 min", stars: "★★★☆☆" },
          { part: "part4", title: "Part 4 · Map Labelling (19–23)", desc: "Xarita bo'yicha joylarni belgilang.", dur: "6 min", stars: "★★★★☆" },
          { part: "part5", title: "Part 5 · Extracts (24–29)", desc: "3 ta dialog bo'yicha chuqur savollar.", dur: "7 min", stars: "★★★★★" },
          { part: "part6", title: "Part 6 · Lecture Notes (30–35)", desc: "Ma'ruza konspektini to'ldiring.", dur: "6 min", stars: "★★★★★" },
        ],
      }[mod];

      const u = this.user;
      const lim = this.sectionLimit();
      const rem = this.sectionRemaining(mod);
      const secLimitHit = !u.isPremium && rem <= 0;

      document.getElementById("app").innerHTML = `
        <div class="app-shell">
          <div class="app-container">
            <div class="top-nav-bar">
              <button class="back-btn" id="hub-back-btn">‹ Orqaga</button>
              <div class="page-title">${meta.title}</div>
              <span class="pill-badge ${u.isPremium ? "premium" : "basic"}">${u.isPremium ? "💎 Cheksiz" : (secLimitHit ? "🔒 0/" + lim + " qoldi" : `${rem}/${lim} bepul`)}</span>
            </div>

            ${secLimitHit ? `
              <div class="white-card" style="background:linear-gradient(135deg,#FEF3C7,#FFFBEB);border-color:#F59E0B;">
                <h3 style="color:#92400E;margin-bottom:6px;">🔒 ${meta.title} bo'limi uchun bepul limit tugadi (${lim} / ${lim} ishlatildi)</h3>
                <p style="font-size:13.5px;color:#78350F;margin-bottom:12px;">
                  Barcha 4 ta bo'lim (Reading, Speaking, Listening, Writing) va Full Mockni cheksiz ochish uchun Premiumga o'ting — oyiga 30,000 so'm!
                </p>
                <button class="btn btn-gold" id="hub-upg-btn">💎 Premiumga o'tish (oyiga 30,000 so'm)</button>
              </div>` : ""}

            <div class="hub-card ${meta.color}" id="hub-quick-full">
              <div>
                <h3 style="font-size:18px;font-weight:900;">Full ${meta.title} Mock</h3>
                <p style="font-size:13px;color:var(--muted);margin:3px 0 8px;">${meta.sub}</p>
                <div style="display:flex;gap:12px;font-size:12px;font-weight:700;color:var(--muted);">
                  <span>⏱️ ${meta.dur}</span>
                  <span class="stars">★★★★★</span>
                </div>
              </div>
              <div class="play-circle">▶</div>
            </div>

            <div class="section-label">
              <span>Skill Builders (Bo'limlar bo'yicha mashqlar)</span>
              <span style="color:var(--primary);font-size:13px;">${builders.length} ta bo'lim</span>
            </div>
            <div class="builders-grid">
              ${builders.map((b) => `
                <div class="builder-card ${meta.color}" data-bpart="${b.part}">
                  <div>
                    <h4>${esc(b.title)}</h4>
                    <p>${esc(b.desc)}</p>
                  </div>
                  <div class="builder-meta">
                    <span>⏱️ ${b.dur}</span>
                    <span class="stars">${b.stars}</span>
                  </div>
                </div>`).join("")}
            </div>

            <div class="section-label">
              <span>Past / Real Exams (${meta.list.length} ta variant)</span>
              <span style="color:var(--muted);font-size:12.5px;">Tanlang va boshlang</span>
            </div>
            <div>
              ${meta.list.map((item) => `
                <div class="exam-list-item" data-tid="${esc(item.id)}">
                  <div style="display:flex;align-items:center;gap:12px;">
                    <div class="exam-num">#${item.number}</div>
                    <div>
                      <div style="font-weight:800;font-size:14.5px;">${esc(item.title)}</div>
                      <div style="font-size:12px;color:var(--muted);">${esc(item.source)} · ⏱️ ${item.durationMin} min</div>
                    </div>
                  </div>
                  <button class="btn btn-secondary btn-sm">Boshlash ▶</button>
                </div>`).join("")}
            </div>
          </div>
          ${this.renderBottomNav()}
        </div>`;

      this.bindBottomNav();
      const backToHub = () => { this.subView = "module-hub"; this.render(); };
      document.getElementById("hub-back-btn").onclick = () => { this.subView = null; this.render(); };
      const hubUpg = document.getElementById("hub-upg-btn");
      if (hubUpg) hubUpg.onclick = () => this.openPremiumModal();

      const launchTest = async (testObj, partKey) => {
        try {
          await this.api("/api/exams/check-limit", {
            method: "POST",
            body: JSON.stringify({ module: mod }),
          });
        } catch (err) {
          this.toast(err.message, "err");
          this.openPremiumModal();
          return;
        }
        if (mod === "speaking") window.SpeakingSim.start(testObj, partKey === "full" ? "all" : partKey, backToHub, null);
        else if (mod === "listening") window.ListeningSim.start(testObj, partKey, false, backToHub, null);
        else if (mod === "reading") window.ReadingSim.start(testObj, partKey, false, backToHub, null);
        else if (mod === "writing") window.WritingSim.start(testObj, partKey, false, backToHub, null);
      };

      document.getElementById("hub-quick-full").onclick = () => launchTest(meta.list[0], "full");
      document.querySelectorAll("[data-bpart]").forEach((el) => {
        el.onclick = () => launchTest(meta.list[0], el.dataset.bpart);
      });
      document.querySelectorAll("[data-tid]").forEach((el) => {
        el.onclick = () => {
          const found = meta.list.find((x) => x.id === el.dataset.tid);
          if (found) launchTest(found, "full");
        };
      });
    },

    renderFullMocksTab() {
      const u = this.user;
      const mocks = this.exams.fullMocks;
      const lim = this.sectionLimit();
      const remR = this.sectionRemaining("reading");
      const remS = this.sectionRemaining("speaking");
      const remL = this.sectionRemaining("listening");
      const remW = this.sectionRemaining("writing");
      const limitHit = !u.isPremium && (remR <= 0 || remS <= 0 || remL <= 0 || remW <= 0);

      document.getElementById("app").innerHTML = `
        <div class="app-shell">
          <div class="app-container">
            <div class="home-header">
              <div class="greeting">
                <h1>🎓 Full Multilevel Mock Exams</h1>
                <p>Listening + Reading + Writing + Speaking — 100% original imtihon tartibida</p>
              </div>
              ${u.isPremium
                ? `<span class="pill-badge premium">💎 Cheksiz ruxsat</span>`
                : `<span class="pill-badge basic">R:${remR}/${lim} · S:${remS}/${lim} · L:${remL}/${lim} · W:${remW}/${lim}</span>`}
            </div>

            ${limitHit ? `
              <div class="white-card" style="background:linear-gradient(135deg,#FEF3C7,#FFFBEB);border-color:#F59E0B;">
                <h3 style="color:#92400E;margin-bottom:6px;">🔒 Basic tarifi limiti tugadi</h3>
                <p style="font-size:13.5px;color:#78350F;margin-bottom:12px;">
                  Har bir bo'lim (Reading, Speaking, Listening, Writing) uchun 2 martalik bepul urinish limiti tugadi. Barcha 4 ta bo'lim va Full Mockni ochish uchun Premiumga o'ting (oyiga 30,000 so'm).
                </p>
                <button class="btn btn-gold" id="fm-upg-btn">💎 Premiumga o'tish (oyiga 30,000 so'm)</button>
              </div>` : ""}

            ${mocks.map((m) => `
              <div class="exam-list-item" data-fmid="${esc(m.id)}">
                <div style="display:flex;align-items:center;gap:14px;">
                  <div class="exam-num" style="width:44px;height:44px;font-size:16px;">${m.number}</div>
                  <div>
                    <div style="font-weight:900;font-size:16px;">${esc(m.title)}</div>
                    <div style="font-size:12.5px;color:var(--muted);margin-top:2px;">${esc(m.subtitle)}</div>
                    <div style="font-size:12px;color:var(--primary);font-weight:700;margin-top:3px;">⏱️ ~${m.durationMin} daqiqa · DTM 0–75 ball tizimi</div>
                  </div>
                </div>
                <button class="btn ${limitHit ? "btn-gold" : "btn-primary"} btn-sm">${limitHit ? "🔒 Ochish" : "Boshlash ▶"}</button>
              </div>`).join("")}
          </div>
          ${this.renderBottomNav()}
        </div>`;

      this.bindBottomNav();
      const ub = document.getElementById("fm-upg-btn");
      if (ub) ub.onclick = () => this.openPremiumModal();
      document.querySelectorAll("[data-fmid]").forEach((el) => {
        el.onclick = () => {
          const pkg = mocks.find((x) => x.id === el.dataset.fmid);
          if (pkg) this.startFullMock(pkg);
        };
      });
    },

    async renderHistoryTab() {
      document.getElementById("app").innerHTML = `
        <div class="app-shell"><div class="app-container">
          <div class="home-header"><div class="greeting"><h1>📊 Natijalar va Ovoz Yozuvlari</h1><p>Yuklanmoqda...</p></div></div>
        </div>${this.renderBottomNav()}</div>`;
      this.bindBottomNav();

      let attData, recData;
      try {
        [attData, recData] = await Promise.all([
          this.api("/api/attempts"),
          this.api("/api/recordings"),
        ]);
      } catch (err) {
        document.getElementById("app").innerHTML = `
          <div class="app-shell"><div class="app-container">
            <div class="white-card"><p>Ma'lumotlarni yuklashda xatolik: ${esc(err.message)}</p></div>
          </div>${this.renderBottomNav()}</div>`;
        this.bindBottomNav();
        return;
      }
      const attempts = attData.attempts || [];
      const recs = recData.recordings || [];

      document.getElementById("app").innerHTML = `
        <div class="app-shell">
          <div class="app-container">
            <div class="home-header">
              <div class="greeting">
                <h1>📊 Natijalar va Audio Tarixi</h1>
                <p>Barcha topshirgan testlaringiz va qayta eshitish uchun Speaking ovozlaringiz</p>
              </div>
            </div>

            <div class="section-label"><span>🎙️ Speaking Ovoz Yozuvlaringiz (${recs.length})</span></div>
            ${recs.length === 0 ? `<div class="white-card"><p style="color:var(--muted);font-size:14px;">Hali Speaking ovoz yozilmagan. Speaking bo'limidan boshlang!</p></div>` : recs.map((r) => {
              const a = r.aiAnalysis || {};
              return `<div class="white-card">
                <div class="card-head">
                  <div>
                    <strong>${esc(r.test_id.toUpperCase())} · ${esc(r.part_id)}</strong>
                    <div style="font-size:12px;color:var(--muted);">${new Date(r.created_at).toLocaleString()}</div>
                  </div>
                  <span class="pill-badge premium">${esc(a.cefrLevel || "B1")} · ${a.multilevelScore || 0}/75</span>
                </div>
                <p style="font-size:13.5px;font-weight:700;margin-bottom:8px;">${esc(r.question_text)}</p>
                ${r.audioUrl ? `<audio controls src="${esc(this.mediaUrl(r.audioUrl))}" style="width:100%;margin-bottom:8px;"></audio>` : ""}
                <div class="transcript-box"><strong>AI Transkript:</strong> ${esc(r.transcript || a.transcript || "")}</div>
              </div>`;
            }).join("")}

            <div class="section-label"><span>📝 Imtihon Natijalari (${attempts.length})</span></div>
            ${attempts.length === 0 ? `<div class="white-card"><p style="color:var(--muted);font-size:14px;">Hali test topshirilmagan.</p></div>` : attempts.map((at) => `
              <div class="exam-list-item">
                <div>
                  <div style="font-weight:800;font-size:14.5px;">${esc(at.module.toUpperCase())} · ${esc(at.test_id)} (${esc(at.part_id)})</div>
                  <div style="font-size:12px;color:var(--muted);">${new Date(at.created_at).toLocaleString()} · To'g'ri: ${at.raw_score}/${at.max_score}</div>
                </div>
                <span class="pill-badge premium">${esc(at.cefr_level || "B1")} · ${at.multilevel_score}/75</span>
              </div>`).join("")}
          </div>
          ${this.renderBottomNav()}
        </div>`;
      this.bindBottomNav();
    },

    renderProfileTab() {
      const u = this.user;
      const tbl = this.exams.scoring;
      document.getElementById("app").innerHTML = `
        <div class="app-shell">
          <div class="app-container">
            <div class="white-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;">
              <div style="display:flex;align-items:center;gap:14px;">
                <div class="brand-badge">${esc((u.name || "U")[0].toUpperCase())}</div>
                <div>
                  <h2 style="font-size:20px;font-weight:900;">${esc(u.name)}</h2>
                  <p style="font-size:13px;color:var(--muted);">${esc(u.email)}</p>
                  <div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap;">
                    <span class="pill-badge ${u.isPremium ? "premium" : "basic"}">${u.isPremium
                      ? "💎 PREMIUM (Barcha 4 bo'lim cheksiz)"
                      : `Basic · R:${this.sectionRemaining("reading")}/${this.sectionLimit()} S:${this.sectionRemaining("speaking")}/${this.sectionLimit()} L:${this.sectionRemaining("listening")}/${this.sectionLimit()} W:${this.sectionRemaining("writing")}/${this.sectionLimit()}`}</span>
                    <span class="pill-badge streak">🔥 ${u.streakDays} kun · ${u.xp} XP</span>
                  </div>
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${!u.isPremium ? `<button class="btn btn-gold btn-sm" id="prof-upg-btn">💎 Premium (oyiga 30,000 so'm)</button>` : ""}
                <button class="btn btn-danger btn-sm" id="prof-out-btn">Chiqish</button>
              </div>
            </div>

            <div class="white-card">
              <div class="card-head"><h3>📋 Rasmiy Multilevel Ball Jadvali (1–35 → 20–75)</h3></div>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6px;font-size:12.5px;">
                ${Array.from({ length: 35 }).map((_, i) => {
                  const n = i + 1;
                  return `<div style="background:#FAF5F0;padding:6px 8px;border-radius:8px;display:flex;justify-content:space-between;">
                    <strong>${n}:</strong>
                    <span>L:${tbl.listening[String(n)]} · R:${tbl.reading[String(n)]}</span>
                  </div>`;
                }).join("")}
              </div>
            </div>
          </div>
          ${this.renderBottomNav()}
        </div>`;

      this.bindBottomNav();
      const up = document.getElementById("prof-upg-btn");
      if (up) up.onclick = () => this.openPremiumModal();
      document.getElementById("prof-out-btn").onclick = () => this.logout();
    },

    renderVocabView() {
      const cards = this.exams.vocabCards || [];
      document.getElementById("app").innerHTML = `
        <div class="app-shell">
          <div class="app-container">
            <div class="top-nav-bar">
              <button class="back-btn" id="voc-back">‹ Orqaga</button>
              <div class="page-title">C1 Akademik Lug'at (Bugungi mashq)</div>
              <div></div>
            </div>
            ${cards.map((c) => `
              <div class="white-card">
                <div class="card-head">
                  <h3 style="color:var(--primary);font-size:18px;">${esc(c.word)}</h3>
                  <span class="pill-badge premium">${esc(c.level)}</span>
                </div>
                <p style="font-weight:700;margin-bottom:6px;">🇺🇿 ${esc(c.uz)}</p>
                <p style="font-size:13.5px;color:var(--muted);font-style:italic;">"${esc(c.example)}"</p>
              </div>`).join("")}
          </div>
          ${this.renderBottomNav()}
        </div>`;
      this.bindBottomNav();
      document.getElementById("voc-back").onclick = () => { this.subView = null; this.render(); };
    },

    render() {
      if (!this.user) {
        this.renderAuth();
        return;
      }
      if (this.subView === "module-hub" && this.activeModule) {
        this.renderModuleHub();
        return;
      }
      if (this.subView === "vocab") {
        this.renderVocabView();
        return;
      }
      if (this.tab === "fullmock") {
        this.renderFullMocksTab();
      } else if (this.tab === "history") {
        this.renderHistoryTab();
      } else if (this.tab === "profile") {
        this.renderProfileTab();
      } else {
        this.renderHome();
      }
    }
  };

  window.NF = NF;
  NF.init();
})();
