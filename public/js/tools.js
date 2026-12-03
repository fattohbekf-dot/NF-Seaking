(function () {
  const VOCAB_DECK = [
    { word: 'Ubiquitous', ipa: '/juːˈbɪk.wɪ.təs/', level: 'C1/C2', uz: 'Hamma joyda mavjud, keng tarqalgan', ex: 'Smartphones have become ubiquitous in modern classrooms.' },
    { word: 'Mitigate', ipa: '/ˈmɪt.ɪ.ɡeɪt/', level: 'C1', uz: 'Yumshatmoq, zararini kamaytirmoq', ex: 'Green roofs help mitigate the urban heat island effect.' },
    { word: 'Unprecedented', ipa: '/ʌnˈpres.ɪ.den.tɪd/', level: 'C1', uz: 'Misli ko\'rilmagan, ilgari bo\'lmagan', ex: 'AI tools offer unprecedented speed in essay diagnostics.' },
    { word: 'Paramount', ipa: '/ˈpær.ə.maʊnt/', level: 'C2', uz: 'Eng muhim, ustuvor ahamiyatga ega', ex: 'Academic honesty is of paramount importance.' },
    { word: 'Exacerbate', ipa: '/ɪɡˈzæs.ə.beɪt/', level: 'C2', uz: 'Yanada og\'irlashtirmoq, keskinlashtirmoq', ex: 'Heavy traffic exacerbates urban air pollution.' },
    { word: 'Catalyst', ipa: '/ˈkæt.əl.ɪst/', level: 'C1', uz: 'Tezlashtiruvchi omil, turtki', ex: 'Regular mock testing acted as a catalyst for my Band 8 score.' },
    { word: 'Resilience', ipa: '/rɪˈzɪl.i.əns/', level: 'C1', uz: 'Bardoshlilik, tez tiklanish qobiliyati', ex: 'Ecological resilience depends on biodiversity.' },
    { word: 'Substantially', ipa: '/səbˈstæn.ʃəl.i/', level: 'B2/C1', uz: 'Sezilarli darajada, anchagina', ex: 'Solar electricity output rose substantially after 2020.' }
  ];

  // Interactive Web Speech API Audio Player for Listening & Speaking Examiner
  const AudioController = {
    isPlaying: false,
    lines: [],
    currentIndex: 0,
    rate: 1.0,
    onProgress: null,
    onEnd: null,

    stop() {
      this.isPlaying = false;
      this.currentIndex = 0;
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (this.onProgress) this.onProgress(-1, false);
    },

    playLines(lines, rate = 1.0, onProgress, onEnd) {
      if (!('speechSynthesis' in window)) {
        alert("Brauzeringiz Web Speech Audio ni qo'llab-quvvatlamaydi. Transkript orqali o'qishingiz mumkin.");
        return;
      }
      this.stop();
      this.lines = lines;
      this.rate = rate;
      this.onProgress = onProgress;
      this.onEnd = onEnd;
      this.isPlaying = true;
      this._speakNext();
    },

    _speakNext() {
      if (!this.isPlaying || this.currentIndex >= this.lines.length) {
        this.isPlaying = false;
        if (this.onProgress) this.onProgress(-1, false);
        if (this.onEnd) this.onEnd();
        return;
      }
      const line = this.lines[this.currentIndex];
      if (this.onProgress) this.onProgress(this.currentIndex, true);

      const utter = new SpeechSynthesisUtterance(line.text);
      utter.lang = 'en-GB';
      utter.rate = this.rate;
      utter.pitch = line.voicePitch || 1.0;

      const voices = window.speechSynthesis.getVoices();
      const enVoices = voices.filter((v) => v.lang && v.lang.startsWith('en'));
      if (enVoices.length) {
        utter.voice = enVoices[this.currentIndex % enVoices.length];
      }

      utter.onend = () => {
        if (!this.isPlaying) return;
        this.currentIndex += 1;
        this._speakNext();
      };
      utter.onerror = () => {
        this.isPlaying = false;
        if (this.onProgress) this.onProgress(-1, false);
      };
      window.speechSynthesis.speak(utter);
    },

    speakSingle(text, rate = 1.0) {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-GB';
      utter.rate = rate;
      window.speechSynthesis.speak(utter);
    }
  };

  function exportWeeklyReport(state) {
    const overall = window.NFAIEngine.computeOverallBand([
      state.latestBands.listening,
      state.latestBands.reading,
      state.latestBands.writing,
      state.latestBands.speaking
    ]);
    const html = `<!DOCTYPE html><html lang="uz"><head><meta charset="UTF-8"><title>NF IELTS Haftalik Hisobot</title>
      <style>body{font-family:Segoe UI,Arial,sans-serif;padding:36px;color:#0f172a;max-width:800px;margin:auto}
      h1{color:#4f46e5}table{width:100%;border-collapse:collapse;margin-top:16px}
      th,td{border:1px solid #cbd5e1;padding:10px;text-align:left}th{background:#f1f5f9}</style></head>
      <body><h1>NF IELTS — Haftalik Natijalar Hisoboti</h1>
      <p><strong>O'quvchi:</strong> ${state.userName} | <strong>Tarif:</strong> ${state.plan.toUpperCase()} | <strong>Sana:</strong> ${new Date().toLocaleDateString('uz-UZ')}</p>
      <p><strong>Taxminiy Overall Band:</strong> ${overall || 'Baholanmagan'} | <strong>Haftalik mashg'ulotlar:</strong> ${state.weeklyDays.reduce((a,b)=>a+b,0)} ta | <strong>Vaqt:</strong> ${state.weeklyMinutes} daqiqa</p>
      <h2>Ko'nikmalar bo'yicha Bandlar</h2>
      <ul><li>Listening: ${state.latestBands.listening || '-'}</li><li>Reading: ${state.latestBands.reading || '-'}</li><li>Writing: ${state.latestBands.writing || '-'}</li><li>Speaking: ${state.latestBands.speaking || '-'}</li></ul>
      <h2>So'nggi faoliyat tarixi</h2>
      <table><tr><th>Sana</th><th>Manba</th><th>Bo'lim</th><th>Qism</th><th>Band</th></tr>
      ${state.historyLog.map((h) => `<tr><td>${h.date}</td><td>${h.source}</td><td>${h.skill}</td><td>${h.partLabel}</td><td>${h.band || '-'}</td></tr>`).join('')}
      </table></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NF-IELTS-Hisobot-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  window.NFTools = {
    VOCAB_DECK,
    AudioController,
    exportWeeklyReport
  };
})();
