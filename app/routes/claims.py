import os
import uuid
import time
import traceback
from datetime import datetime, timezone
import asyncio
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, BackgroundTasks

from app.auth import admin_or_operator, any_role
from app.config import settings
from app.db import get_claims_collection, get_audit_collection
from app.models.claim import Claim, PROCESSING, COMPLETED, FAILED
from app.pipeline.quality_check import check_quality
from app.pipeline.preprocessing import preprocess
from app.pipeline.ocr import run_ocr, PAGE_SEPARATOR
from app.pipeline.classification import classify_documents
from app.pipeline.extraction import extract_charge_data, extract_copay_log, extract_eob_data, extract_unknown_data
from app.pipeline.validation import validate_claim_data

router = APIRouter(prefix="/api/claims")

MAX_FILE_SIZE = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

def merge_same_patient_claims(claims: list) -> list:
    """Merges duplicate or split patient records across page boundaries, combining their procedure arrays."""
    merged = []
    seen = {}
    prev_patient = None

    for claim in claims:
        if not isinstance(claim, dict):
            continue
        p_id = str(claim.get("Patient", "")).strip()
        p_name = str(claim.get("Patient Name", "")).strip()
        p_name_upper = p_name.upper()

        # Handle cross-page continuation blocks at top of new pages
        if p_name == "_CONTINUED_PATIENT_" or not p_name:
            if prev_patient:
                existing_codes = {pr.get("Procedure") for pr in prev_patient.get("Procedures", []) if isinstance(pr, dict)}
                for pr in claim.get("Procedures", []):
                    if isinstance(pr, dict) and pr.get("Procedure"):
                        p_code = pr.get("Procedure")
                        if p_code not in existing_codes:
                            prev_patient.setdefault("Procedures", []).append(pr)
                            existing_codes.add(p_code)
            continue

        p_last = p_name_upper.split(',')[0].strip()
        key = p_id if (p_id and len(p_id) >= 2) else p_last

        if key and key in seen:
            target = seen[key]
            existing_codes = {pr.get("Procedure") for pr in target.get("Procedures", []) if isinstance(pr, dict)}
            for pr in claim.get("Procedures", []):
                if isinstance(pr, dict) and pr.get("Procedure"):
                    p_code = pr.get("Procedure")
                    if p_code not in existing_codes:
                        target.setdefault("Procedures", []).append(pr)
                        existing_codes.add(p_code)
            prev_patient = target
        else:
            merged.append(claim)
            prev_patient = claim
            if key:
                seen[key] = claim
    return merged

