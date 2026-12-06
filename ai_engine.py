import os
import re
import json
import base64
import urllib.request
import urllib.error
from config import get_settings


C1_WORDS = {
    "furthermore", "moreover", "nevertheless", "consequently", "however",
    "unprecedented", "fundamental", "fundamentally", "substantial", "significant",
    "significantly", "beneficial", "detrimental", "mitigate", "foster",
    "compelling", "crucial", "indispensable", "controversial", "prevalent",
    "facilitate", "enhance", "inevitable", "phenomenon", "perspective",
    "acknowledge", "comprehensive", "sustainable", "implement", "collaborative",
    "cognitive", "integrity", "proficiency", "articulate", "eloquent"
}

FILLERS = {"um", "uh", "erm", "like", "you know", "basically", "actually"}


def _gemini_request(parts: list) -> str | None:
    settings = get_settings()
    api_key = settings.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "temperature": 0.4,
            "responseMimeType": "application/json"
        }
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            text = body["candidates"][0]["content"]["parts"][0]["text"]
            return text
    except Exception:
        return None


def _score_to_cefr(score: int) -> str:
    if score >= 65:
        return "C1"
    if score >= 51:
        return "B2"
    if score >= 38:
        return "B1"
    return "A2"


def analyze_speaking(audio_bytes: bytes, mime_type: str, question: str, part_id: str, duration_sec: float, client_transcript: str = "") -> dict:
    # 1. Try Gemini Multimodal Audio Analysis if API key exists
    if audio_bytes and len(audio_bytes) > 500:
        b64 = base64.b64encode(audio_bytes).decode("ascii")
        prompt = f"""You are an official Uzbekistan CEFR Multilevel English Speaking Examiner.
Part: {part_id}
Exam Question: {question}
Candidate audio duration: {duration_sec:.1f} seconds.
Browser live-speech fallback transcript (may be empty or approximate): "{client_transcript}"

Listen carefully to the candidate's audio recording, transcribe EVERY word accurately, and evaluate according to Multilevel CEFR Speaking criteria (0-75 scale: 38-50=B1, 51-64=B2, 65-75=C1).
Return STRICT JSON with keys:
- "transcript": string (exact verbatim transcription of the audio; if silent/inaudible say "[Ovoz aniqlanmadi — mikrofonga yaqinroq gapiring]")
- "multilevelScore": integer (0 to 75)
- "cefrLevel": string ("A2"|"B1"|"B2"|"C1"|"C2")
- "summaryUz": string (2-3 sentences of constructive feedback in Uzbek)
- "criteria": {{
    "fluency": {{ "score": int(0-100), "note": string }},
    "pronunciation": {{ "score": int(0-100), "note": string }},
    "lexical": {{ "score": int(0-100), "note": string }},
    "grammar": {{ "score": int(0-100), "note": string }}
  }}
- "grammarFixes": array of {{ "original": string, "corrected": string, "reason": string }}
- "c1Sample": string (a natural C1-level model answer for this exact question)
"""
        clean_mime = (mime_type or "audio/webm").split(";")[0].strip()
        raw = _gemini_request([
            {"text": prompt},
            {"inline_data": {"mime_type": clean_mime, "data": b64}}
        ])
        if raw:
            try:
                parsed = json.loads(raw)
                parsed["engine"] = "Gemini 2.5 Flash AI"
                return parsed
            except Exception:
                pass

    # 2. Intelligent Local Speech & Linguistic Analyzer (zero-dependency fallback)
    text = (client_transcript or "").strip()
    words = re.findall(r"[A-Za-z']+", text.lower())
    word_count = len(words)
    unique_words = len(set(words))
    dur = max(1.0, float(duration_sec or 1.0))
    wpm = round((word_count / dur) * 60) if word_count else 0

    c1_used = sorted([w for w in set(words) if w in C1_WORDS])
    filler_hits = sum(words.count(f) for f in ["um", "uh", "erm", "like"])

    if word_count == 0:
        return {
            "engine": "NF CEFR Smart Analyzer",
            "transcript": "[Brauzer nutqni matnga o'gira olmadi yoki ovoz juda past — lekin ovozingiz yozib olindi va pastdagi pleyerda qayta eshitishingiz mumkin!]",
            "multilevelScore": 0 if dur < 2 else 36,
            "cefrLevel": "A2" if dur >= 2 else "—",
            "summaryUz": "Audio yozib olindi! Pastdagi pleyer orqali ovozingizni qayta eshitib ko'rishingiz mumkin. Jonli transkript uchun Chrome/Edge brauzerida mikrofonga ruxsat bering va aniq gapiring.",
            "criteria": {
                "fluency": {"score": 40, "note": f"Davomiylik: {dur:.1f} sek"},
                "pronunciation": {"score": 50, "note": "Audio saqlandi — qayta eshitib tekshiring"},
                "lexical": {"score": 40, "note": "Matn aniqlanganda lug'at boyligi baholanadi"},
                "grammar": {"score": 40, "note": "C1 namuna javob bilan solishtiring"}
            },
            "grammarFixes": [],
            "c1Sample": _build_c1_speaking_sample(question, part_id)
        }

    # Score calculation
    lexical_ratio = unique_words / max(1, word_count)
    fluency_score = min(95, max(35, int(45 + min(word_count, 120) * 0.32 - filler_hits * 4 + (10 if 95 <= wpm <= 165 else 0))))
    lexical_score = min(95, max(40, int(45 + lexical_ratio * 35 + len(c1_used) * 6)))
    grammar_score = min(92, max(42, int(52 + min(word_count, 90) * 0.25 + (8 if "," in text or "because" in text.lower() or "although" in text.lower() else 0))))
    pron_score = min(92, max(50, int((fluency_score + grammar_score) / 2)))
    avg_pct = (fluency_score + lexical_score + grammar_score + pron_score) / 4.0
    multi = max(25, min(75, round(24 + avg_pct * 0.52)))
    cefr = _score_to_cefr(multi)

    fixes = []
    if re.search(r"\bi am agree\b", text, re.I):
        fixes.append({"original": "I am agree", "corrected": "I agree / I completely agree", "reason": "'Agree' fe'li bilan 'am' ishlatilmaydi."})
    if re.search(r"\bpeoples\b", text, re.I):
        fixes.append({"original": "peoples", "corrected": "people", "reason": "'People' ko'plik shakli bo'lib, 's' qo'shilmaydi."})
    if re.search(r"\bvery\s+good\b", text, re.I):
        fixes.append({"original": "very good", "corrected": "remarkable / highly beneficial / outstanding", "reason": "C1 darajasi uchun kuchliroq sinonim ishlating."})
    if word_count < 25 and part_id in ("part2", "part3"):
        fixes.append({"original": f"({word_count} ta so'z)", "corrected": "Kamida 90–140 ta so'z bilan fikrni kengaytiring", "reason": "Part 2 va Part 3 da sabab, misol va xulosa keltirish talab etiladi."})

    summary_uz = (
        f"Siz {dur:.1f} soniya ichida {word_count} ta so'z ({wpm} so'z/daq) gapirdingiz. "
        f"Taxminiy daraja: {cefr} ({multi}/75 ball). "
        + (f"C1 akademik so'zlardan foydalanildi: {', '.join(c1_used[:5])}. " if c1_used else "Nutqingizga 'furthermore', 'consequently', 'from my perspective' kabi C1 bog'lovchilarni qo'shing. ")
    )

    return {
        "engine": "NF CEFR Smart Speech Analyzer",
        "transcript": text,
        "multilevelScore": multi,
        "cefrLevel": cefr,
        "wpm": wpm,
        "wordCount": word_count,
        "c1WordsUsed": c1_used,
        "summaryUz": summary_uz,
        "criteria": {
            "fluency": {"score": fluency_score, "note": f"{wpm} so'z/min · {filler_hits} ta to'xtalish so'zi"},
            "pronunciation": {"score": pron_score, "note": "Audio saqlandi — qayta tinglab talaffuzni tekshiring"},
            "lexical": {"score": lexical_score, "note": f"{unique_words} xil so'z ({len(c1_used)} ta C1 so'z)"},
            "grammar": {"score": grammar_score, "note": "Murakkab gaplar va bog'lovchilar tahlili"}
        },
        "grammarFixes": fixes,
        "c1Sample": _build_c1_speaking_sample(question, part_id)
    }


