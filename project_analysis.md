# Project Analysis: Insurance Claims Processing System

This project is a full-stack, AI-augmented medical billing and insurance claims processing system. It consists of a robust Python/FastAPI backend focused on data processing pipelines and a modern React frontend for user interaction.

## 🏗️ Architecture Overview

### 1. Backend (`slm/capstone/`)
The backend is built with **FastAPI** (running via Uvicorn) and uses a modular pipeline architecture to process medical documents.
- **API Routing (`app/routes`)**: Contains endpoints for document upload, claim status tracking, and authentication.
- **Pipeline (`app/pipeline`)**: The core engine of the system.
  - `ocr.py`: Integrates with AWS Textract to convert scanned PDFs/images into raw text.
  - `classification.py`: Identifies document types (e.g., Encounter Superbills, Recon Reports, Face Sheets).
  - `extraction.py`: A highly complex module combining regex heuristics and **Small Language Models (SLMs)** via Ollama (`qwen2.5:3b`) to intelligently extract CPT codes, ICD diagnoses, service dates, and amounts.
  - `validation.py` & `quality_check.py`: Cleans extracted data, normalizes dates/amounts, calculates reliability scores, and validates mandatory fields.
  - `rag.py` & `knowledge_base.json`: A lightning-fast, native-Python **Medical Rule RAG Engine** that uses TF-IDF/Jaccard similarity to cross-reference extracted procedures against known billing rules and flags medical contradictions (e.g., billing 3288F with $0).
- **Database**: Connects to **MongoDB** (Atlas) for storing user profiles and processed claims.
- **Concurrency**: Heavily optimized with async processing and threading (e.g., `OLLAMA_CONCURRENCY`, `TEXTRACT_CONCURRENCY`).

### 2. Frontend (`slm/frontend/`)
The frontend is a modern Single Page Application (SPA) built with:
- **Vite** for ultra-fast bundling and development.
- **React (v19)** with **TypeScript** for robust component architecture.
- **Tailwind CSS (v4)** for styling and UI layout.
- **React-PDF** for rendering uploaded medical documents in the browser.
- **React Router** for navigation.

## 🔍 Key Observations & State

1. **Extraction Hybrid Approach**: The system recently reverted to a hybrid extraction approach in `extraction.py`. It uses fast regex heuristics first (for Superbills and Recon Reports), and gracefully falls back to the SLM if heuristics fail or for unknown/EOB documents. This is a great balance of speed and AI flexibility.
2. **Local AI Integration**: The project successfully bridges traditional backend processing with local open-weights AI (`qwen2.5:3b` via Ollama). 
3. **Automated Auditing**: The custom RAG engine acts as an automated auditor, catching coding errors *before* they are submitted, which is a massive value-add for a medical billing product.

## 🚀 Potential Next Steps
- **Optimize SLM Prompts**: Fine-tune the JSON schemas in `extraction.py` to ensure the SLM doesn't truncate data for very long documents.
- **Expand Knowledge Base**: Add more complex billing rules and NCCI (National Correct Coding Initiative) edits to the `knowledge_base.json`.
- **Frontend Refinement**: Ensure the `rag_warnings` arrays are beautifully highlighted on the UI so billers immediately see flagged contradictions.