async def process_claim_background(claim_id: str, saved_files: list):
    claims_col = get_claims_collection()
    start_time = time.time()
    
    try:
        # Quality Check and OCR
        await claims_col.update_one(
            {"claimId": claim_id}, 
            {"$set": {"currentStage": "ocr"}}
        )
        
        async def _process_file(filepath):
            result = await check_quality(filepath)
            
            if result["quality"] == "low":
                processed_path, before_q, after_q = await preprocess(filepath, result["issues"])
                final_path = processed_path
            else:
                final_path = filepath
                
            try:
                def _extract_text(fp):
                    import pymupdf as fitz
                    doc = fitz.open(fp)
                    text_pages = []
                    for page in doc:
                        text_pages.append(page.get_text())
                    text = f"\n\n{PAGE_SEPARATOR}\n\n".join(text_pages)
                    num_pages = len(doc)
                    if len(text.split()) / max(1, num_pages) > 150:
                        return text
                    return None

                text_result = await asyncio.to_thread(_extract_text, filepath)
                if text_result is not None:
                    return text_result
                    
                extracted = await run_ocr(final_path)
                return extracted
            except Exception as e:
                return ""

        file_tasks = [_process_file(fp) for fp in saved_files]
        all_extracted_text = await asyncio.gather(*file_tasks)

        combined_ocr_text = f"\n\n{PAGE_SEPARATOR}\n\n".join(all_extracted_text)
        
        # Save OCR text to ocr.txt file for inspection
        try:
            with open("ocr.txt", "w", encoding="utf-8") as f:
                f.write(combined_ocr_text)
        except Exception as _e:
            print(f"Failed to write ocr.txt: {_e}")
        
        # Classification
        await claims_col.update_one(
            {"claimId": claim_id}, 
            {"$set": {"currentStage": "classification"}}
        )
        
        if combined_ocr_text.strip():
            classified_docs = await classify_documents(combined_ocr_text)
            
            # Extraction
            await claims_col.update_one(
                {"claimId": claim_id}, 
                {"$set": {"currentStage": "extraction"}}
            )
            
            extracted_fields = {"claims": [], "entries": [], "unknown_data": []}
            
            async def _extract_doc(doc):
                doc_type = doc["document_type"]
                if doc_type == "unknown":
                    extracted = await extract_unknown_data(doc["text"])
                    return doc_type, extracted
                    
                if doc_type == "payment":
                    extracted = await extract_eob_data(doc["text"])
                    return doc_type, extracted
                    
                if doc_type == "charge":
                    extracted_list = await extract_charge_data(doc_type, doc["text"])
                    return doc_type, extracted_list
                
                # Fallback for unexpected types
                extracted_list = await extract_charge_data(doc_type, doc["text"])
                return doc_type, extracted_list

            # Apply concurrency limit to prevent overloading local SLM
            sem = asyncio.Semaphore(10)
            
            # Group documents by type
            grouped_docs = {}
            for doc in classified_docs:
                doc_type = doc["document_type"]
                if doc_type not in grouped_docs:
                    grouped_docs[doc_type] = []
                grouped_docs[doc_type].append(doc)

            sem = asyncio.Semaphore(10)
            ext_tasks = []
            
            for doc_type, docs in grouped_docs.items():
                
                # 1. Skip clinical notes (we don't extract billable charges from them)
                if doc_type in ["patient_list", "rounds_report", "discharge_summary"]:
                    continue
                    
                # 2. Chunking Logic for EOBs and Demographic Sheets
                # These documents are often massive, so we group their pages into 15,000-character chunks
                # to process them faster with the Language Model (SLM) without exceeding context limits.
                if doc_type in ["eob", "batch_sheet", "face_sheet", "demographic_sheet"]:
                    MAX_CHUNK_CHARS = 15000
                    current_chunk = []
                    current_length = 0
                    
                    # Helper to dispatch a completed chunk to the SLM
                    def _submit_chunk(ctype, pages_chunk):
                        # Combine all text in the chunk, tagging each page
                        combined_text = "\n\n".join([f"[PAGE {p['document_index']+1}]\n{p['text']}" for p in pages_chunk])
                        async def _extract():
                            try:
                                async with sem:
                                    if ctype in ["face_sheet", "demographic_sheet"]:
                                        res = await extract_unknown_data(combined_text)
                                        return ctype, res, pages_chunk
                                    else:
                                        res = await extract_eob_data(combined_text)
                                        return ctype, res, pages_chunk
                            except Exception as e:
                                print(f"ERROR: Chunked extraction failed for {ctype}, chunk with {len(pages_chunk)} pages: {e}")
                                traceback.print_exc()
                                return ctype, None, pages_chunk  # Return empty result but don't crash
                        ext_tasks.append(_extract())

                    # Iterate over all pages and build chunks
                    for doc in docs:
                        text_len = len(doc["text"])
                        if current_length + text_len > MAX_CHUNK_CHARS and current_chunk:
                            _submit_chunk(doc_type, current_chunk)
                            current_chunk = []
                            current_length = 0
                        current_chunk.append(doc)
                        current_length += text_len
                    if current_chunk:
                        _submit_chunk(doc_type, current_chunk)
                        
                # 3. Individual Page Processing Logic
                # Standard charge tables ("superbills", "copay_logs") are processed page-by-page
                # to prevent the SLM from missing patients hidden in massive chunks.
                else:
                    for doc in docs:
                        async def _extract_page(d=doc, ctype=doc_type):
                            try:
                                async with sem:
                                    if ctype == "copay_log":
                                        res = await extract_copay_log(d["text"])
                                        return ctype, res, [d]
                                        
                                    elif ctype == "unknown":
                                        # Fall back to the SLM for this single page
                                        from app.pipeline.extraction import extract_unknown_data
                                        pg_num = d.get("document_index", 0) + 1
                                        res_slm = await extract_unknown_data(d["text"], page_number=pg_num)
                                        return ctype, res_slm, [d]
                                        
                                    else:
                                        # Standard charge data extraction (SLM-only)
                                        pg_num = d.get("document_index", 0) + 1
                                        res = await extract_charge_data(ctype, d["text"], page_number=pg_num)
                                        return ctype, res, [d]
                            except Exception as e:
                                print(f"ERROR: Page-level extraction failed for {ctype}, page {d.get('document_index', 'unknown')}: {e}")
                                traceback.print_exc()
                                return ctype, None, [d]  # Return empty result but don't crash
                        ext_tasks.append(_extract_page())

            ext_results = await asyncio.gather(*ext_tasks, return_exceptions=True)
            
            # Log any extraction failures that were silently caught
            for i, result in enumerate(ext_results):
                if isinstance(result, Exception):
                    print(f"ERROR: Extraction task {i} failed with exception: {result}")
                    traceback.print_exc()
                    # Replace failed result with empty tuple to continue processing
                    ext_results[i] = (None, None, [])
            
            for doc_type, result, pages_chunk in ext_results:
                if doc_type is None or not result:  # Skip failed extractions
                    continue
                # Fallback to the first page in the chunk if LLM misses it
                fallback_page = pages_chunk[0].get("document_index", 0) + 1
                
                if doc_type == "copay_log":
                    for key in ["facility", "doctor", "dateRange", "total"]:
                        if result.get(key):
                            extracted_fields[key] = result.get(key)
                    if result.get("entries"):
                        for entry in result.get("entries"):
                            entry["page_number"] = entry.get("Page", fallback_page)
                        extracted_fields["entries"].extend(result.get("entries"))
                elif doc_type in ["eob", "batch_sheet"]:
                    if "payer_info" in result:
                        extracted_fields["payer_info"] = result.get("payer_info")
                    if "grand_totals" in result:
                        extracted_fields["grand_totals"] = result.get("grand_totals")
                    if "code_legend" in result:
                        extracted_fields["code_legend"] = result.get("code_legend")
                    if "claims" in result:
                        for claim in result.get("claims"):
                            claim["page_number"] = claim.get("Page", fallback_page)
                        extracted_fields["claims"].extend(result.get("claims"))
                elif doc_type == "unknown":
                    if isinstance(result, dict) and "extracted_data" in result:
                        if isinstance(result["extracted_data"], list) and len(result["extracted_data"]) > 0:
                            for item in result["extracted_data"]:
                                item["page_number"] = item.get("page_number", fallback_page)
                                extracted_fields["claims"].append(item)
                    elif isinstance(result, list) and len(result) > 0:
                        for item in result:
                            item["page_number"] = item.get("Page", fallback_page)
                        extracted_fields["claims"].extend(result)
                elif doc_type in ["face_sheet", "demographic_sheet"]:
                    page_num = result.get("Page", fallback_page)
                    extracted_fields["unknown_data"].append({"type": doc_type, "content": result, "page_number": page_num})
                else:
                    if isinstance(result, list):
                        for item in result:
                            if isinstance(item, dict):
                                item["page_number"] = item.get("Page", item.get("page_number", fallback_page))
                        extracted_fields["claims"].extend(result)
                    elif isinstance(result, dict):
                        if "extracted_data" in result and isinstance(result["extracted_data"], list):
                            for item in result["extracted_data"]:
                                if isinstance(item, dict):
                                    item["page_number"] = item.get("Page", item.get("page_number", fallback_page))
                                    extracted_fields["claims"].append(item)
                        elif "claims" in result and isinstance(result["claims"], list):
                            for item in result["claims"]:
                                if isinstance(item, dict):
                                    item["page_number"] = item.get("Page", item.get("page_number", fallback_page))
                                    extracted_fields["claims"].append(item)
                        elif "patients" in result and isinstance(result["patients"], list):
                            for item in result["patients"]:
                                if isinstance(item, dict):
                                    item["page_number"] = item.get("Page", item.get("page_number", fallback_page))
                                    extracted_fields["claims"].append(item)
                        else:
                            result["page_number"] = result.get("Page", fallback_page)
                            extracted_fields["claims"].append(result)

            # Apply Validation & Normalization Layer with Scoring directly
            if "claims" in extracted_fields and extracted_fields["claims"]:
                extracted_fields["claims"] = merge_same_patient_claims(extracted_fields["claims"])
                extracted_fields["claims"] = validate_claim_data(extracted_fields["claims"], combined_ocr_text)



            elapsed_time = time.time() - start_time
            
            error_msg = None
            if not extracted_fields.get("claims") and not extracted_fields.get("entries") and not extracted_fields.get("unknown_data"):
                error_msg = "No billable charges found in document."
                
            clean_extracted = {k: v for k, v in extracted_fields.items() if v is not None and v != [] and v != {}}

            update_data = {
                "processingStatus": COMPLETED,
                "currentStage": "completed",
                "errorMessage": error_msg,
                "elapsedTime": elapsed_time,
                "updatedAt": datetime.now(timezone.utc).isoformat(),
                **clean_extracted
            }
            
            await claims_col.update_one(
                {"claimId": claim_id}, 
                {"$set": update_data}
            )
        else:
            elapsed_time = time.time() - start_time
            # await claims_col.update_one(
            #     {"claimId": claim_id}, 
            #     {"$set": {
            #         "processingStatus": COMPLETED, 
            #         "currentStage": "completed_no_text",
            #         "elapsedTime": elapsed_time,
            #         "updatedAt": datetime.now(timezone.utc).isoformat()
            #     }}
            # )
            
            
    except Exception as e:
        traceback.print_exc()
        elapsed_time = time.time() - start_time
        await claims_col.update_one(
            {"claimId": claim_id}, 
            {"$set": {
                "processingStatus": FAILED, 
                "currentStage": "failed",
                "errorMessage": str(e),
                "elapsedTime": elapsed_time,
                "updatedAt": datetime.now(timezone.utc).isoformat()
            }}
        )

