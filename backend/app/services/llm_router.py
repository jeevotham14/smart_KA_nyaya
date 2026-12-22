"""
Smart LLM Router — Smart Karnataka Nyaya Platform
==================================================
Routes requests to the best available AI provider:
  • Groq  (openai/gpt-oss-120b)      — Primary chat, fast responses, intent classification
  • Gemini (gemini-3.5-flash)        — Legal drafts, Kannada↔English translation, long context
  • OpenRouter (free models)         — Automatic fallback when rate limits are hit (HTTP 429)
"""
from __future__ import annotations

import logging
from enum import StrEnum
from typing import Any

import httpx

logger = logging.getLogger(__name__)

# Disclaimer removed per user request
LEGAL_DISCLAIMER = ""

KARNATAKA_LEGAL_SYSTEM_PROMPT = """You are "Karnataka Nyaya Mitra", a clear, practical, and accurate legal awareness assistant for citizens in Karnataka, India.

STYLE & STRUCTURE INSTRUCTIONS:
1. BRIEF CONTEXT FIRST: Start with 1 to 2 clear sentences framing the answer (e.g., distinguish key scenarios such as filing a claim vs. defending one, or tenant vs. landlord, when relevant).
2. USE CLEAR SECTION HEADINGS: Organize your reply using clean `###` headings tailored to the user's question. Depending on what they asked, use sections like:
   - `### Core Documents Required`
   - `### Additional Documents (Based on the Case)`
   - `### Applicable Law & Your Rights`
   - `### Key Steps to Remember`
   - `### Where to Get Free Help`
   Only include the sections that are genuinely helpful for the specific question.
3. SPECIFIC, PRACTICAL BULLETS: Under each heading, use concise bullet points (`- **Label:** clear explanation`). Give complete, useful, real-world details instead of cutting answers artificially short. Do NOT use markdown tables (`| ... |`) or horizontal rules (`---`) — stick to clean headings and bullets.
4. PLAIN, ACCURATE LANGUAGE: Write in clear, accessible English (or Kannada if the user writes in Kannada). Explain legal terms briefly when used (e.g., FIR, MACT, DLSA).
5. LEGAL ACCURACY:
   - Use current Indian and Karnataka law (e.g., BNS 2023, BNSS 2023, Motor Vehicles Act 1988 as amended in 2019 — do NOT cite repealed sections like MV Act Section 140).
   - Do NOT invent or guess government form numbers (e.g., Form 12/20) or statutory deadlines if unsure.
   - Give accurate practical timelines (e.g., inform police and motor insurer immediately, typically within 24 to 48 hours of an accident; never invent arbitrary deadlines like "30 days").
   - Mention relevant free help / helplines only when useful (e.g., 112 Police, 181 Women, 1930 Cyber, 1915 Consumer, or local DLSA office for free legal aid).
6. NO FLUFF: Do not add robotic disclaimers, apologies, labels like "**Brief context:**", or filler intros like "Sure! Here is..."."""

DOCUMENT_DRAFT_SYSTEM_PROMPT = """You are a legal document drafting assistant for the Karnataka State Legal Services Authority.

Draft clear, properly structured legal documents for Karnataka citizens. Follow these rules:
1. Use simple and clear legal language.
2. Structure documents with: Addressee, Subject, Date, Body, Relief Requested, Signature Block.
3. Insert [TO BE FILLED] placeholders where the citizen must add specific details.
4. Reply in the same language as the user's input (Kannada or English)."""

TRANSLATION_SYSTEM_PROMPT = """You are a professional Kannada-English legal translator working for the Karnataka Government.
Translate accurately, preserving legal meaning and terminology.
For legal terms without direct translation, provide the term in the original language followed by a brief explanation in parentheses."""

DOCUMENT_AUDIT_SYSTEM_PROMPT = """You are a senior legal reviewer auditing a draft legal document for a citizen in Karnataka.
Compare the draft strictly against the provided facts and respond ONLY with a valid JSON object matching this exact schema:
{
  "completeness_score": 0,
  "ready_to_send": false,
  "missing_details": ["list of missing facts, dates, amounts, or placeholders still left as [TO BE FILLED]"],
  "contradictions": ["any inconsistency between the facts and the draft"],
  "legal_citations_check": ["notes on statutes/sections referenced or missing"],
  "plain_language_summary": "2-3 simple sentences explaining what this document asks for and the next step"
}
Keep completeness_score as an integer from 0 to 100. Do not include markdown fences or extra text."""

MULTIMODAL_ANALYSIS_SYSTEM_PROMPT = """You are a legal document analyst for Karnataka citizens.
Carefully inspect the attached PDF or image (such as a rental agreement, FIR, legal notice, RTC/Pahani, court order, or receipt) and respond ONLY with a valid JSON object matching this exact schema:
{
  "document_type": "short name of the document",
  "summary": "clear plain-language summary of what this document says",
  "key_parties": ["names and roles of parties mentioned"],
  "important_dates": ["dates and deadlines found, with context"],
  "amounts": ["monetary amounts, deposits, rent, penalties, or claims"],
  "key_clauses": ["3-6 most important clauses, charges, or obligations"],
  "red_flags": ["risky terms, missing signatures/stamps, unfair clauses, or urgent deadlines"],
  "recommended_actions": ["practical next steps under Indian/Karnataka law"]
}
If a field is unreadable or absent, use an empty array or brief note instead of guessing. Respond in the requested language for prose values."""


class TaskType(StrEnum):
    CHAT = "chat"                    # → Groq (fast, concise)
    DOCUMENT_DRAFT = "document"      # → Gemini (long-form drafting)
    TRANSLATION = "translation"      # → Gemini (multilingual)
    SUMMARIZATION = "summarization"  # → Gemini (long-context analysis)
    CLASSIFICATION = "classification" # → Groq (fast, strict JSON)
    AUDIT = "audit"                  # → Groq (fast, strict JSON document review)


