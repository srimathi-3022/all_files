#!/usr/bin/env python3
"""
Test the improved extraction with the specific sample document provided
"""
import asyncio
import json
import sys
import os
sys.path.append(os.getcwd())

from app.pipeline.extraction import extract_charge_data

# Sample text from the provided PDF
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

async def test_sample_extraction():
    """Test extraction with the provided sample document"""
    print("🧪 TESTING SAMPLE DOCUMENT EXTRACTION")
    print("=" * 50)
    
    print("📊 EXPECTED RESULTS:")
    print("   • 7 patients total")
    print("   • Patient 55: 2 procedures (99214, BCBSDX)")  
    print("   • Patient 1155: 2 procedures (99214, BCBSDX)")
    print("   • Patient 1490: 1 procedure (99213)")
    print("   • Patient 32: 4 procedures (87426, 87804, 87880, 99213)")
    print("   • Patient 1154: 2 procedures (99213, BCBSDX)")
    print("   • Patient 513: 1 procedure (99214)")
    print("   • Patient 525: 1 procedure (99213)")
    print("   • TOTAL: 13 procedures across 7 patients")
    
    try:
        print(f"\n⚙️ Running extraction...")
        result = await extract_charge_data("superbill", SAMPLE_TEXT)
        
        print(f"\n📈 ACTUAL RESULTS:")
        print(f"   • Patients extracted: {len(result)}")
        
        total_procedures = 0
        for i, patient in enumerate(result):
            patient_id = patient.get("Patient", "Unknown")
            patient_name = patient.get("Patient Name", "Unknown")
            procedures = patient.get("Procedures", [])
            procedure_count = len(procedures)
            total_procedures += procedure_count
            
            print(f"   • Patient {i+1}: ID={patient_id}, Name={patient_name}, Procedures={procedure_count}")
            
            # Show procedure details
            for j, proc in enumerate(procedures):
                cpt = proc.get("Procedure", "")
                amount = proc.get("Amount", "")
                dx1 = proc.get("Dx1", "")
                print(f"     - Proc {j+1}: {cpt}, Amount={amount}, Dx1={dx1}")
        
        print(f"   • TOTAL PROCEDURES: {total_procedures}")
        
        # Validation
        expected_patients = 7
        expected_procedures = 13
        
        success = len(result) == expected_patients and total_procedures == expected_procedures
        
        if success:
            print(f"\n✅ SUCCESS: Extracted all {expected_patients} patients and {expected_procedures} procedures!")
        else:
            print(f"\n❌ INCOMPLETE EXTRACTION:")
            print(f"   Expected: {expected_patients} patients, {expected_procedures} procedures")
            print(f"   Got:      {len(result)} patients, {total_procedures} procedures")
            
            if len(result) < expected_patients:
                print(f"   Missing {expected_patients - len(result)} patients")
            if total_procedures < expected_procedures:
                print(f"   Missing {expected_procedures - total_procedures} procedures")
        
        # Show the full JSON output for debugging
        print(f"\n📋 FULL JSON OUTPUT:")
        print(json.dumps(result, indent=2))
        
        return success
        
    except Exception as e:
        print(f"❌ ERROR: {e}")
        import traceback
        traceback.print_exc()
        return False

async def main():
    success = await test_sample_extraction()
    if success:
        print("\n🎉 Sample document extraction test PASSED!")
    else:
        print("\n💔 Sample document extraction test FAILED!")
        print("The extraction pipeline still needs further improvements.")
    
    return success

if __name__ == "__main__":
    result = asyncio.run(main())
    sys.exit(0 if result else 1)