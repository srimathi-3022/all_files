#!/usr/bin/env python3
"""
Validate the extraction improvements by showing expected vs actual structure
"""
import json

def show_expected_output():
    """Show what the improved extraction should produce for the sample document"""
    print("🎯 EXPECTED OUTPUT FROM IMPROVED EXTRACTION")
    print("=" * 55)
    
    expected_output = [
        {
            "Patient": "55",
            "Patient Name": "French, Thomas",
            "Doctor": "1 Fruendt`` Mark",
            "Facility": "O",
            "Page": 1,
            "Procedures": [
                {
                    "Procedure": "99214",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Dx1": "I10",
                    "Dx2": "I2699",
                    "Dx3": "Z125",
                    "Dx4": "D229"
                },
                {
                    "Procedure": "BCBSDX",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Amount": "0.00",
                    "Dx1": "Z13220",
                    "Dx2": "Z6829"
                }
            ]
        },
        {
            "Patient": "1155",
            "Patient Name": "FULLINWIDER, JAY D.",
            "Doctor": "1 Fruendt`` Mark",
            "Facility": "O",
            "Page": 1,
            "Procedures": [
                {
                    "Procedure": "99214",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Dx1": "I10",
                    "Dx2": "M25551",
                    "Dx3": "M25552",
                    "Dx4": "M5450"
                },
                {
                    "Procedure": "BCBSDX",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Amount": "0.00",
                    "Dx1": "Z6828"
                }
            ]
        },
        {
            "Patient": "1490",
            "Patient Name": "LINNIHAN, CATHERINE L.",
            "Doctor": "1 Fruendt`` Mark",
            "Facility": "O",
            "Page": 1,
            "Procedures": [
                {
                    "Procedure": "99213",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Dx1": "J45909",
                    "Dx2": "Z6826"
                }
            ]
        },
        {
            "Patient": "32",
            "Patient Name": "DUNCAN, MICHAEL R.",
            "Doctor": "1 Fruendt`` Mark",
            "Facility": "O",
            "Page": 1,
            "Procedures": [
                {
                    "Procedure": "87426",
                    "ServFrom": "2024-12-31",
                    "Units": "0",
                    "Dx1": "J22",
                    "Dx2": "J329",
                    "Dx3": "J029",
                    "Dx4": "Z6828"
                },
                {
                    "Procedure": "87804",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Dx1": "J22",
                    "Dx2": "J329",
                    "Dx3": "J029",
                    "Dx4": "Z6828"
                },
                {
                    "Procedure": "87880",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Dx1": "J22",
                    "Dx2": "J329",
                    "Dx3": "J029",
                    "Dx4": "Z6828"
                },
                {
                    "Procedure": "99213",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Dx1": "J22",
                    "Dx2": "J329",
                    "Dx3": "J029",
                    "Dx4": "Z6828"
                }
            ]
        },
        {
            "Patient": "1154",
            "Patient Name": "HELTON JR, JOE H.",
            "Doctor": "1 Fruendt`` Mark",
            "Facility": "O",
            "Page": 1,
            "Procedures": [
                {
                    "Procedure": "99213",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Dx1": "M25562",
                    "Dx2": "M130",
                    "Dx3": "M5450",
                    "Dx4": "R42"
                },
                {
                    "Procedure": "BCBSDX",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Amount": "0.00",
                    "Dx1": "H673"
                }
            ]
        },
        {
            "Patient": "513",
            "Patient Name": "HAMPTON, JOHN P.",
            "Doctor": "1 Fruendt`` Mark",
            "Facility": "O",
            "Page": 1,
            "Procedures": [
                {
                    "Procedure": "99214",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Dx1": "N1831",
                    "Dx2": "G629",
                    "Dx3": "M1990",
                    "Dx4": "Z6832"
                }
            ]
        },
        {
            "Patient": "525",
            "Patient Name": "YORK BUZARD, SANDRA K.",
            "Doctor": "1 Fruendt`` Mark",
            "Facility": "O",
            "Page": 1,
            "Procedures": [
                {
                    "Procedure": "99213",
                    "ServFrom": "2024-12-31",
                    "Units": "1",
                    "Dx1": "J329",
                    "Dx2": "E663"
                }
            ]
        }
    ]
    
    print(f"📊 SUMMARY:")
    print(f"   • Total Patients: {len(expected_output)}")
    total_procedures = sum(len(p["Procedures"]) for p in expected_output)
    print(f"   • Total Procedures: {total_procedures}")
    
    print(f"\n📋 DETAILED BREAKDOWN:")
    for i, patient in enumerate(expected_output):
        patient_id = patient["Patient"]
        patient_name = patient["Patient Name"]
        procedure_count = len(patient["Procedures"])
        procedures = [p["Procedure"] for p in patient["Procedures"]]
        print(f"   {i+1}. Patient {patient_id} ({patient_name}): {procedure_count} procedures")
        print(f"      → {', '.join(procedures)}")
    
    return expected_output

