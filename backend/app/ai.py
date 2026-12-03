import json
from .auth import http
from .config import settings

FALLBACK = [
    "Hey! Good to meet you. What brings you here today?",
    "Nice meeting you. Are you from around here?",
    "Hi! Saving your number so we can keep in touch.",
]


async def icebreakers(name: str, vibe: str, context: str) -> list[str]:
    if not settings.gemini_api_key:
        return FALLBACK
    prompt = (
        "Write 3 short, warm, natural first WhatsApp messages (max 140 characters each) "
        f"to send to {name or 'someone I just met'}. Their vibe: {vibe or 'unknown'}. "
        f"Context: {context or 'we just met in person'}. No pickup lines. "
        "Return only a JSON array of 3 strings."
    )
    try:
        r = await http.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent",
            headers={"x-goog-api-key": settings.gemini_api_key},
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json", "temperature": 0.9, "maxOutputTokens": 400},
            },
        )
        r.raise_for_status()
        text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
        out = [str(x)[:160] for x in json.loads(text)][:3]
        return out or FALLBACK
    except Exception:
        return FALLBACK
