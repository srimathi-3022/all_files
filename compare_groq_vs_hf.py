import asyncio
import time
import json
from app.config import get_settings
from app.pipeline.extraction import _call_groq, _call_huggingface, CHARGE_SYSTEM_PROMPT, _parse_json_safe

SAMPLE_OCR_TEXT = """Patient: 55 French, Thomas
Doctor: 1 Fruendt`` Mark
Facility: O
Refer Dr:
Procedure ServFrom Thru Units Amount Dx1 Dx2 Dx3 Dx4
99214 2024-12-31 1 I10 I2699 Z125 D229
BCBSDX 2024-12-31 1 0.00 Z13220 Z6829

Patient: 1155 FULLINWIDER, JAY D.
Doctor: 1 Fruendt`` Mark
Facility: O
Refer Dr:
Procedure ServFrom Thru Units Amount Dx1 Dx2 Dx3 Dx4
99214 2024-12-31 1 I10 M25551 M25552 M5450
BCBSDX 2024-12-31 1 0.00 Z6828"""

async def benchmark_groq():
    settings = get_settings()
    print(f"\nRunning Benchmark: GROQ ({settings.GROQ_MODEL_NAME})...")
    start = time.time()
    try:
        raw = await _call_groq(CHARGE_SYSTEM_PROMPT, f"DOCUMENT TYPE: charge_posting\n\nTEXT:\n{SAMPLE_OCR_TEXT}")
        elapsed = time.time() - start
        parsed = _parse_json_safe(raw)
        patients = parsed.get("patients", []) if isinstance(parsed, dict) else []
        return {
            "provider": "Groq",
            "model": settings.GROQ_MODEL_NAME,
            "status": "SUCCESS",
            "time_seconds": round(elapsed, 2),
            "patients_extracted": len(patients),
            "sample_patient": patients[0].get("Patient Name") if patients else None
        }
    except Exception as e:
        return {
            "provider": "Groq",
            "model": settings.GROQ_MODEL_NAME,
            "status": f"ERROR: {str(e)}",
            "time_seconds": round(time.time() - start, 2),
            "patients_extracted": 0
        }

async def benchmark_hf():
    settings = get_settings()
    print(f"\nRunning Benchmark: HUGGING FACE ({settings.HF_MODEL_NAME})...")
    start = time.time()
    try:
        raw = await _call_huggingface(CHARGE_SYSTEM_PROMPT, f"DOCUMENT TYPE: charge_posting\n\nTEXT:\n{SAMPLE_OCR_TEXT}")
        elapsed = time.time() - start
        parsed = _parse_json_safe(raw)
        patients = parsed.get("patients", []) if isinstance(parsed, dict) else []
        return {
            "provider": "Hugging Face",
            "model": settings.HF_MODEL_NAME,
            "status": "SUCCESS",
            "time_seconds": round(elapsed, 2),
            "patients_extracted": len(patients),
            "sample_patient": patients[0].get("Patient Name") if patients else None
        }
    except Exception as e:
        return {
            "provider": "Hugging Face",
            "model": settings.HF_MODEL_NAME,
            "status": f"ERROR: {str(e)}",
            "time_seconds": round(time.time() - start, 2),
            "patients_extracted": 0
        }

async def main():
    print("=" * 60)
    print("LLM PROVIDER COMPARISON BENCHMARK (Groq vs Hugging Face)")
    print("=" * 60)
    
    groq_res = await benchmark_groq()
    hf_res = await benchmark_hf()
    
    print("\n" + "=" * 60)
    print("SUMMARY RESULTS TABLE")
    print("=" * 60)
    print(f"{'Provider':<15} | {'Model':<28} | {'Latency':<8} | {'Status':<10} | {'Extracted Patients'}")
    print("-" * 75)
    for r in [groq_res, hf_res]:
        print(f"{r['provider']:<15} | {r['model']:<28} | {r['time_seconds']}s{'':<3} | {r['status']:<10} | {r['patients_extracted']} patients")
    print("-" * 75)

if __name__ == "__main__":
    asyncio.run(main())