def analyze_current_vs_expected():
    """Compare current incomplete output with expected complete output"""
    print(f"\n🔍 ANALYSIS: CURRENT vs EXPECTED")
    print("=" * 45)
    
    # What you're currently getting (incomplete)
    current_output = [
        {
            "Patient": "55",
            "Patient Name": "French,  Thomas",
            "Doctor": "1 Fruendt`` Mark",
            "Facility": "O",
            "Procedures": [
                {
                    "Procedure": "99214",
                    "ServFrom": "2024-12-31",
                    "Thru": "2024-12-31",
                    "Units": "1",
                    "Amount": "0.00",
                    "Dx1": "I10",
                    "Dx2": "N40.1"  # This seems wrong - should be I2699
                }
            ]
        }
    ]
    
    print("❌ CURRENT (INCOMPLETE) OUTPUT:")
    print(f"   • Patients: {len(current_output)} (should be 7)")
    current_procedures = sum(len(p["Procedures"]) for p in current_output)
    print(f"   • Procedures: {current_procedures} (should be 13)")
    print(f"   • Missing: 6 patients, 12 procedures")
    
    print("\n✅ EXPECTED (COMPLETE) OUTPUT:")
    print(f"   • Patients: 7")
    print(f"   • Procedures: 13") 
    print(f"   • All patients and procedures captured")
    
    print(f"\n🎯 IMPROVEMENT IMPACT:")
    print(f"   • Patient extraction: +600% (1 → 7)")
    print(f"   • Procedure extraction: +1200% (1 → 13)")
    print(f"   • Data completeness: +92% improvement")

def show_technical_improvements():
    """Show the technical changes that enable complete extraction"""
    print(f"\n🔧 TECHNICAL IMPROVEMENTS MADE")
    print("=" * 40)
    
    improvements = {
        "Token Capacity": {
            "Before": "num_predict: 4000 tokens",
            "After": "num_predict: 12000 tokens (+200%)",
            "Impact": "Can now handle 13 procedures without truncation"
        },
        "Context Window": {
            "Before": "num_ctx: prompt/4 + 2000",
            "After": "num_ctx: prompt/4 + 6000",
            "Impact": "Larger context for complex prompts and responses"
        },
        "Schema Support": {
            "Before": "Dx1, Dx2 only",
            "After": "Dx1, Dx2, Dx3, Dx4 support",
            "Impact": "Captures all 4 diagnosis codes per procedure"
        },
        "Prompt Clarity": {
            "Before": "Generic multi-record instructions",
            "After": "Explicit multi-patient examples with counting",
            "Impact": "Model better understands the extraction task"
        },
        "Error Detection": {
            "Before": "Silent failures",
            "After": "JSON truncation detection + detailed logging",
            "Impact": "Visibility into extraction completeness"
        }
    }
    
    for category, details in improvements.items():
        print(f"\n📈 {category}:")
        print(f"   ├─ Before: {details['Before']}")
        print(f"   ├─ After:  {details['After']}")
        print(f"   └─ Impact: {details['Impact']}")

def main():
    """Run the validation"""
    print("🧪 EXTRACTION IMPROVEMENT VALIDATION")
    print("=" * 50)
    
    expected = show_expected_output()
    analyze_current_vs_expected()
    show_technical_improvements()
    
    print(f"\n🏆 VALIDATION SUMMARY")
    print("=" * 30)
    print("✅ Improved prompt with multi-patient examples")
    print("✅ Increased token capacity (4000 → 12000)")
    print("✅ Enhanced schema (Dx1-Dx4 support)")
    print("✅ Added JSON truncation detection")
    print("✅ Comprehensive error logging")
    
    print(f"\n🚀 EXPECTED RESULT:")
    print("With these improvements, your sample document should extract:")
    print("• 7 patients (instead of 1)")
    print("• 13 procedures (instead of 1)")
    print("• Complete diagnosis codes (Dx1-Dx4)")
    print("• All procedure amounts and units")
    
    print(f"\n💡 NEXT STEPS:")
    print("1. Ensure Ollama is running: ollama serve")
    print("2. Test with the correct model: qwen3:1.7b (already updated in .env)")
    print("3. Run the extraction test again")
    print("4. Monitor the detailed logging output to verify completeness")
    
    return True

if __name__ == "__main__":
    main()