def _build_c1_speaking_sample(question: str, part_id: str) -> str:
    q = (question or "").lower()
    if "picture" in q or part_id == "part1_2":
        return (
            "Both photographs depict contrasting everyday scenarios. While the first image highlights an engaging outdoor moment with natural lighting, the second illustrates a more structured setting. Personally, I find the former more appealing because spending time in an open environment significantly reduces stress and fosters genuine social interaction."
        )
    if part_id == "part3":
        return (
            "This issue sparks considerable debate. On the one hand, proponents convincingly argue that it enhances efficiency and creates long-term opportunities. Conversely, critics raise valid concerns regarding potential drawbacks and unintended social consequences. Overall, I believe a balanced approach with clear regulations yields the most sustainable outcome."
        )
    return (
        "From my perspective, this is an especially relevant topic today. To begin with, it directly shapes our daily routines and long-term productivity. For instance, when individuals approach this thoughtfully, they tend to achieve far more consistent results. Ultimately, maintaining balance and adaptability is the key to success."
    )


def analyze_writing(task_type: str, prompt: str, response_text: str, min_words: int = 50, max_words: int = 200) -> dict:
    text = (response_text or "").strip()
    words = re.findall(r"[A-Za-z0-9'-]+", text)
    wc = len(words)

    # Try Gemini if configured
    ai_prompt = f"""You are an official Uzbekistan CEFR Multilevel Writing Examiner.
Task Type: {task_type} (Expected word count: {min_words}-{max_words} words).
Prompt: {prompt}
Candidate Response ({wc} words):
\"\"\"{text}\"\"\"

Evaluate strictly on Multilevel 0-75 scale (38-50=B1, 51-64=B2, 65-75=C1).
Return STRICT JSON:
- "multilevelScore": int (0-75)
- "cefrLevel": string
- "wordCount": int
- "summaryUz": string (3 sentences in Uzbek)
- "criteria": {{
    "taskAchievement": {{ "score": int(0-100), "note": string }},
    "coherence": {{ "score": int(0-100), "note": string }},
    "lexical": {{ "score": int(0-100), "note": string }},
    "grammar": {{ "score": int(0-100), "note": string }}
  }}
- "corrections": array of {{ "original": string, "improved": string, "explanation": string }}
- "upgradedVersion": string (a polished C1 rewrite preserving the user's ideas)
"""
    raw = _gemini_request([{"text": ai_prompt}])
    if raw:
        try:
            parsed = json.loads(raw)
            parsed["engine"] = "Gemini 2.5 Flash AI"
            parsed["wordCount"] = wc
            return parsed
        except Exception:
            pass

    # Local rubric fallback
    lower_words = [w.lower() for w in words]
    unique = len(set(lower_words))
    c1_used = [w for w in set(lower_words) if w in C1_WORDS]
    paragraphs = [p for p in text.split("\n") if p.strip()]

    wc_ok = min_words <= wc <= max_words + 25
    task_score = 84 if wc_ok else max(38, int(80 - abs(wc - min_words) * 0.6))
    coh_score = min(92, 55 + len(paragraphs) * 8 + len(c1_used) * 3)
    lex_score = min(92, 50 + int((unique / max(1, wc)) * 35) + len(c1_used) * 5)
    gram_score = min(90, 58 + (10 if "." in text and "," in text else 0) + min(18, wc // 10))
    avg = (task_score + coh_score + lex_score + gram_score) / 4.0
    multi = max(22, min(75, round(20 + avg * 0.56)))
    cefr = _score_to_cefr(multi)

    corrections = []
    if wc < min_words:
        corrections.append({
            "original": f"Hozirgi hajm: {wc} so'z",
            "improved": f"Kamida {min_words}–{max_words} so'z yozing",
            "explanation": "So'zlar soni talabdan kam bo'lsa, Task Achievement bali pasayadi."
        })
    if len(paragraphs) < 2 and wc > 70:
        corrections.append({
            "original": "Bitta yaxlit matn",
            "improved": "Kirish, asosiy qism (2 paragraf) va xulosaga ajrating",
            "explanation": "Paragraflarga bo'lish Coherence & Cohesion ballini oshiradi."
        })
    if not c1_used:
        corrections.append({
            "original": "Oddiy bog'lovchilar (and, but, so)",
            "improved": "Furthermore, Consequently, On the other hand, In conclusion",
            "explanation": "C1 akademik bog'lovchilardan foydalanish ballni sezilarli oshiradi."
        })

    return {
        "engine": "NF CEFR Smart Writing Grader",
        "wordCount": wc,
        "multilevelScore": multi,
        "cefrLevel": cefr,
        "summaryUz": f"Matn hajmi: {wc} so'z (talab: {min_words}–{max_words}). Taxminiy natija: {cefr} ({multi}/75 ball). Quyida mezonlar bo'yicha tahlil va C1 namuna javobi keltirilgan.",
        "criteria": {
            "taskAchievement": {"score": task_score, "note": f"{wc} so'z (maqsad: {min_words}–{max_words})"},
            "coherence": {"score": coh_score, "note": f"{len(paragraphs)} ta paragraf tuzilmasi"},
            "lexical": {"score": lex_score, "note": f"{unique} xil so'z · {len(c1_used)} ta C1 leksika"},
            "grammar": {"score": gram_score, "note": "Tinish belgilari va murakkab gap tuzilishi"}
        },
        "corrections": corrections,
        "upgradedVersion": "Namuna C1 javobini ko'rish uchun pastdagi 'C1 Sample Answer' bo'limini oching."
    }


def explain_listening_or_reading(module: str, title: str, context_text: str, answers: dict, user_answers: dict) -> dict:
    prompt = f"""You are an expert Multilevel English Exam Coach (Uzbekistan DTM format).
Module: {module}
Test: {title}
Context / Questions summary:
{context_text[:6000]}

Official Answers: {json.dumps(answers, ensure_ascii=False)}
User Answers: {json.dumps(user_answers, ensure_ascii=False)}

Generate a helpful Uzbek study analysis & transcript/explanation in STRICT JSON:
- "summaryUz": string (overall performance advice in Uzbek)
- "transcriptOrNotes": string (key listening script summary / reading evidence summary in English with Uzbek tips)
- "questionExplanations": array of {{ "num": int_or_str, "correct": string, "whyUz": string }} (focus especially on mistakes or top 8 key questions)
"""
    raw = _gemini_request([{"text": prompt}])
    if raw:
        try:
            parsed = json.loads(raw)
            parsed["engine"] = "Gemini 2.5 Flash AI"
            return parsed
        except Exception:
            pass

    # Built-in smart breakdown
    explanations = []
    mistakes = 0
    for qnum, accepted in answers.items():
        u_val = str(user_answers.get(str(qnum), "")).strip()
        acc_list = accepted if isinstance(accepted, list) else [accepted]
        is_ok = u_val.lower() in [a.lower() for a in acc_list]
        if not is_ok:
            mistakes += 1
            explanations.append({
                "num": qnum,
                "correct": " / ".join(acc_list),
                "whyUz": f"Siz '{u_val or 'bo‘sh'}' belgiladingiz. To'g'ri javob: {' / '.join(acc_list)}. Kalit so'zlar va kontekstga diqqat qiling."
            })
    return {
        "engine": "NF CEFR Smart Exam Coach",
        "summaryUz": f"Jami {len(answers)} ta savoldan {len(answers) - mistakes} tasi to'g'ri topildi. Xato qilingan savollar bo'yicha to'g'ri javoblar va tahlil quyida keltirilgan.",
        "transcriptOrNotes": context_text[:1500] if context_text else "Audio va savollar matni asosida xatolaringizni qayta ko'rib chiqing.",
        "questionExplanations": explanations[:15]
    }