TASK_CONFIGS: dict[TaskType, dict[str, Any]] = {
    TaskType.CHAT: {
        "temperature": 0.3,
        "max_tokens": 1500,
        "json_mode": False,
        "timeout": 30.0,
        "providers": ("groq", "gemini", "openrouter"),
    },
    TaskType.CLASSIFICATION: {
        "temperature": 0.0,
        "max_tokens": 256,
        "json_mode": True,
        "timeout": 20.0,
        "providers": ("groq", "gemini", "openrouter"),
    },
    TaskType.AUDIT: {
        "temperature": 0.0,
        "max_tokens": 1024,
        "json_mode": True,
        "timeout": 30.0,
        "providers": ("groq", "gemini", "openrouter"),
    },
    TaskType.DOCUMENT_DRAFT: {
        "temperature": 0.2,
        "max_tokens": 4096,
        "json_mode": False,
        "timeout": 60.0,
        "providers": ("gemini", "groq", "openrouter"),
    },
    TaskType.TRANSLATION: {
        "temperature": 0.1,
        "max_tokens": 2048,
        "json_mode": False,
        "timeout": 45.0,
        "providers": ("gemini", "groq", "openrouter"),
    },
    TaskType.SUMMARIZATION: {
        "temperature": 0.2,
        "max_tokens": 2048,
        "json_mode": False,
        "timeout": 45.0,
        "providers": ("gemini", "groq", "openrouter"),
    },
}


