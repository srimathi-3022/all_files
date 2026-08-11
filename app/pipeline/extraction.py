import json
import re
import httpx
from app.config import get_settings

# ─────────────────────────────────────────────────────────────────
# Hugging Face SLM API helper (Small Language Model endpoint)
# ─────────────────────────────────────────────────────────────────

# HF_BASE_URL = "https://api-inference.huggingface.co/models/Qwen/Qwen2.5-Coder-7B-Instruct/v1/chat/completions"
HF_BASE_URL = "https://router.huggingface.co/v1/chat/completions"

async def _call_huggingface(system_prompt: str, user_content: str) -> str:
    settings = get_settings()
    headers = {
        "Authorization": f"Bearer {settings.HF_TOKEN}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.HF_MODEL_NAME,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user",   "content": user_content},
        ],
        "temperature": 0.1,
        "max_tokens": 4000,
    }
    async with httpx.AsyncClient(timeout=120.0) as client:
        try:
            response = await client.post(HF_BASE_URL, headers=headers, json=payload)
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"]
        except httpx.HTTPStatusError as err:
            print(f"Hugging Face SLM API Error Status {err.response.status_code}: {err.response.text}")
            raise err

async def _call_slm(system_prompt: str, user_content: str) -> str:
    """Dispatches request to Hugging Face SLM (Small Language Model)."""
    if len(user_content) > 12000:
        print(f"Warning: Truncating user_content from {len(user_content)} to 12000 characters for SLM call.")
        user_content = user_content[:12000]
    return await _call_huggingface(system_prompt, user_content)

# Alias for backwards compatibility
_call_llm = _call_slm


def _parse_json_safe(raw: str):
    """Strip markdown fences and parse JSON. Returns parsed object or None."""
    clean = raw.replace("```json", "").replace("```", "").strip()
    try:
        return json.loads(clean)
    except (ValueError, json.JSONDecodeError) as e:
        print(f"JSON parse error: {e} | raw[:200]: {clean[:200]}")
        return None


# ─────────────────────────────────────────────────────────────────
# Charge Posting Extraction  (Superbills, Encounter forms, etc.)
# ─────────────────────────────────────────────────────────────────

CHARGE_SYSTEM_PROMPT = """You are an expert medical billing data extractor specializing in charge capture documents.
Your ONLY job is to extract structured patient charge data from raw OCR text into valid JSON.

Return ONLY a JSON object with a single top-level key: "patients" (array of patient objects):
{
  "patients": [
    {
      "Patient": "12345",
      "Patient Name": "LASTNAME, FIRSTNAME",
      "Doctor": "Doctor Name",
      "Facility": "",
      "Refer Dr": "",
      "Page": 1,
      "Procedures": [
        {
          "Procedure": "81002",
          "ServFrom": "YYYY-MM-DD",
          "Thru": "",
          "Units": "1",
          "Amount": "",
          "Dx1": "I10",
          "Dx2": "Z23"
        }
      ]
    }
  ]
}

CORE RULES:
- You are an AI assistant; DO NOT hallucinate or make up data. If a value is not present in the document text, return empty strings "" for string fields and empty arrays [] for array fields. Never invent medical details. The important thing is that you have to extract a atleast a single detail from each page

- Extract EVERY SINGLE PATIENT. Do NOT stop early or drop any patient.
- IMPORTANT: Even if a patient on this page has NO procedures listed (e.g. just a header on page 1), you MUST still extract their demographics (Patient Name, Patient ID, Doctor, etc.) and return an empty array for Procedures: "Procedures": []. This is critical for multi-page documents!
- Extract ALL child CPT/HCPCS procedure codes (e.g., 81002, 85025, 96372, 87811, 3288F, J0702, 80061QW, 90662).
- Populate Dx1, Dx2, etc,... with ICD-10 diagnosis codes (e.g. I10, Z00.00, Z79.899, R05.9). And use DX1 to Dx12 Based on the requirements.
- Exclude ONLY patient header-line E/M codes (e.g., G0439 on the patient summary line).
- Leave genuinely absent fields as empty string "". Do NOT hallucinate.
- Return ONLY raw valid JSON."""


# ─────────────────────────────────────────────────────────────────
# 1. Charge Posting Extraction (Superbills, Encounter forms, etc.)
# ─────────────────────────────────────────────────────────────────

async def extract_charge_data(document_type: str, text: str, page_number: int = 1) -> list:
    """Extract charge posting data using active SLM model (Hugging Face Qwen2.5). Returns list of patient dicts."""
    try:
        raw = await _call_slm(
            system_prompt=CHARGE_SYSTEM_PROMPT,
            user_content=f"DOCUMENT TYPE: {document_type}\n\nTEXT:\n{text}",
        )
        parsed = _parse_json_safe(raw)
        if parsed is not None:
            if isinstance(parsed, dict):
                patients = parsed.get("patients", parsed.get("claims", []))
                if isinstance(patients, list):
                    patients = [p for p in patients if isinstance(p, dict)]
                else:
                    patients = [parsed]
            elif isinstance(parsed, list):
                patients = [p for p in parsed if isinstance(p, dict)]
            else:
                patients = []
            
            # Basic page number stamping
            for p in patients:
                p["Page"] = page_number
                p["page_number"] = page_number

            return patients
    except Exception as e:
        import traceback
        print(f"SLM Charge Extraction Error: {e}")
        traceback.print_exc()
        # Fallback removed per user request
    
    return []

