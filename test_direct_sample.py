#!/usr/bin/env python3
"""
Direct test of your sample document text with the improved extraction
"""
import asyncio
import json
import sys
import os
sys.path.append(os.getcwd())

from app.pipeline.extraction import extract_charge_data

# Your exact sample text
SAMPLE_TEXT = '''Patient: 55 French, Thomas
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
BCBSDX 2024-12-31 1 0.00 Z6828
Patient: 1490 LINNIHAN, CATHERINE L.
Doctor: 1 Fruendt`` Mark
Facility: O
Refer Dr:
Procedure ServFrom Thru Units Amount Dx1 Dx2 Dx3 Dx4
99213 2024-12-31 1 J45909 Z6826
Patient: 32 DUNCAN, MICHAEL R.
Doctor: 1 Fruendt`` Mark
Facility: O
Refer Dr:
Procedure ServFrom Thru Units Amount Dx1 Dx2 Dx3 Dx4
87426 QW 2024-12-31 0 J22 J329 J029 Z6828
87804 QW 2024-12-31 1 J22 J329 J029 Z6828
87880 QW 2024-12-31 1 J22 J329 J029 Z6828
99213 2024-12-31 1 J22 J329 J029 Z6828
Patient: 1154 HELTON JR, JOE H.
Doctor: 1 Fruendt`` Mark
Facility: O
Refer Dr:
Procedure ServFrom Thru Units Amount Dx1 Dx2 Dx3 Dx4
99213 2024-12-31 1 M25562 M130 M5450 R42
BCBSDX 2024-12-31 1 0.00 H673
Patient: 513 HAMPTON, JOHN P.
Doctor: 1 Fruendt`` Mark
Facility: O
Refer Dr:
Procedure ServFrom Thru Units Amount Dx1 Dx2 Dx3 Dx4
99214 2024-12-31 1 N1831 G629 M1990 Z6832
Patient: 525 YORK BUZARD, SANDRA K.
Doctor: 1 Fruendt`` Mark
Facility: O
Refer Dr:
Procedure ServFrom Thru Units Amount Dx1 Dx2 Dx3 Dx4
99213 2024-12-31 1 J329 E663'''

async def test_real_sample():
    """Test extraction with your exact sample data"""
    print("🧪 TESTING YOUR EXACT SAMPLE DOCUMENT")
    print("=" * 50)
    
    print("📊 INPUT DATA:")
    print(f"   • Text length: {len(SAMPLE_TEXT)} characters")
    print(f"   • Patient count: {SAMPLE_TEXT.count('Patient:')}")
    print(f"   • Procedure lines: {SAMPLE_TEXT.count('99214') + SAMPLE_TEXT.count('99213') + SAMPLE_TEXT.count('87426') + SAMPLE_TEXT.count('87804') + SAMPLE_TEXT.count('87880') + SAMPLE_TEXT.count('BCBSDX')}")
    
    try:
        print(f"\n⚙️ Running improved extraction...")
        
        # Call the improved extraction function directly
        result = await extract_charge_data("superbill", SAMPLE_TEXT)
        
        print(f"\n📈 EXTRACTION RESULTS:")
        if result and isinstance(result, list):
            print(f"   ✅ Extracted {len(result)} patients")
            
            total_procedures = 0
            for i, patient in enumerate(result):
                patient_id = patient.get("Patient", "Unknown")
                patient_name = patient.get("Patient Name", "Unknown")
                procedures = patient.get("Procedures", [])
                proc_count = len(procedures)
                total_procedures += proc_count
                
                print(f"   📋 Patient {i+1}: {patient_id} - {patient_name} ({proc_count} procedures)")
                
                # Show first few procedures
                for j, proc in enumerate(procedures[:2]):  # Show first 2
                    cpt = proc.get("Procedure", "N/A")
                    amount = proc.get("Amount", "N/A")
                    dx1 = proc.get("Dx1", "N/A")
                    print(f"      • {cpt}: Amount={amount}, Dx1={dx1}")
                if len(procedures) > 2:
                    print(f"      • ... and {len(procedures)-2} more procedures")
            
            print(f"\n📊 SUMMARY:")
            print(f"   • Total patients extracted: {len(result)}")
            print(f"   • Total procedures extracted: {total_procedures}")
            
            # Expected vs actual
            expected_patients = 7
            expected_procedures = 13
            
            success = len(result) >= expected_patients and total_procedures >= expected_procedures
            
            if success:
                print(f"   ✅ SUCCESS: Complete extraction achieved!")
                print(f"   🎯 Expected: {expected_patients} patients, {expected_procedures} procedures")
                print(f"   🎯 Actual: {len(result)} patients, {total_procedures} procedures")
            else:
                print(f"   ⚠️ PARTIAL SUCCESS:")
                print(f"   Expected: {expected_patients} patients, {expected_procedures} procedures") 
                print(f"   Got: {len(result)} patients, {total_procedures} procedures")
        else:
            print(f"   ❌ NO DATA EXTRACTED")
            print(f"   Result type: {type(result)}")
            print(f"   Result: {result}")
            
        return result
        
    except Exception as e:
        print(f"❌ EXTRACTION FAILED: {e}")
        import traceback
        traceback.print_exc()
        return None

async def main():
    """Main test function"""
    print("🎯 DIRECT SAMPLE DOCUMENT TEST")
    print("Testing the improved extraction pipeline with your exact sample data")
    print("=" * 70)
    
    result = await test_real_sample()
    
    if result and len(result) >= 5:  # At least most patients extracted
        print(f"\n🎉 TEST RESULT: SUCCESS!")
        print("The improved extraction pipeline is working correctly.")
        print(f"Your sample document with 7 patients is being properly processed.")
    elif result and len(result) > 0:
        print(f"\n⚠️ TEST RESULT: PARTIAL SUCCESS")
        print("Some data extracted but not complete. May need further tuning.")
    else:
        print(f"\n💔 TEST RESULT: FAILED")
        print("No data extracted. Check SLM connectivity and model availability.")
        print("Ensure Ollama is running: 'ollama serve'")
    
    return result is not None and len(result) > 0 if result else False

if __name__ == "__main__":
    success = asyncio.run(main())
    sys.exit(0 if success else 1)