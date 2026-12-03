(function () {
  const ACADEMIC_WORDS = [
    'however', 'moreover', 'furthermore', 'nevertheless', 'consequently', 'therefore',
    'whereas', 'although', 'subsequently', 'significantly', 'substantially', 'dramatically',
    'predominantly', 'inevitably', 'imperative', 'paramount', 'mitigate', 'exacerbate',
    'catalyst', 'paradigm', 'infrastructure', 'sustainability', 'cognitive', 'empirical',
    'unprecedented', 'ubiquitous', 'complement', 'phenomenon', 'disparity', 'viable',
    'resilience', 'fluctuate', 'plateau', 'surpass', 'conversely', 'demonstrate', 'illustrate'
  ];

  const LINKERS = [
    'firstly', 'secondly', 'finally', 'in conclusion', 'to summarize', 'on the other hand',
    'in contrast', 'for instance', 'for example', 'as a result', 'in addition', 'overall',
    'specifically', 'meanwhile', 'despite', 'while'
  ];

  function roundToHalf(score) {
    const clamped = Math.max(0, Math.min(9, score));
    return Math.round(clamped * 2) / 2;
  }

  function computeOverallBand(scores) {
    const valid = scores.filter((s) => typeof s === 'number' && s > 0);
    if (!valid.length) return 0;
    const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
    return roundToHalf(avg);
  }

  function scaleObjectiveToBand(correct, total) {
    if (!total) return 0;
    const ratio = correct / total;
    if (ratio >= 0.95) return 9.0;
    if (ratio >= 0.88) return 8.5;
    if (ratio >= 0.80) return 8.0;
    if (ratio >= 0.72) return 7.5;
    if (ratio >= 0.62) return 7.0;
    if (ratio >= 0.52) return 6.5;
    if (ratio >= 0.42) return 6.0;
    if (ratio >= 0.32) return 5.5;
    if (ratio >= 0.22) return 5.0;
    return 4.5;
  }

  function tokenizeWords(text) {
    return (text || '')
      .toLowerCase()
      .replace(/[^a-z'\s-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
  }

  function evaluateWritingLocal(text, taskType = 'part2', minWords = 250) {
    const words = tokenizeWords(text);
    const wordCount = words.length;
    const uniqueWords = new Set(words);
    const ttr = wordCount ? uniqueWords.size / wordCount : 0;
    const sentences = (text || '').split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.length > 3);
    const paragraphs = (text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

    const lowerText = (text || '').toLowerCase();
    const academicHits = ACADEMIC_WORDS.filter((w) => lowerText.includes(w));
    const linkerHits = LINKERS.filter((l) => lowerText.includes(l));

    // Task Achievement / Response
    let ta = 5.0;
    if (wordCount >= minWords) ta += 1.5;
    else if (wordCount >= minWords * 0.75) ta += 0.8;
    else ta -= 1.0;
    if (paragraphs.length >= (taskType === 'part1' ? 3 : 4)) ta += 0.7;
    if (taskType === 'part1' && /\b(overall|summary|in summary)\b/i.test(text)) ta += 0.8;
    if (taskType === 'part2' && /\b(opinion|believe|agree|disagree|conclude|conclusion)\b/i.test(text)) ta += 0.8;

    // Coherence & Cohesion
    let cc = 5.0 + Math.min(2.0, linkerHits.length * 0.4) + (paragraphs.length >= 3 ? 0.8 : 0);

    // Lexical Resource
    let lr = 5.0 + Math.min(1.8, academicHits.length * 0.35) + (ttr > 0.52 ? 0.9 : ttr > 0.42 ? 0.4 : 0);

    // Grammatical Range & Accuracy
    const avgSentLen = sentences.length ? wordCount / sentences.length : 0;
    const complexMarkers = (lowerText.match(/\b(which|that|although|whereas|because|if|since|while)\b/g) || []).length;
    let gra = 5.0 + Math.min(1.6, complexMarkers * 0.28);
    if (avgSentLen >= 14 && avgSentLen <= 26) gra += 0.9;

    const scores = {
      ta: roundToHalf(ta),
      cc: roundToHalf(cc),
      lr: roundToHalf(lr),
      gra: roundToHalf(gra)
    };
    const overall = roundToHalf((scores.ta + scores.cc + scores.lr + scores.gra) / 4);

    const strengths = [];
    const improvements = [];
    if (wordCount >= minWords) strengths.push(`So'zlar soni yetarli (${wordCount} ta so'z).`);
    else improvements.push(`Kamida ${minWords} ta so'z yozing (hozir ${wordCount} ta) — aks holda Task Response balli pasayadi.`);

    if (academicHits.length >= 4) strengths.push(`Akademik leksika yaxshi qo'llanilgan (${academicHits.slice(0, 5).join(', ')}).`);
    else improvements.push(`C1/C2 darajadagi akademik so'zlarni ko'paytiring (masalan: moreover, mitigate, unprecedented, substantially).`);

    if (paragraphs.length >= 4) strengths.push(`Paragraf tuzilishi aniq va mantiqiy (${paragraphs.length} ta paragraf).`);
    else improvements.push(`Matnni aniq 4 paragrafga (Intro, Body 1, Body 2, Conclusion) bo'ling.`);

    if (complexMarkers >= 3) strengths.push(`Murakkab qo'shma gaplar (complex sentences) ishlatilgan.`);
    else improvements.push(`"Although", "whereas", "which" kabi bog'lovchilar bilan murakkab gaplarni ko'paytiring.`);

    return {
      source: 'NF Local AI Rubric Analyzer',
      overall,
      criteria: [
        { name: taskType === 'part1' ? 'Task Achievement' : 'Task Response', score: scores.ta },
        { name: 'Coherence & Cohesion', score: scores.cc },
        { name: 'Lexical Resource', score: scores.lr },
        { name: 'Grammar Range', score: scores.gra }
      ],
      wordCount,
      strengths,
      improvements,
      summaryUz: `Sizning ishingiz IELTS mezonlari bo'yicha taxminan Band ${overall.toFixed(1)} darajasida baholandi. ${improvements[0] || "Ajoyib muvozanat va akademik uslub!"}`
    };
  }

  function evaluateSpeakingLocal(transcript, durationSec = 45) {
    const words = tokenizeWords(transcript);
    const wordCount = words.length;
    const uniqueWords = new Set(words);
    const ttr = wordCount ? uniqueWords.size / wordCount : 0;
    const lowerText = (transcript || '').toLowerCase();

    const fillers = (lowerText.match(/\b(um|uh|like|you know|actually|basically)\b/g) || []).length;
    const academicHits = ACADEMIC_WORDS.filter((w) => lowerText.includes(w));
    const wpm = durationSec > 0 ? Math.round((wordCount / durationSec) * 60) : 110;

    let fc = 5.2 + (wordCount >= 60 ? 1.2 : wordCount >= 30 ? 0.6 : -0.4) + (wpm >= 95 && wpm <= 165 ? 0.8 : 0.2) - Math.min(1.0, fillers * 0.2);
    let lr = 5.0 + Math.min(1.8, academicHits.length * 0.45) + (ttr > 0.55 ? 0.8 : 0.3);
    const complexCount = (lowerText.match(/\b(because|although|which|if|since|would|could|have been)\b/g) || []).length;
    let gra = 5.0 + Math.min(1.8, complexCount * 0.35);
    let pr = 5.5 + (wordCount >= 40 ? 0.9 : 0.2) + (fillers <= 2 ? 0.6 : 0);

    const scores = {
      fc: roundToHalf(fc),
      lr: roundToHalf(lr),
      gra: roundToHalf(gra),
      pr: roundToHalf(pr)
    };
    const overall = roundToHalf((scores.fc + scores.lr + scores.gra + scores.pr) / 4);

    const strengths = [];
    const improvements = [];
    if (wordCount >= 50) strengths.push(`Javob hajmi yaxshi (${wordCount} ta so'z, ~${wpm} so'z/daq).`);
    else improvements.push(`Javobingizni kamida 45–60 so'zgacha kengaytiring va misollar qo'shing.`);

    if (academicHits.length >= 2) strengths.push(`Yuqori darajadagi iboralar ishlatildi: ${academicHits.slice(0, 4).join(', ')}.`);
    else improvements.push(`Speakingda tabiiy idiomalar va C1 so'zlar ("to be candid", "significant catalyst") qo'shing.`);

    if (fillers > 3) improvements.push(`"Um/uh/like" kabi to'ldiruvchi so'zlar ko'p (${fillers} marta); pauza olishga odatlaning.`);
    else strengths.push(`Nutq toza va ortiqcha pauza/filler so'zlarsiz.`);

    return {
      source: 'NF Local AI Speaking Analyzer',
      overall,
      criteria: [
        { name: 'Fluency & Coherence', score: scores.fc },
        { name: 'Lexical Resource', score: scores.lr },
        { name: 'Grammar Range', score: scores.gra },
        { name: 'Pronunciation (Est.)', score: scores.pr }
      ],
      wordCount,
      strengths,
      improvements,
      summaryUz: `Speaking javobingiz IELTS Band ${overall.toFixed(1)} darajasida baholandi. ${improvements[0] || "Ravonlik va lug'at boyligi juda yaxshi!"}`
    };
  }

  async function evaluateWithAI({ skill, prompt, responseText, minWords, durationSec, provider = 'openai', openaiApiKey, geminiApiKey, apiKey }) {
    const oaiKey = (openaiApiKey || '').trim();
    const gemKey = (geminiApiKey || apiKey || '').trim();
    const systemPrompt = `You are a certified IELTS Examiner. Evaluate the candidate's ${skill} response strictly using official IELTS 0.0-9.0 band descriptors (0.5 steps). Return ONLY valid JSON with fields:
{
  "overall": number,
  "criteria": [{"name": string, "score": number}],
  "strengths": [string in Uzbek],
  "improvements": [string in Uzbek],
  "summaryUz": string in Uzbek,
  "correctedSample": string in English (a Band 8.5 improved rewrite snippet)
}`;

    const userContent = `Prompt: ${prompt}\nCandidate Response: ${responseText}\n${minWords ? `Target minimum words: ${minWords}` : ''}`;

    const runLocalFallback = (note = '') => {
      const fb = skill === 'writing'
        ? evaluateWritingLocal(responseText, minWords <= 160 ? 'part1' : 'part2', minWords)
        : evaluateSpeakingLocal(responseText, durationSec);
      if (note) fb.summaryUz += ` (${note})`;
      return fb;
    };

    // 1. OpenAI ChatGPT API
    if (provider === 'openai' && oaiKey) {
      try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${oaiKey}`
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            temperature: 0.35,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userContent }
            ]
          })
        });
        if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
        const json = await res.json();
        const raw = json?.choices?.[0]?.message?.content || '{}';
        const parsed = JSON.parse(raw);
        return {
          ...parsed,
          overall: roundToHalf(Number(parsed.overall) || 6.5),
          wordCount: tokenizeWords(responseText).length,
          source: 'ChatGPT (OpenAI GPT-4o-mini)'
        };
      } catch (err) {
        return runLocalFallback(`ChatGPT API ulanmadi: ${err.message}; lokal AI ishlatildi.`);
      }
    }

    // 2. Google Gemini API (optional)
    if (provider === 'gemini' && gemKey) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(gemKey)}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemPrompt}\n\n${userContent}` }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.35 }
          })
        });
        if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
        const json = await res.json();
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = JSON.parse(raw);
        return {
          ...parsed,
          overall: roundToHalf(Number(parsed.overall) || 6.5),
          wordCount: tokenizeWords(responseText).length,
          source: 'Google Gemini AI Examiner'
        };
      } catch (err) {
        return runLocalFallback(`Gemini API ulanmadi: ${err.message}; lokal AI ishlatildi.`);
      }
    }

    // 3. Server proxy if hosted with Node.js, else Free Local AI
    if (provider !== 'local') {
      try {
        const res = await fetch('/api/ai-evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ skill, prompt, responseText, minWords, provider })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.overall) return { ...data, source: data.source || 'AI Server Proxy' };
        }
      } catch (_) { /* Fallback to local engine */ }
    }

    return runLocalFallback();
  }

  window.NFAIEngine = {
    roundToHalf,
    computeOverallBand,
    scaleObjectiveToBand,
    tokenizeWords,
    evaluateWritingLocal,
    evaluateSpeakingLocal,
    evaluateWithAI,
    evaluateWithGemini: evaluateWithAI
  };
})();