@router.get("/history")
async def get_claims_history(user: dict = Depends(admin_or_operator)):
    claims_col = get_claims_collection()
    # Fetch claims metadata, sorted by newest first
    cursor = claims_col.find({}, {
        "_id": 0, 
        "claimId": 1, 
        "processingStatus": 1, 
        "currentStage": 1, 
        "elapsedTime": 1, 
        "updatedAt": 1,
        "createdAt": 1
    }).sort("createdAt", -1)
    claims = await cursor.to_list(length=100)
    return {"claims": claims}

@router.post("/upload")
async def upload_claims(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    user: dict = Depends(admin_or_operator),
):
    for f in files:
        if f.content_type != "application/pdf":
            raise HTTPException(
                status_code=400,
                detail=f"Only PDF files are accepted. Got '{f.content_type}' for '{f.filename}'",
            )

    file_bytes_list = []
    for f in files:
        content = await f.read()
        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail=f"File '{f.filename}' exceeds {settings.MAX_UPLOAD_SIZE_MB}MB limit",
            )
        file_bytes_list.append((f.filename, content))

    claims_col = get_claims_collection()
    cursor = claims_col.find({"claimId": {"$regex": "^CLM\\d+$"}}, {"claimId": 1})
    existing_claims = await cursor.to_list(length=None)
    
    used_numbers = set()
    for doc in existing_claims:
        try:
            num = int(doc["claimId"][3:])
            used_numbers.add(num)
        except ValueError:
            pass
            
    next_num = 1
    while next_num in used_numbers:
        next_num += 1
        
    claim_id = f"CLM{next_num:03d}"
    temp_dir = os.path.join(settings.TEMP_DIR, claim_id)
    os.makedirs(temp_dir, exist_ok=True)

    saved_files = []
    for filename, content in file_bytes_list:
        filepath = os.path.join(temp_dir, filename or "upload.pdf")
        with open(filepath, "wb") as out:
            out.write(content)
        saved_files.append(filepath)

    now = datetime.now(timezone.utc).isoformat()

    claim = Claim(
        claimId=claim_id,
        processingStatus=PROCESSING,
        currentStage="uploaded",
        uploadedBy=user["sub"],
        createdAt=now,
        updatedAt=now,
        startTime=time.time()
    )
    claims_col = get_claims_collection()
    await claims_col.insert_one(claim.model_dump(by_alias=True))

    # Log UPLOAD action
    audit_col = get_audit_collection()
    await audit_col.insert_one({
        "claimId": claim_id,
        "action": "UPLOAD",
        "user": user["sub"],
        "timestamp": now,
        "details": f"Uploaded {len(files)} files"
    })

    # Process asynchronously to unblock API
    background_tasks.add_task(process_claim_background, claim_id, saved_files)

    return {"claimId": claim_id, "status": "processing"}

