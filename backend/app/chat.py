import json
import os
import urllib.request

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"


def deterministic_reply(brief):
    reply = brief["text"] + "."
    if brief["not_assessed_km2"]:
        reply += f" Note that {brief['not_assessed_km2']:.2f} km² is cloud-masked and not assessed."
    return reply


def gemini_reply(message, history, brief, receipts, benchmarks=None):
    key = os.getenv("GEMINI_API_KEY", "")
    if not key:
        return None
    ground = (
        "You explain a satellite disaster triage brief. Only use these facts, "
        "never invent numbers, copy figures exactly as given. Answer in the same language as the question. "
        "If asked something outside them, say so briefly. Do not add disclaimers after answering. "
        "Use plain words, never raw field names like affected_km2. Keep answers short.\n"
        f"Brief: {json.dumps(brief)}\nReceipts: {json.dumps(receipts)}\nBenchmarks: {json.dumps(benchmarks)}"
    )
    contents = [{"role": "user", "parts": [{"text": ground}]},
                {"role": "model", "parts": [{"text": "Understood."}]}]
    for turn in history[-6:]:
        role = "model" if turn.role == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": turn.content}]})
    contents.append({"role": "user", "parts": [{"text": message}]})
    req = urllib.request.Request(
        GEMINI_URL,
        data=json.dumps({"contents": contents, "generationConfig": {"maxOutputTokens": 2048}}).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.load(resp)
        return data["candidates"][0]["content"]["parts"][0]["text"].strip() or None
    except Exception:
        return None
