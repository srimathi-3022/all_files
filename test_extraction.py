#!/usr/bin/env python3
"""
Test script to verify the updated extraction pipeline works with sample multi-page PDFs
"""
import asyncio
import json
import os
import sys
sys.path.append(os.getcwd())

from app.pipeline.extraction import extract_charge_data, extract_eob_data, extract_unknown_data
from app.pipeline.classification import classify_documents
from app.pipeline.ocr import run_ocr, PAGE_SEPARATOR

async def test_extraction_pipeline():
    """Test the extraction pipeline with sample PDFs"""
    
    # Test with a multi-page document
    test_files = [
        "tmp/claims_processing/CLM005/BILLING WEEK OF 062325.pdf",
        "tmp/claims_processing/CLM003/1. COPAYS 010225.pdf",
        "tmp/claims_processing/CLM001/1. BCBS 010925 REG 12711.26.pdf"
    ]
    
    for test_file in test_files:
        if not os.path.exists(test_file):
            print(f"⚠️ Test file not found: {test_file}")
            continue
            
        print(f"\n🧪 Testing extraction with: {test_file}")
        print("=" * 60)
        
        try:
            # Step 1: Extract text via OCR
            print("📄 Step 1: Extracting text via OCR...")
            
            # Use simple PDF text extraction first
            import pymupdf as fitz
            doc = fitz.open(test_file)
            text_pages = []
            for page in doc:
                text_pages.append(page.get_text())
            combined_text = f"\n\n{PAGE_SEPARATOR}\n\n".join(text_pages)
            num_pages = len(doc)
            print(f"   📊 Extracted {len(combined_text)} characters from {num_pages} pages")
            
            if len(combined_text.split()) / max(1, num_pages) < 150:
                print("   🔄 Text extraction seems sparse, falling back to OCR...")
                combined_text = await run_ocr(test_file)
                print(f"   📊 OCR extracted {len(combined_text)} characters")
            
            # Step 2: Classify documents
            print("🏷️ Step 2: Classifying document types...")
            classified_docs = await classify_documents(combined_text)
            print(f"   📋 Found {len(classified_docs)} classified document sections:")
            for i, doc in enumerate(classified_docs[:3]):  # Show first 3
                doc_type = doc.get("document_type", "unknown")
                text_preview = doc.get("text", "")[:100].replace("\n", " ")
                print(f"      {i+1}. {doc_type}: {text_preview}...")
            
            # Step 3: Test extraction for each document type found
            print("⚙️ Step 3: Testing extraction for each document type...")
            
            total_extracted_records = 0
            
            for i, doc in enumerate(classified_docs):
                doc_type = doc["document_type"]
                doc_text = doc["text"]
                
                print(f"\n   📝 Testing {doc_type} extraction (section {i+1})...")
                
                # Test appropriate extraction function
                if doc_type in ["unknown", "face_sheet", "demographic_sheet"]:
                    result = await extract_unknown_data(doc_text)
                elif doc_type in ["eob", "batch_sheet"]:
                    result = await extract_eob_data(doc_text)
                elif doc_type == "copay_log":
                    result = {}  # extract_copay_log is currently a stub
                else:
                    result = await extract_charge_data(doc_type, doc_text)
                
                # Count extracted records
                if isinstance(result, list):
                    record_count = len(result)
                    total_extracted_records += record_count
                    print(f"      ✅ Extracted {record_count} records")
                    if record_count > 0:
                        # Show first record as example
                        print(f"         Example: {json.dumps(result[0], indent=8)[:200]}...")
                elif isinstance(result, dict):
                    if "extracted_data" in result:
                        record_count = len(result["extracted_data"]) if isinstance(result["extracted_data"], list) else 1
                        total_extracted_records += record_count
                        print(f"      ✅ Extracted {record_count} records from unknown data")
                    elif "claims" in result:
                        record_count = len(result["claims"]) if isinstance(result["claims"], list) else 1
                        total_extracted_records += record_count
                        print(f"      ✅ Extracted {record_count} claims from EOB data")
                        if record_count > 0 and isinstance(result["claims"], list):
                            print(f"         Example: {json.dumps(result['claims'][0], indent=8)[:200]}...")
                    else:
                        print(f"      ℹ️ Extracted metadata: {list(result.keys())}")
                else:
                    print(f"      ⚠️ Unexpected result type: {type(result)}")
            
            print(f"\n🎯 TOTAL EXTRACTED RECORDS: {total_extracted_records}")
            
            if total_extracted_records == 0:
                print("❌ NO RECORDS EXTRACTED - This indicates a problem with the extraction pipeline!")
            else:
                print(f"✅ Successfully extracted {total_extracted_records} records from {test_file}")
                
        except Exception as e:
            print(f"❌ Error testing {test_file}: {e}")
            import traceback
            traceback.print_exc()
    
    print(f"\n🏁 Extraction pipeline testing completed!")

if __name__ == "__main__":
    asyncio.run(test_extraction_pipeline())