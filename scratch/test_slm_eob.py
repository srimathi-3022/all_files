import asyncio
from app.pipeline.extraction import _call_slm, _parse_json_safe

eob_prompt = """You are an expert medical billing data extractor specializing in EOB and Remittance Advice documents.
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
          "Procedure": "99213-25",
          "ServFrom": "YYYY-MM-DD",
          "Thru": "",
          "Units": "1",
          "Amount": "90.00",
          "Dx1": "I10",
          "Dx2": "",
          "Dx3": "",
          "Dx4": "",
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
          "PROCEDURE CODE": "99213-25",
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

sample_eob = """
PAYROLL DATE: 2025-01-09
CHECK NUMBER: 216033006107819
EDIT DATE:    2025-01-09
PAGE:         1

CLAIM NUMBER   PATIENT           ORIGINAL CONTRACT     PATIENT CONTROL NUMBER

093667016    HUMPHRIES, BENJAMIN  EDU840518578    PPA867009740    000005090011
122324 122324 11      99213-25     90.00          0.00    45          38.09         23      21.91      30.00
122324 122324 11      J1100-72      6.00          0.00    45           5.56         23       0.44       0.00
122324 122324 11      96372        76.00          0.00    45          37.78         23      30.22       0.00
122324 122324 11      J0696-72      6.00          0.00    45           4.24         23       1.76       0.00
CLAIM TOTALS                      178.00          0.00                85.67                 62.33      30.00
"""

async def main():
    print("SENDING REMITTANCE ADVICE TO HUGGINGFACE SLM MODEL...")
    raw = await _call_slm(eob_prompt, f"TEXT:\n{sample_eob}")
    print("RAW RESPONSE FROM SLM:")
    print(raw[:600])
    parsed = _parse_json_safe(raw)
    print("\nPARSED EOB SLM JSON:")
    print("Payer Info:", parsed.get("payer_info"))
    print("Claims Count:", len(parsed.get("claims", [])))
    if parsed.get("claims"):
        c = parsed["claims"][0]
        print("  Patient Name:", c.get("Patient Name"), "| Claim #:", c.get("CLAIM NUMBER"))
        print("  Procedures:", len(c.get("Procedures", [])), "| Details:", len(c.get("DETAILS", [])))

if __name__ == "__main__":
    asyncio.run(main())