# ─────────────────────────────────────────────────────────────────
# 2. Payment / EOB / Remittance Extraction
# ─────────────────────────────────────────────────────────────────

EOB_SYSTEM_PROMPT = """You are an expert medical billing data extractor specializing in EOB and Remittance Advice documents.
Your ONLY job is to extract structured payment and claim data from raw OCR text into valid JSON.

Return ONLY a valid JSON object matching this schema:
{
  "payer_info": {
    "payer name": "Payer Name e.g. BCBS OF ALABAMA",
    "DATE": "YYYY-MM-DD",
    "CHECK/EFT #": "Check or EFT Number",
    "PROVIDER #": "Provider NPI or ID"
  },
  "claims": [
    {
      "Patient": "Patient ID or Account # or Claim Number",
      "Patient Name": "LASTNAME, FIRSTNAME",
      "Doctor": "Doctor Name or Practice Name",
      "Facility": "",
      "CLAIM NUMBER": "Claim Number e.g. 093667016",
      "PATIENT": "LASTNAME, FIRSTNAME",
      "PATIENT CONTROL NUMBER": "Account or Control Number e.g. 000005090011",
      "Procedures": [
        {
          "Procedure": "99213",
          "ServFrom": "YYYY-MM-DD",
          "Thru": "",
          "Units": "1",
          "Amount": "90.00",
          "Payment": "30.00",
          "WriteOff": "38.09",
          "Responsibility": "0.00"
        }
      ],
      "DETAILS": [
        {
          "FROM": "YYYY-MM-DD",
          "THRU": "",
          "POT": "11",
          "PROCEDURE CODE": "99213",
          "CHARGES": "90.00",
          "PATIENT CODES": "",
          "RESPONSIBILITY AMT": "0.00",
          "CONTRACTUAL CODES": "45",
          "WRITE OFF AMOUNT": "38.09",
          "OTHER CODES": "23",
          "ADJUSTMENTS AMOUNTS": "21.91",
          "PAYMENTS": "30.00"
        }
      ],
      "CLAIM TOTALS": {
        "TOTAL CHARGES": "178.00",
        "TOTAL RESPONSIBILITY AMT": "0.00",
        "TOTAL WRITE OFF AMOUNT": "85.67",
        "TOTAL PAYMENT": "30.00"
      }
    }
  ]
}
Return ONLY valid raw JSON."""

async def extract_payment_data(text: str) -> dict:
    """Extract payment / EOB / remittance data using active SLM model (Hugging Face Qwen2.5). Returns dict."""
    try:
        raw = await _call_slm(
            system_prompt=EOB_SYSTEM_PROMPT,
            user_content=f"TEXT:\n{text}",
        )
        parsed = _parse_json_safe(raw)
        if isinstance(parsed, dict) and parsed.get("claims"):
            return parsed
    except Exception as e:
        import traceback
        print(f"SLM Payment Extraction Error: {e}")
        traceback.print_exc()
        # Fallback removed per user request
    
    return {}

# Alias for backward compatibility if needed in routes
extract_eob_data = extract_payment_data
extract_copay_log = extract_payment_data


# ─────────────────────────────────────────────────────────────────
# 3. Unknown / Generic Document Extraction
# ─────────────────────────────────────────────────────────────────

UNKNOWN_SYSTEM_PROMPT = """You are an expert medical billing data extractor for unknown documents.
Extract ALL patient and procedure charge data into valid JSON with top-level key "extracted_data":
{
  "extracted_data": [
    {
      "Patient Name": "LASTNAME, FIRSTNAME",
      "Patient ID": "12345",
      "Doctor": "Doctor Name",
      "Facility": "",
      "Insurance": "",
      "Claim Number": "",
      "Service Date": "YYYY-MM-DD",
      "Procedures": [
        {
          "Procedure": "81002",
          "ServFrom": "YYYY-MM-DD",
          "Thru": "",
          "Units": "1",
          "Amount": "",
          "Dx1": "I10",
          "Dx2": "",
          "Dx3": "",
          "Dx4": "",
          "Payment": "",
          "Adjustment": ""
        }
      ],
      "page_number": 1
    }
  ]
}
Return ONLY valid raw JSON."""

async def extract_unknown_data(text: str, page_number: int = 1) -> dict:
    """Extract generic medical data from unknown document types using active SLM model (Hugging Face Qwen2.5)."""
    try:
        raw = await _call_slm(
            system_prompt=UNKNOWN_SYSTEM_PROMPT,
            user_content=f"TEXT:\n{text}",
        )
        parsed = _parse_json_safe(raw)
        if isinstance(parsed, dict) and parsed.get("extracted_data"):
            # Stamp accurate page number
            for p in parsed["extracted_data"]:
                p["page_number"] = page_number
            return parsed
        if isinstance(parsed, list) and len(parsed) > 0:
            for p in parsed:
                p["page_number"] = page_number
            return {"extracted_data": parsed}
    except Exception as e:
        import traceback
        print(f"SLM Unknown Extraction Error: {e}")
        traceback.print_exc()
        # Fallback removed per user request
    
    return {"extracted_data": []}