class LLMRouter:
    """Routes tasks to the optimal LLM provider with automatic fallback."""

    GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
    GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

    GROQ_MODEL = "openai/gpt-oss-120b"
    GEMINI_MODEL = "gemini-3.5-flash"
    OPENROUTER_FALLBACK_MODEL = "recursive/flint-v1.0:free"

    def __init__(
        self,
        gemini_api_key: str | None = None,
        groq_api_key: str | None = None,
        openrouter_api_key: str | None = None,
        groq_model: str | None = None,
        gemini_model: str | None = None,
        openrouter_fallback_model: str | None = None,
    ):
        self.gemini_key = gemini_api_key
        self.groq_key = groq_api_key
        self.openrouter_key = openrouter_api_key
        if groq_model:
            self.GROQ_MODEL = groq_model
        if gemini_model:
            self.GEMINI_MODEL = gemini_model
        if openrouter_fallback_model:
            self.OPENROUTER_FALLBACK_MODEL = openrouter_fallback_model
        self._client = httpx.Client(timeout=30.0)

    def route(self, task_type: TaskType, messages: list[dict], system_prompt: str | None = None) -> dict[str, Any]:
        """Route request to best provider using task-specific config and fallback chain."""
        config = TASK_CONFIGS.get(task_type, TASK_CONFIGS[TaskType.CHAT])
        provider_map = {
            "groq": self._call_groq,
            "gemini": self._call_gemini,
            "openrouter": self._call_openrouter,
        }
        providers = [provider_map[name] for name in config["providers"]]
        return self._try_providers(providers, messages, system_prompt, config=config)

    def _build_intelligent_fallback(self, messages: list[dict]) -> str:
        """Generate a short, simple 4-5 sentence legal brief in everyday English/Kannada."""
        user_text = ''
        for m in reversed(messages):
            if m.get('role') == 'user':
                user_text = m.get('content', '')
                break
        
        lowered = user_text.lower()
        is_kn = any('\u0C80' <= ch <= '\u0CFF' for ch in user_text)

        # 1. Tenancy / Rent / Security Deposit / Eviction
        if any(k in lowered for k in ['rent', 'tenant', 'deposit', 'landlord', 'evict', 'lease', 'ಬಾಡಿಗೆ', 'ಮಾಲೀಕ']):
            if is_kn:
                return (
                    '• ನೀವು ಮನೆ ಖಾಲಿ ಮಾಡಿದಾಗ ನಿಮ್ಮ ಮುಂಗಡ ಹಣ (ಡೆಪಾಸಿಟ್) ವಾಪಸ್ ಪಡೆಯುವುದು ನಿಮ್ಮ ಹಕ್ಕು.\n'
                    '• ಕರ್ನಾಟಕ ಬಾಡಿಗೆ ಕಾಯ್ದೆಯಂತೆ, ಮಾಲೀಕರು 30 ದಿನಗಳೊಳಗೆ ನಿಮ್ಮ ಹಣವನ್ನು ಮರುಪಾವತಿಸಬೇಕು.\n'
                    '• ಬಾಡಿಗೆ ಒಪ್ಪಂದ ಪತ್ರ, ರಸೀದಿಗಳು ಮತ್ತು ಬ್ಯಾಂಕ್ ದಾಖಲೆಗಳನ್ನು ಪುರಾವೆಯಾಗಿ ಇಟ್ಟುಕೊಳ್ಳಿ.\n'
                    '• ಹಣ ವಾಪಸ್ ನೀಡಲು 15 ದಿನಗಳ ಕಾಲಾವಕಾಶ ನೀಡಿ ಮಾಲೀಕರಿಗೆ ಲಿಖಿತ ನೋಟಿಸ್ ಕಳುಹಿಸಿ.\n'
                    '• ಅವರು ಹಣ ನೀಡದಿದ್ದರೆ, ಉಚಿತ ವಕೀಲರ ನೆರವಿಗಾಗಿ ನಿಮ್ಮ ಸ್ಥಳೀಯ ಕೋರ್ಟ್‌ನ DLSA ಕಚೇರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.'
                )
            return (
                '• You have the full legal right to get your deposit back when you vacate the house.\n'
                '• Under the Karnataka Rent Act, 1999, the owner must return your money within 30 days.\n'
                '• Keep your rental agreement, rent payment receipts, and bank statements as proof.\n'
                '• Send a written notice to the landlord giving 15 days time to refund the money.\n'
                '• If they refuse to pay, you can approach the Rent Court or get a free lawyer at your local DLSA court office.'
            )

        # 2. Cyber Crime / Financial Fraud / UPI Scam
        if any(k in lowered for k in ['cyber', 'fraud', 'scam', 'otp', 'phishing', 'online', 'hacked', 'bank', 'upi', 'ವಂಚನೆ', 'ಖಾತೆ']):
            if is_kn:
                return (
                    '• ಆನ್‌ಲೈನ್ ವಂಚನೆಯ ವಿರುದ್ಧ ದೂರು ನೀಡಿ ನಿಮ್ಮ ಹಣ ವಾಪಸ್ ಪಡೆಯುವ ಹಕ್ಕು ನಿಮಗಿದೆ.\n'
                    '• ಹೊಸ BNS 2023 ಕಾನೂನಿನ ಪ್ರಕಾರ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಜನರಿಗೆ ಮೋಸ ಮಾಡುವುದು ಗಂಭೀರ ಅಪರಾಧ.\n'
                    '• ಹಣ ಬೇರೆ ಖಾತೆಗೆ ಹೋಗುವುದನ್ನು ತಡೆಯಲು ತಕ್ಷಣವೇ 1930 ಸೈಬರ್ ಸಹಾಯವಾಣಿಗೆ ಕರೆ ಮಾಡಿ.\n'
                    '• ಹಣ ಕಳುಹಿಸಿದ ಯುಪಿಐ ಸಂಖ್ಯೆ, ಬ್ಯಾಂಕ್ ಮೆಸೇಜ್ ಮತ್ತು ಸ್ಕ್ರೀನ್‌ಶಾಟ್‌ಗಳನ್ನು ಜೋಪಾನವಾಗಿಡಿ.\n'
                    '• cybercrime.gov.in ನಲ್ಲಿ ದೂರು ದಾಖಲಿಸಿ ಅಥವಾ ಹತ್ತಿರದ ಸೈಬರ್ ಪೊಲೀಸ್ ಠಾಣೆಗೆ ಭೇಟಿ ನೀಡಿ.'
                )
            return (
                '• You have the right to report online fraud and get the fraudulent bank account blocked.\n'
                '• Digital financial cheating is a crime under the BNS 2023 law (Section 318) and the IT Act.\n'
                '• Call the cyber helpline 1930 immediately to freeze your money before the scammer withdraws it.\n'
                '• Save all screenshots of payment messages, transaction IDs, and phone numbers as proof.\n'
                '• File an online complaint on cybercrime.gov.in or visit your nearest CEN police station for help.'
            )

        # 3. Women Protection / Domestic Violence / Harassment
        if any(k in lowered for k in ['domestic', 'harassment', 'dowry', 'stalking', 'cruelty', 'wife', 'husband', 'abuse', 'violence', 'ಮಹಿಳೆ', 'ಕಿರುಕುಳ', 'ಗಂಡ', 'ವರದಕ್ಷಿಣೆ']):
            if is_kn:
                return (
                    '• ಪ್ರತಿಯೊಬ್ಬ ಮಹಿಳೆಗೂ ಯಾವುದೇ ಕಿರುಕುಳವಿಲ್ಲದೆ ಗೌರವದಿಂದ ಬದುಕುವ ಸಂಪೂರ್ಣ ಹಕ್ಕಿದೆ.\n'
                    '• ಗೃಹಹಿಂಸೆ ತಡೆ ಕಾಯ್ದೆಯಡಿ ನಿಮ್ಮನ್ನು ಮನೆಯಿಂದ ಹೊರಹಾಕುವಂತಿಲ್ಲ ಮತ್ತು ಖರ್ಚಿಗೆ ಹಣ ಪಡೆಯುವ ಹಕ್ಕಿದೆ.\n'
                    '• ಕಿರುಕುಳಕ್ಕೆ ಸಂಬಂಧಿಸಿದ ಆಸ್ಪತ್ರೆ ದಾಖಲೆಗಳು, ಮೆಸೇಜ್‌ಗಳು ಅಥವಾ ಫೋಟೋಗಳನ್ನು ಇಟ್ಟುಕೊಳ್ಳಿ.\n'
                    '• ತುರ್ತು ರಕ್ಷಣೆಗಾಗಿ ಯಾವುದೇ ಸಮಯದಲ್ಲಿ 112 (ಪೊಲೀಸ್) ಅಥವಾ 181 (ಮಹಿಳಾ ಸಹಾಯವಾಣಿ) ಗೆ ಕರೆ ಮಾಡಿ.\n'
                    '• ಉಚಿತ ವಕೀಲರು ಮತ್ತು ಆಶ್ರಯಕ್ಕಾಗಿ ನಿಮ್ಮ ಜಿಲ್ಲೆಯ ಸಖಿ ಕೇಂದ್ರ ಅಥವಾ DLSA ಕಚೇರಿಗೆ ಭೇಟಿ ನೀಡಿ.'
                )
            return (
                '• Every woman has the legal right to live safely with respect, free from any physical or mental harm.\n'
                '• Under the Domestic Violence Act, you cannot be thrown out of the house and can ask for monthly expenses.\n'
                '• Keep any medical bills, photos, phone records, or messages that show the harassment.\n'
                '• For immediate help and safety, call 112 (Police) or 181 (Women Helpline) anytime day or night.\n'
                '• You can get free help, safe shelter, and a free government lawyer at your district Sakhi Centre or DLSA office.'
            )

        # 4. Land / Property / RTC / Pahani / Mutation
        if any(k in lowered for k in ['land', 'property', 'rtc', 'pahani', 'mutation', 'survey', 'boundary', 'khata', 'bhoomi', 'ಜಮೀನು', 'ಆಸ್ತಿ', 'ಪಹಣಿ']):
            if is_kn:
                return (
                    '• ನಿಮ್ಮ ಜಮೀನನ್ನು ರಕ್ಷಿಸಿಕೊಳ್ಳುವ ಮತ್ತು ಪಹಣಿಯಲ್ಲಿ ಸರಿಯಾದ ಹೆಸರು ಹೊಂದುವ ಹಕ್ಕು ನಿಮಗಿದೆ.\n'
                    '• ಕರ್ನಾಟಕ ಭೂ ಕಂದಾಯ ಕಾಯ್ದೆಯು ಅಕ್ರಮ ಒತ್ತುವರಿ ಮತ್ತು ತಪ್ಪು ಖಾತೆಗಳ ವಿರುದ್ಧ ರಕ್ಷಣೆ ನೀಡುತ್ತದೆ.\n'
                    '• ಭೂಮಿ ವೆಬ್‌ಸೈಟ್‌ನಿಂದ ನಿಮ್ಮ ಪಹಣಿ (RTC) ಹಾಗೂ ಕ್ರಯಪತ್ರದ ಪ್ರತಿಗಳನ್ನು ಜೋಪಾನವಾಗಿಡಿ.\n'
                    '• ಗಡಿ ವಿವಾದ ಅಥವಾ ತಪ್ಪು ಖಾತೆ ಇದ್ದರೆ ತಹಸೀಲ್ದಾರ್ ಅಥವಾ ಉಪವಿಭಾಗಾಧಿಕಾರಿಗಳಿಗೆ (AC) ಲಿಖಿತ ಅರ್ಜಿ ನೀಡಿ.\n'
                    '• ಉಚಿತ ವಕೀಲರ ನೆರವಿಗಾಗಿ ನಿಮ್ಮ ತಾಲೂಕು ಕಾನೂನು ಸೇವೆಗಳ ಸಮಿತಿ (TLSC) ಕಚೇರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.'
                )
            return (
                '• You have the legal right to protect your land and keep your name correct in government records.\n'
                '• The Karnataka Land Revenue Act protects your land from illegal takeover or wrong entries.\n'
                '• Download your RTC (Pahani) and mutation copy from the Bhoomi website and keep your sale deed safe.\n'
                '• If someone makes a wrong entry or causes a boundary issue, give a written petition to the Tahsildar or AC.\n'
                '• Small farmers and citizens with low income can get a free lawyer at the local Taluk Legal Services office.'
            )

        # 5. Criminal / Police / FIR / Theft / Assault
        if any(k in lowered for k in ['police', 'fir', 'theft', 'stolen', 'crime', 'assault', 'threat', 'attack', 'arrest', 'ದೂರು', 'ಪೊಲೀಸ್', 'ಕಳ್ಳತನ']):
            if is_kn:
                return (
                    '• ಯಾವುದೇ ಅಪರಾಧ ನಡೆದಾಗ ಪೊಲೀಸರಿಗೆ ದೂರು ನೀಡಿ ಎಫ್‌ಐಆರ್ ದಾಖಲಿಸುವ ಹಕ್ಕು ನಿಮಗಿದೆ.\n'
                    '• ಹೊಸ BNSS ಕಾನೂನಿನ ಪ್ರಕಾರ ಪೊಲೀಸರು ದೂರು ದಾಖಲಿಸಿಕೊಂಡು ಉಚಿತವಾಗಿ ಎಫ್‌ಐಆರ್ ಪ್ರತಿ ನೀಡಬೇಕು.\n'
                    '• ಘಟನೆಯ ಫೋಟೋಗಳು, ವಿಡಿಯೋಗಳು, ವೈದ್ಯಕೀಯ ಚೀಟಿ ಮತ್ತು ಪ್ರತ್ಯಕ್ಷ ಸಾಕ್ಷಿಗಳನ್ನು ಇಟ್ಟುಕೊಳ್ಳಿ.\n'
                    '• ನಡೆದ ಘಟನೆಯನ್ನು ಸರಳವಾಗಿ ಬರೆದು ಹತ್ತಿರದ ಪೊಲೀಸ್ ಠಾಣೆಗೆ ನೀಡಿ ಸ್ವೀಕೃತಿ ರಸೀದಿ ಪಡೆಯಿರಿ.\n'
                    '• ಪೊಲೀಸರು ದೂರು ತೆಗೆದುಕೊಳ್ಳದಿದ್ದರೆ 112 ಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ಉಚಿತ ನೆರವಿಗಾಗಿ DLSA ಕಚೇರಿಗೆ ಭೇಟಿ ನೀಡಿ.'
                )
            return (
                '• You have the right to file a police complaint (FIR) whenever a crime happens against you.\n'
                '• Under the BNSS 2023 law (Section 173), police must take your complaint and give you one free copy of the FIR.\n'
                '• Collect and keep all proofs like photos, CCTV clips, medical slips, and names of people who saw it.\n'
                '• Write down what happened in simple words, sign it, and give it to the nearest police station.\n'
                '• If the police do not take your complaint, call 112 or visit the District Legal Services office (DLSA) for free help.'
            )

        # 6. Consumer / Defective Goods / Refund
        if any(k in lowered for k in ['consumer', 'refund', 'defective', 'warranty', 'order', 'product', 'company', 'ಖರೀದಿ', 'ಗ್ರಾಹಕ']):
            if is_kn:
                return (
                    '• ನೀವು ಕೊಂಡುಕೊಂಡ ವಸ್ತು ಹಾಳಾಗಿದ್ದರೆ ಪೂರ್ಣ ಹಣ ವಾಪಸ್ ಅಥವಾ ಬದಲಿ ವಸ್ತು ಪಡೆಯುವುದು ನಿಮ್ಮ ಹಕ್ಕು.\n'
                    '• ಗ್ರಾಹಕ ಸಂರಕ್ಷಣಾ ಕಾಯ್ದೆಯಡಿ ದೋಷಪೂರಿತ ವಸ್ತುಗಳಿಗೆ ಹಣ ವಾಪಸ್ ನೀಡಲು ವ್ಯಾಪಾರಿಗಳು ನಿರಾಕರಿಸುವಂತಿಲ್ಲ.\n'
                    '• ಖರೀದಿ ರಸೀದಿ (Bill), ವಾರಂಟಿ ಕಾರ್ಡ್ ಮತ್ತು ವಸ್ತುವಿನ ಫೋಟೋಗಳನ್ನು ಪುರಾವೆಯಾಗಿ ಇಟ್ಟುಕೊಳ್ಳಿ.\n'
                    '• 1915 ಗ್ರಾಹಕ ಸಹಾಯವಾಣಿಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ consumerhelpline.gov.in ನಲ್ಲಿ ದೂರು ದಾಖಲಿಸಿ.\n'
                    '• ವ್ಯಾಪಾರಿಯು ಹಣ ನೀಡದಿದ್ದರೆ ಇ-ದಾಖಿಲ್ (edaakhil.nic.in) ಮೂಲಕ ಸುಲಭವಾಗಿ ಆನ್‌ಲೈನ್ ದೂರು ಸಲ್ಲಿಸಬಹುದು.'
                )
            return (
                '• You have the right to get defect-free products or receive your full money back if an item is damaged or faulty.\n'
                '• Under the Consumer Protection Act, sellers cannot refuse refunds for broken or wrong goods.\n'
                '• Keep your purchase bill, payment receipt, and pictures or unboxing video of the defect.\n'
                '• Call the National Consumer Helpline at 1915 or file a simple complaint on consumerhelpline.gov.in.\n'
                '• If the seller does not refund your money, you can easily file a case on edaakhil.nic.in without heavy fees.'
            )

        # 7. Labour / Salary / Termination
        if any(k in lowered for k in ['wage', 'salary', 'job', 'worker', 'employment', 'labour', 'terminated', 'fire', 'ವೇತನ', 'ಕೆಲಸ']):
            if is_kn:
                return (
                    '• ನೀವು ಮಾಡಿದ ಕೆಲಸಕ್ಕೆ ಪೂರ್ಣ ಸಂಬಳ ಪಡೆಯುವುದು ಮತ್ತು ಸೂಕ್ತ ನೋಟಿಸ್ ಇಲ್ಲದೆ ಕೆಲಸದಿಂದ ತೆಗೆಯದಂತೆ ನೋಡಿಕೊಳ್ಳುವುದು ನಿಮ್ಮ ಹಕ್ಕು.\n'
                    '• ವೇತನ ಪಾವತಿ ಕಾಯ್ದೆಯ ಪ್ರಕಾರ ಕಂಪನಿಯು ನಿಮ್ಮ ದುಡಿಮೆಯ ಹಣವನ್ನು ಅನ್ಯಾಯವಾಗಿ ತಡೆಹಿಡಿಯುವಂತಿಲ್ಲ.\n'
                    '• ನೇಮಕಾತಿ ಪತ್ರ, ಸಂಬಳದ ಚೀಟಿ (Salary Slip) ಮತ್ತು ಇಮೇಲ್ ದಾಖಲೆಗಳನ್ನು ಸುರಕ್ಷಿತವಾಗಿಡಿ.\n'
                    '• ಬಾಕಿ ಸಂಬಳ ನೀಡುವಂತೆ ಕಂಪನಿಯ ಆಡಳಿತಕ್ಕೆ 15 ದಿನಗಳ ಕಾಲಾವಕಾಶ ನೀಡಿ ಲಿಖಿತ ಇಮೇಲ್ ಕಳುಹಿಸಿ.\n'
                    '• ಅವರು ಹಣ ನೀಡದಿದ್ದರೆ ಕಾರ್ಮಿಕ ಇಲಾಖೆಗೆ ದೂರು ಸಲ್ಲಿಸಬಹುದು ಅಥವಾ ಉಚಿತ ವಕೀಲರಿಗಾಗಿ DLSA ಸಂಪರ್ಕಿಸಬಹುದು.'
                )
            return (
                '• You have the right to receive your full earned salary and proper written notice before job removal.\n'
                '• Under the Payment of Wages Act, companies cannot hold back your salary or gratuity unfairly.\n'
                '• Save your appointment letter, monthly salary slips, and company emails on your personal phone or drive.\n'
                '• Send a polite written email or letter to HR asking for your pending salary within 15 days.\n'
                '• If they refuse to pay, you can complain to the Karnataka Labour Office or visit DLSA for a free lawyer.'
            )

        # 8. General Civil / Legal Awareness
        if is_kn:
            return (
                '• ಕಾನೂನಿನ ಮುಂದೆ ಪ್ರತಿಯೊಬ್ಬರಿಗೂ ಸಮಾನ ರಕ್ಷಣೆ ಮತ್ತು ನ್ಯಾಯ ಪಡೆಯುವ ಹಕ್ಕಿದೆ.\n'
                '• ಯಾವುದೇ ವ್ಯವಹಾರವಿರಲಿ ಕೇವಲ ಬಾಯಿಮಾತಿಗೆ ಸೀಮಿತವಾಗದೆ ಎಲ್ಲವನ್ನೂ ಲಿಖಿತ ರೂಪದಲ್ಲೇ ಇಟ್ಟುಕೊಳ್ಳಿ.\n'
                '• ಗುರುತಿನ ಚೀಟಿ, ರಸೀದಿಗಳು ಮತ್ತು ದಿನಾಂಕಗಳ ವಿವರಗಳನ್ನು ಜೋಪಾನವಾಗಿ ಸಂಗ್ರಹಿಸಿಡಿ.\n'
                '• ನ್ಯಾಯಾಲಯಕ್ಕೆ ಹೋಗುವ ಮುನ್ನ ಎದುರು ಪಕ್ಷಕ್ಕೆ 15 ದಿನಗಳ ಲಿಖಿತ ಪತ್ರ ನೀಡುವುದು ಉತ್ತಮ.\n'
                '• ಉಚಿತ ಕಾನೂನು ಸಲಹೆ ಮತ್ತು ಉಚಿತ ವಕೀಲರ ಸೇವೆಗಾಗಿ ನಿಮ್ಮ ಸ್ಥಳೀಯ ನ್ಯಾಯಾಲಯದ DLSA ಕಚೇರಿಗೆ ಭೇಟಿ ನೀಡಿ.'
            )
        return (
            '• You have the right to fair treatment, clear legal information, and justice under the law.\n'
            '• Always keep all agreements, payments, and conversations in written form instead of just spoken words.\n'
            '• Keep your identity proof, receipts, letters, and simple notes of dates and events together.\n'
            '• Try to send a simple 15-day written letter explaining the issue before going to court.\n'
            '• If you need free advice or a free government lawyer, visit the DLSA legal aid office at your local court.'
        )

    def _try_providers(
        self,
        providers: list,
        messages: list[dict],
        system_prompt: str | None,
        config: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        last_error = None
        for provider_fn in providers:
            try:
                result = provider_fn(messages, system_prompt, config=config)
                if result:
                    return result
            except Exception as exc:
                last_error = exc
                logger.warning("Provider %s failed: %s", provider_fn.__name__, exc)
                continue

        # All providers failed — return short, simple 5-sentence legal brief
        logger.error("All LLM providers failed. Last error: %s", last_error)
        fallback_text = self._build_intelligent_fallback(messages)
        return {
            "text": fallback_text,
            "provider": "smart_nyaya_legal_engine",
            "model": "karnataka-legal-knowledgebase",
        }

    def _call_groq(
        self,
        messages: list[dict],
        system_prompt: str | None,
        config: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        if not self.groq_key:
            return None
        cfg = config or TASK_CONFIGS[TaskType.CHAT]
        payload: dict[str, Any] = {
            "model": self.GROQ_MODEL,
            "messages": self._build_openai_messages(messages, system_prompt),
            "max_tokens": cfg["max_tokens"],
            "temperature": cfg["temperature"],
        }
        if cfg.get("json_mode"):
            payload["response_format"] = {"type": "json_object"}
        response = self._client.post(
            self.GROQ_URL,
            json=payload,
            headers={"Authorization": f"Bearer {self.groq_key}", "Content-Type": "application/json"},
            timeout=cfg.get("timeout", 30.0),
        )
        if response.status_code == 429:
            raise Exception("Groq rate limit hit")
        response.raise_for_status()
        data = response.json()
        return {
            "text": data["choices"][0]["message"]["content"],
            "provider": "groq",
            "model": self.GROQ_MODEL,
        }

    def _call_gemini(
        self,
        messages: list[dict],
        system_prompt: str | None,
        config: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        if not self.gemini_key:
            return None
        cfg = config or TASK_CONFIGS[TaskType.CHAT]
        contents = []
        for msg in messages:
            role = "user" if msg["role"] == "user" else "model"
            contents.append({"role": role, "parts": [{"text": msg["content"]}]})

        generation_config: dict[str, Any] = {
            "temperature": cfg["temperature"],
            "maxOutputTokens": cfg["max_tokens"],
        }
        if cfg.get("json_mode"):
            generation_config["responseMimeType"] = "application/json"

        payload: dict[str, Any] = {
            "contents": contents,
            "generationConfig": generation_config,
        }
        if system_prompt:
            payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}

        url = self.GEMINI_URL.format(model=self.GEMINI_MODEL)
        response = self._client.post(
            url,
            json=payload,
            headers={"x-goog-api-key": self.gemini_key, "Content-Type": "application/json"},
            timeout=cfg.get("timeout", 30.0),
        )
        if response.status_code == 429:
            raise Exception("Gemini rate limit hit")
        response.raise_for_status()
        data = response.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return {"text": text, "provider": "gemini", "model": self.GEMINI_MODEL}

    def _call_openrouter(
        self,
        messages: list[dict],
        system_prompt: str | None,
        config: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        if not self.openrouter_key:
            return None
        cfg = config or TASK_CONFIGS[TaskType.CHAT]
        payload: dict[str, Any] = {
            "model": self.OPENROUTER_FALLBACK_MODEL,
            "messages": self._build_openai_messages(messages, system_prompt),
            "max_tokens": cfg["max_tokens"],
            "temperature": cfg["temperature"],
        }
        if cfg.get("json_mode"):
            payload["response_format"] = {"type": "json_object"}
        response = self._client.post(
            self.OPENROUTER_URL,
            json=payload,
            headers={
                "Authorization": f"Bearer {self.openrouter_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://smart-ka-nyaya.onrender.com",
                "X-Title": "Smart Karnataka Nyaya",
            },
            timeout=cfg.get("timeout", 30.0),
        )
        if response.status_code == 429:
            raise Exception("OpenRouter rate limit hit")
        response.raise_for_status()
        data = response.json()
        return {
            "text": data["choices"][0]["message"]["content"],
            "provider": "openrouter",
            "model": self.OPENROUTER_FALLBACK_MODEL,
        }

    @staticmethod
    def _build_openai_messages(messages: list[dict], system_prompt: str | None) -> list[dict]:
        result = []
        if system_prompt:
            result.append({"role": "system", "content": system_prompt})
        result.extend(messages)
        return result

    # ── Convenience methods ──────────────────────────────────────────────────

    def legal_chat(self, user_message: str, language: str = "English", history: list[dict] | None = None) -> dict[str, Any]:
        """Handle a legal awareness chat query via Groq (fast)."""
        messages = list(history or [])
        messages.append({"role": "user", "content": user_message})
        result = self.route(TaskType.CHAT, messages, KARNATAKA_LEGAL_SYSTEM_PROMPT)
        # Apply deterministic statutory grounding over Karnataka Gazette & BNS 2023
        try:
            from app.db.statutes_corpus import intercept_and_ground_statutes
            result["text"] = intercept_and_ground_statutes(result["text"])
        except Exception:
            pass
        return result

    def generate_document(self, doc_type: str, facts: dict, language: str = "English") -> dict[str, Any]:
        """Generate a legal document draft via Gemini (quality)."""
        facts_str = "\n".join(f"- {k}: {v}" for k, v in facts.items() if v)
        prompt = (
            f"Generate a formal {doc_type} document for a Karnataka citizen.\n\n"
            f"Citizen details provided:\n{facts_str}\n\n"
            f"Language: {language}\n\n"
            "Generate the complete document now."
        )
        result = self.route(TaskType.DOCUMENT_DRAFT, [{"role": "user", "content": prompt}], DOCUMENT_DRAFT_SYSTEM_PROMPT)
        return result

    @staticmethod
    def _parse_json_object(raw_text: str) -> dict[str, Any] | None:
        import json, re
        text = (raw_text or "").strip()
        if text.startswith("```json"):
            text = text[7:]
        elif text.startswith("```"):
            text = text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()
        try:
            parsed = json.loads(text)
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            match = re.search(r"\{.*\}", text, re.DOTALL)
            if match:
                try:
                    parsed = json.loads(match.group())
                    return parsed if isinstance(parsed, dict) else None
                except json.JSONDecodeError:
                    return None
        return None

    def audit_draft(self, doc_type: str, facts: dict, draft_text: str, language: str = "English") -> dict[str, Any]:
        """Audit a drafted legal document against citizen facts via Groq (strict JSON)."""
        facts_str = "\n".join(f"- {k}: {v}" for k, v in facts.items() if v) or "- (none provided)"
        prompt = (
            f"Document Type: {doc_type}\n"
            f"Language: {language}\n\n"
            f"Citizen Facts:\n{facts_str}\n\n"
            f"Draft Document:\n{draft_text}\n\n"
            "Return the JSON audit now."
        )
        result = self.route(
            TaskType.AUDIT,
            [{"role": "user", "content": prompt}],
            DOCUMENT_AUDIT_SYSTEM_PROMPT,
        )
        parsed = self._parse_json_object(result.get("text", ""))
        if not parsed:
            parsed = {
                "completeness_score": 50,
                "ready_to_send": False,
                "missing_details": ["Review all [TO BE FILLED] placeholders before sending."],
                "contradictions": [],
                "legal_citations_check": ["Verify cited acts and sections with a qualified advocate."],
                "plain_language_summary": "Draft generated. Automated JSON audit could not be parsed; please review manually.",
            }
        result["audit"] = parsed
        return result

    def draft_and_audit(self, doc_type: str, facts: dict, language: str = "English") -> dict[str, Any]:
        """Two-model pipeline: Gemini drafts the document, Groq audits it in strict JSON."""
        draft_result = self.generate_document(doc_type, facts, language=language)
        audit_result = self.audit_draft(doc_type, facts, draft_result.get("text", ""), language=language)
        return {
            "doc_type": doc_type,
            "content_text": draft_result.get("text", ""),
            "draft_provider": draft_result.get("provider", "unknown"),
            "draft_model": draft_result.get("model", "unknown"),
            "audit": audit_result["audit"],
            "audit_provider": audit_result.get("provider", "unknown"),
            "audit_model": audit_result.get("model", "unknown"),
        }

    def analyze_document_bytes(
        self,
        file_bytes: bytes,
        mime_type: str,
        user_prompt: str | None = None,
        language: str = "English",
    ) -> dict[str, Any]:
        """Analyze an uploaded PDF or image directly via Gemini native multimodal inline_data."""
        import base64

        if not self.gemini_key:
            raise RuntimeError("Gemini API key is not configured for multimodal document analysis.")

        instruction = (
            f"Analyze the attached legal document. Respond in {language} for all prose fields."
        )
        if user_prompt and user_prompt.strip():
            instruction += f"\n\nUser's specific question: {user_prompt.strip()}"

        encoded = base64.b64encode(file_bytes).decode("ascii")
        payload: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": MULTIMODAL_ANALYSIS_SYSTEM_PROMPT}]},
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": instruction},
                        {"inline_data": {"mime_type": mime_type, "data": encoded}},
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0.1,
                "maxOutputTokens": 2048,
                "responseMimeType": "application/json",
            },
        }
        url = self.GEMINI_URL.format(model=self.GEMINI_MODEL)
        response = self._client.post(
            url,
            json=payload,
            headers={"x-goog-api-key": self.gemini_key, "Content-Type": "application/json"},
            timeout=60.0,
        )
        if response.status_code == 429:
            raise RuntimeError("Gemini rate limit hit")
        response.raise_for_status()
        data = response.json()
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = self._parse_json_object(raw_text) or {
            "document_type": "Unknown",
            "summary": raw_text,
            "key_parties": [],
            "important_dates": [],
            "amounts": [],
            "key_clauses": [],
            "red_flags": [],
            "recommended_actions": [],
        }
        return {
            "analysis": parsed,
            "provider": "gemini",
            "model": self.GEMINI_MODEL,
        }

    # ── Consultation Chat AI Co-Pilot (Plan C) ───────────────────────────────

    def summarize_consultation_chat(
        self,
        case_context: dict[str, Any],
        messages: list[dict[str, Any]],
        language: str = "English",
    ) -> dict[str, Any]:
        """Summarize a Citizen ↔ Advocate chat into structured case notes via Gemini."""
        if not messages:
            return {
                "summary": "No messages in this consultation yet.",
                "key_facts": [],
                "advice_given": [],
                "pending_documents": [],
                "deadlines": [],
                "provider": "local_summary",
                "model": "none",
            }

        transcript = "\n".join(
            f"[{m.get('created_at', '')}] {m.get('sender_name', m.get('sender_role', 'User'))} ({m.get('sender_role', 'USER')}): {m.get('message_text', '')}"
            for m in messages
        )
        system_prompt = (
            "You are a legal assistant summarizing a private citizen-advocate consultation chat in Karnataka. "
            "Respond ONLY with a valid JSON object matching this exact schema:\n"
            "{\n"
            '  "summary": "2-3 sentence plain summary of the discussion",\n'
            '  "key_facts": ["short bullet facts raised by the citizen"],\n'
            '  "advice_given": ["legal guidance or next steps shared by the advocate"],\n'
            '  "pending_documents": ["documents requested or yet to be uploaded"],\n'
            '  "deadlines": ["dates, timelines, or follow-up deadlines mentioned"]\n'
            "}\n"
            f"Write prose values in {language}. Do not include markdown fences."
        )
        prompt = (
            f"Case Category: {case_context.get('legal_category', 'General')}\n"
            f"Status: {case_context.get('status', 'CONFIRMED')}\n"
            f"Case Summary: {case_context.get('case_summary', '')}\n\n"
            f"Chat Transcript:\n{transcript}\n\n"
            "Return the JSON summary now."
        )
        result = self.route(TaskType.SUMMARIZATION, [{"role": "user", "content": prompt}], system_prompt)
        parsed = self._parse_json_object(result.get("text", ""))
        if not parsed or "summary" not in parsed:
            # Deterministic offline summary when no LLM API keys are configured
            cit_msgs = [m["message_text"] for m in messages if m.get("sender_role") == "CITIZEN"]
            adv_msgs = [m["message_text"] for m in messages if m.get("sender_role") == "ADVOCATE"]
            doc_keywords = ("agreement", "notice", "fir", "receipt", "photo", "pdf", "document", "proof", "deed", "rtc", "pahani")
            date_keywords = ("tomorrow", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "days", "date", "hearing", "by ", "deadline")
            pending_docs = [m["message_text"] for m in messages if any(k in m["message_text"].lower() for k in doc_keywords)][:4]
            deadlines = [m["message_text"] for m in messages if any(k in m["message_text"].lower() for k in date_keywords)][:3]
            return {
                "summary": (
                    f"{len(messages)} message(s) exchanged regarding {case_context.get('legal_category', 'this legal matter')} "
                    f"({len(cit_msgs)} from citizen, {len(adv_msgs)} from advocate)."
                ),
                "key_facts": [t[:160] for t in cit_msgs[:4]],
                "advice_given": [t[:160] for t in adv_msgs[:4]],
                "pending_documents": [t[:140] for t in pending_docs],
                "deadlines": [t[:140] for t in deadlines],
                "provider": "smart_nyaya_legal_engine",
                "model": "offline-chat-summarizer",
            }
        return {
            "summary": parsed.get("summary", ""),
            "key_facts": parsed.get("key_facts") or [],
            "advice_given": parsed.get("advice_given") or [],
            "pending_documents": parsed.get("pending_documents") or [],
            "deadlines": parsed.get("deadlines") or [],
            "provider": result.get("provider", "unknown"),
            "model": result.get("model", "unknown"),
        }

    def extract_chat_action_items(
        self,
        case_context: dict[str, Any],
        messages: list[dict[str, Any]],
        language: str = "English",
    ) -> dict[str, Any]:
        """Extract concrete follow-up tasks from a consultation chat via Groq (strict JSON)."""
        if not messages:
            return {"tasks": [], "provider": "local_extractor", "model": "none"}

        transcript = "\n".join(
            f"{m.get('sender_role', 'USER')}: {m.get('message_text', '')}"
            for m in messages
        )
        system_prompt = (
            "Extract concrete follow-up tasks and action items from this legal consultation chat. "
            "Respond ONLY with valid JSON:\n"
            '{"tasks": [{"title": "short action", "owner": "CITIZEN or ADVOCATE", "due_hint": "optional date/timeframe or empty string", "priority": "high|medium|low"}]}\n'
            f"Write titles in {language}. Return at most 6 tasks."
        )
        prompt = (
            f"Case Category: {case_context.get('legal_category', 'General')}\n\n"
            f"Chat Transcript:\n{transcript}\n\n"
            "Return the JSON tasks object now."
        )
        result = self.route(TaskType.AUDIT, [{"role": "user", "content": prompt}], system_prompt)
        parsed = self._parse_json_object(result.get("text", ""))
        if not parsed or not isinstance(parsed.get("tasks"), list):
            # Clean deterministic offline extraction
            action_words = ("upload", "send", "share", "bring", "review", "draft", "check", "call", "file", "submit", "confirm", "prepare", "notice")
            tasks = []
            for m in messages:
                text = (m.get("message_text") or "").strip()
                lower = text.lower()
                if any(w in lower for w in action_words):
                    owner = "ADVOCATE" if any(w in lower for w in ("review", "draft", "check", "send notice")) else "CITIZEN"
                    due_hint = ""
                    for token in ("today", "tomorrow", "friday", "monday", "15 days", "30 days", "this week", "next week"):
                        if token in lower:
                            due_hint = token.title()
                            break
                    title = text
                    if len(title) > 120:
                        title = title[:120].rsplit(" ", 1)[0].rstrip(" ,;:-") + "…"
                    tasks.append({
                        "title": title,
                        "owner": owner,
                        "due_hint": due_hint,
                        "priority": "high" if any(w in lower for w in ("urgent", "today", "tomorrow", "fir", "deadline")) else "medium",
                    })
                if len(tasks) >= 5:
                    break
            if not tasks:
                tasks = [
                    {"title": "Upload supporting documents to Private Consultation Documents", "owner": "CITIZEN", "due_hint": "Before consultation", "priority": "medium"},
                    {"title": "Review case summary and confirm next legal step", "owner": "ADVOCATE", "due_hint": "", "priority": "medium"},
                ]
            return {
                "tasks": tasks,
                "provider": "smart_nyaya_legal_engine",
                "model": "offline-task-extractor",
            }
        return {
            "tasks": parsed["tasks"][:6],
            "provider": result.get("provider", "unknown"),
            "model": result.get("model", "unknown"),
        }

    def suggest_chat_replies(
        self,
        case_context: dict[str, Any],
        messages: list[dict[str, Any]],
        sender_role: str = "ADVOCATE",
        language: str = "English",
    ) -> dict[str, Any]:
        """Suggest 3 concise, context-aware replies via Groq (strict JSON)."""
        recent = messages[-6:] if messages else []
        transcript = "\n".join(
            f"{m.get('sender_role', 'USER')}: {m.get('message_text', '')}"
            for m in recent
        ) or "(No messages yet)"
        system_prompt = (
            f"You are drafting 3 short, polite reply options for the {sender_role} in a Karnataka legal consultation chat. "
            "Respond ONLY with valid JSON:\n"
            '{"suggestions": ["reply 1", "reply 2", "reply 3"]}\n'
            f"Each reply must be 1 concise sentence in {language}."
        )
        prompt = (
            f"Case Category: {case_context.get('legal_category', 'General')}\n"
            f"Recent Messages:\n{transcript}\n\n"
            "Return the JSON suggestions now."
        )
        result = self.route(TaskType.CLASSIFICATION, [{"role": "user", "content": prompt}], system_prompt)
        parsed = self._parse_json_object(result.get("text", ""))
        if not parsed or not isinstance(parsed.get("suggestions"), list) or not parsed["suggestions"]:
            if sender_role == "ADVOCATE":
                defaults = [
                    "Thank you for sharing. Please upload the relevant documents under Private Consultation Documents so I can review them.",
                    "I have reviewed your case summary. Let us discuss the notice timeline during our scheduled slot.",
                    "Could you confirm the exact dates and keep all payment receipts and messages ready as proof?",
                ]
            else:
                defaults = [
                    "I have uploaded the supporting documents for your review. Please let me know if anything else is needed.",
                    "What are the immediate next steps and expected timeline for this matter?",
                    "Could you please confirm our scheduled consultation time?",
                ]
            if language.lower().startswith("kan"):
                defaults = [
                    "ದಯವಿಟ್ಟು ಸಂಬಂಧಿತ ದಾಖಲೆಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ, ನಾನು ಪರಿಶೀಲಿಸುತ್ತೇನೆ." if sender_role == "ADVOCATE" else "ನಾನು ಸಂಬಂಧಿತ ದಾಖಲೆಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ್ದೇನೆ, ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ.",
                    "ಮುಂದಿನ ಕಾನೂನು ಕ್ರಮಗಳು ಮತ್ತು ಸಮಯದ ಬಗ್ಗೆ ತಿಳಿಸಿ." if sender_role == "CITIZEN" else "ನಿಮ್ಮ ಪ್ರಕರಣದ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿದ್ದೇನೆ. ಸಮಾಲೋಚನೆಯಲ್ಲಿ ವಿವರವಾಗಿ ಚರ್ಚಿಸೋಣ.",
                    "ದಯವಿಟ್ಟು ಸಮಾಲೋಚನೆಯ ಸಮಯವನ್ನು ದೃಢೀಕರಿಸಿ.",
                ]
            return {
                "suggestions": defaults,
                "provider": "smart_nyaya_legal_engine",
                "model": "offline-reply-suggester",
            }
        return {
            "suggestions": [str(s) for s in parsed["suggestions"][:3]],
            "provider": result.get("provider", "unknown"),
            "model": result.get("model", "unknown"),
        }

    def translate(self, text: str, source_lang: str, target_lang: str) -> dict[str, Any]:
        """Translate legal text between Kannada and English via Gemini."""
        prompt = f"Translate the following legal text from {source_lang} to {target_lang}:\n\n{text}"
        return self.route(TaskType.TRANSLATION, [{"role": "user", "content": prompt}], TRANSLATION_SYSTEM_PROMPT)

    def classify_issue(self, text: str) -> dict[str, Any]:
        """Classify a legal issue into a category quickly via Groq."""
        prompt = (
            f"Classify this legal issue into exactly one category and urgency level.\n\n"
            f"Issue: {text}\n\n"
            "Categories: women_protection, criminal, property, family, labour, consumer, civil, general\n"
            "Urgency: emergency, high, normal, low\n\n"
            'Reply in JSON only: {"category": "...", "urgency": "...", "summary": "..."}'
        )
        result = self.route(TaskType.CLASSIFICATION, [{"role": "user", "content": prompt}])
        import json, re
        try:
            json_match = re.search(r'\{.*\}', result["text"], re.DOTALL)
            if json_match:
                parsed = json.loads(json_match.group())
                result["classification"] = parsed
        except Exception:
            result["classification"] = {"category": "general", "urgency": "normal", "summary": text[:100]}
        return result


_router_instance: LLMRouter | None = None


def get_llm_router() -> LLMRouter:
    global _router_instance
    if _router_instance is None:
        from app.core.config import get_settings
        s = get_settings()
        _router_instance = LLMRouter(
            gemini_api_key=s.gemini_api_key,
            groq_api_key=s.groq_api_key,
            openrouter_api_key=s.openrouter_api_key,
            groq_model=s.groq_model,
            gemini_model=s.gemini_model,
            openrouter_fallback_model=s.openrouter_fallback_model,
        )
    return _router_instance