@router.get("")
async def list_claims(
    page: int = 1,
    page_size: int = 20,
    user: dict = Depends(any_role),
):
    claims_col = get_claims_collection()
    skip = (page - 1) * page_size
    cursor = claims_col.find({}, {"_id": 0}).skip(skip).limit(page_size)
    claims = await cursor.to_list(length=page_size)
    total = await claims_col.count_documents({})
    return {"page": page, "page_size": page_size, "total": total, "claims": claims}

METADATA_KEYS_TO_STRIP = {
    "processingStatus", "currentStage", "elapsedTime", "startTime", 
    "uploadedBy", "createdAt", "updatedAt", "errorMessage"
}

@router.get("/{claim_id}")
async def get_claim(
    claim_id: str,
    user: dict = Depends(any_role),
):
    claims_col = get_claims_collection()
    claim = await claims_col.find_one({"claimId": claim_id}, {"_id": 0})
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    return {k: v for k, v in claim.items() if k not in METADATA_KEYS_TO_STRIP and v is not None and v != [] and v != {}}

from fastapi.responses import FileResponse
import glob

@router.get("/{claim_id}/pdf")
async def get_claim_pdf(
    claim_id: str,
    user: dict = Depends(any_role),
):
    claim_dir = os.path.join(settings.TEMP_DIR, claim_id)
    if not os.path.exists(claim_dir):
        raise HTTPException(status_code=404, detail="PDF not found")
        
    pdf_files = glob.glob(os.path.join(claim_dir, "*.pdf"))
    if not pdf_files:
        raise HTTPException(status_code=404, detail="PDF not found in claim directory")
        
    # Return the first PDF found
    return FileResponse(pdf_files[0], media_type="application/pdf")

@router.get("/{claim_id}/status")
async def get_claim_status(
    claim_id: str,
    user: dict = Depends(any_role),
):
    claims_col = get_claims_collection()
    claim = await claims_col.find_one(
        {"claimId": claim_id}, 
        {"_id": 0}
    )
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    # Preserve processingStatus and currentStage so the frontend progress bar updates dynamically
    return {k: v for k, v in claim.items() if v is not None and v != [] and v != {}}

@router.get("/{claim_id}/audit")
async def get_claim_audit(
    claim_id: str,
    user: dict = Depends(any_role),
):
    audit_col = get_audit_collection()
    cursor = audit_col.find({"claimId": claim_id}, {"_id": 0}).sort("timestamp", 1)
    entries = await cursor.to_list(length=1000)
    return entries


from pydantic import BaseModel

class AuditLogRequest(BaseModel):
    action: str
    details: str = ""

@router.post("/{claim_id}/audit")
async def add_claim_audit(
    claim_id: str,
    audit_req: AuditLogRequest,
    user: dict = Depends(any_role),
):
    audit_col = get_audit_collection()
    now = datetime.now(timezone.utc).isoformat()
    await audit_col.insert_one({
        "claimId": claim_id,
        "action": audit_req.action,
        "user": user["sub"],
        "timestamp": now,
        "details": audit_req.details
    })
    return {"status": "success"}
