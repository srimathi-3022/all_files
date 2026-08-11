import React, { useState, useRef, useEffect } from 'react';
import { api, type ProcessStatusResponse } from '../api/client';
import { ResultsViewer } from './ResultsViewer';
import { PdfViewer } from './PdfViewer';

interface Props {
  onLogout: () => void;
}

const STAGES = ['ocr', 'classification', 'extraction', 'completed'];
const STAGE_LABELS: Record<string, string> = {
  ocr: 'OCR',
  classification: 'Classify',
  extraction: 'Extract',
  completed: 'Done',
};

function getProgress(stage: string) {
  const idx = STAGES.indexOf(stage);
  if (idx === -1) return stage === 'uploaded' ? 8 : 0;
  return [8, 40, 70, 100][idx];
}

export function MainProcessor({ onLogout }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'processing' | 'completed' | 'error'>('idle');
  const [progressMsg, setProgressMsg] = useState('');
  const [currentStage, setCurrentStage] = useState<string>('');
  const [result, setResult] = useState<ProcessStatusResponse | null>(null);
  const [activePageNumber, setActivePageNumber] = useState<number>(1);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const claims = result?.claims || [];
  const totalPatients = claims.length;
  useEffect(() => {
    return () => { if (pollIntervalRef.current) clearInterval(pollIntervalRef.current); };
  }, []);

  const processSelectedFile = (selectedFile: File) => {
    setFile(selectedFile);
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(URL.createObjectURL(selectedFile));
    setStatus('idle');
    setResult(null);
    setProgressMsg('');
    setCurrentStage('');
    setActivePageNumber(1);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) processSelectedFile(e.target.files[0]);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f?.type === 'application/pdf') processSelectedFile(f);
  };

  const handleProcess = async () => {
    if (!file) return;
    try {
      setStatus('uploading');
      setProgressMsg('Uploading document...');
      const { claimId } = await api.uploadPdf(file);
      setStatus('processing');
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = setInterval(async () => {
        try {
          const res = await api.getStatus(claimId);
          setCurrentStage(res.currentStage || '');
          setProgressMsg(`Processing: ${(res.currentStage || '').toUpperCase()}...`);
          if (res.processingStatus === 'Completed') {
            clearInterval(pollIntervalRef.current!);
            setStatus('completed');
            setResult(res);
            setProgressMsg('');
          } else if (res.processingStatus === 'Failed') {
            clearInterval(pollIntervalRef.current!);
            setStatus('error');
            setProgressMsg(res.errorMessage || 'Processing failed');
          }
        } catch (err: any) {
          if (err.message === 'No authentication token found') {
            clearInterval(pollIntervalRef.current!);
            onLogout();
          }
        }
      }, 2000);
    } catch (err: any) {
      setStatus('error');
      setProgressMsg(err.message || 'Failed to upload document');
    }
  };

  const handleDownloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `claim_${result.claimId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const resetUpload = () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    setStatus('idle');
    setResult(null);
    setFile(null);
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(null);
    setProgressMsg('');
    setCurrentStage('');
  };

  const progress = getProgress(currentStage);

  return (
    <div className="flex-1 h-full w-full flex flex-col items-center min-h-0 animate-fade-in">
      <input
        type="file"
        ref={fileInputRef}
        style={{ display: 'none' }}
        accept="application/pdf"
        onChange={handleFileSelect}
        onClick={(e) => { (e.target as HTMLInputElement).value = ''; }}
      />

      {/* ── Empty / drop zone ── */}
      {!file ? (
        <div className="flex-1 w-full flex flex-col items-center justify-center px-4 py-12">
          <div className="w-full max-w-2xl flex flex-col gap-6">
            {/* Hero text */}
            <div className="text-center">
              <div className="inline-flex items-center gap-2 bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-semibold px-4 py-1.5 rounded-full mb-4">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                Extraction Of Insurance Document
              </div>

              <p className="text-slate-500 text-base max-w-lg mx-auto">
                Upload an EOB, Superbill, or Clinical Note for instant AI extraction into structured JSON data.
              </p>
            </div>

            {/* Drop zone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`relative flex flex-col items-center justify-center p-12 rounded-2xl border-2 border-dashed cursor-pointer transition-all duration-300 ${isDragging
                ? 'border-indigo-400 bg-indigo-50 scale-[1.01]'
                : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40'
                } shadow-sm`}
            >
              <div className={`w-16 h-16 mb-5 rounded-2xl flex items-center justify-center transition-colors ${isDragging ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
              </div>
              <p className="text-slate-700 font-semibold text-base mb-1">
                {isDragging ? 'Drop your PDF here' : 'Drop PDF here or click to browse'}
              </p>
              <p className="text-slate-400 text-sm">Supports PDF up to 100 MB</p>

              <button
                onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                className="mt-6 px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-teal-500 text-white text-sm font-semibold rounded-xl hover:from-indigo-500 hover:to-teal-400 shadow-sm transition-all"
              >
                Select PDF File
              </button>
            </div>


          </div>
        </div>
      ) : (
        /* ── Document review split view ── */
        <div className="flex-1 flex flex-col md:flex-row gap-4 w-full h-full animate-fade-in">

          {/* Left: PDF panel */}
          <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden min-h-0">
            <div className="flex-none flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 flex items-center justify-center">
                  <svg className="w-4 h-4 text-indigo-600" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 11c0 .55-.45 1-1 1H7v2H5V9h4c1.66 0 3 1.34 3 3v2zm6-1c0 1.66-1.34 3-3 3h-2V9h2c1.66 0 3 1.34 3 3v1zm4-2h-3v2h3v2h-3v2h-2V9h5v2zm-12 0H7v2h1v-2zm6-1h-1v3h1c.55 0 1-.45 1-1v-1c0-.55-.45-1-1-1z" />
                  </svg>
                </div>
                <span className="text-sm font-semibold text-slate-700 truncate max-w-[180px]">{file.name}</span>
              </div>
              <button
                onClick={resetUpload}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 text-xs font-medium transition-all"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                Close
              </button>
            </div>
            {pdfUrl && (
              <PdfViewer
                url={pdfUrl}
                onPageChange={(page) => setActivePageNumber(page)}
                activePageNumber={activePageNumber}
                singlePageMode={true}
              />
            )}
          </div>

          {/* Right: processing + results panel */}
          <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden min-h-0">
            <div className="flex-none flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-teal-50 flex items-center justify-center">
                  <svg className="w-4 h-4 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                </div>
                <span className="text-sm font-semibold text-slate-700">Extracted Details</span>
              </div>

              {/* Stats row */}
              {totalPatients > 0 && (
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    <span className="text-xs text-slate-500 font-medium">Total</span>
                    <span className="text-sm font-bold text-slate-800">{totalPatients}</span>
                  </div>

                </div>
              )}
              {status === 'completed' && (
                <button
                  onClick={handleDownloadJson}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold hover:bg-teal-100 transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                  Export JSON
                </button>
              )}
            </div>

            <div className="flex-1 p-5 overflow-auto min-h-0 relative">

              {/* Idle: prompt to process */}
              {status === 'idle' && (
                <div className="h-full flex flex-col items-center justify-center text-center gap-5">
                  <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center">
                    <svg className="w-8 h-8 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800 mb-1">Ready to Process</h3>
                    <p className="text-slate-500 text-sm mb-5">Click below to start AI extraction on your document.</p>
                    <button
                      onClick={handleProcess}
                      className="px-8 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-teal-500 text-white font-semibold hover:from-indigo-500 hover:to-teal-400 shadow-sm transition-all text-sm"
                    >
                      Start Processing
                    </button>
                  </div>
                </div>
              )}

              {/* Uploading */}
              {status === 'uploading' && (
                <div className="h-full flex flex-col items-center justify-center gap-4">
                  <div className="w-10 h-10 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                  <p className="text-sm text-slate-500 font-medium">Uploading document...</p>
                </div>
              )}

              {/* Processing: progress bar + steps */}
              {status === 'processing' && (
                <div className="h-full flex flex-col items-center justify-center gap-6 max-w-sm mx-auto w-full">
                  {/* Progress */}
                  <div className="w-full">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-sm font-medium text-slate-700">{progressMsg}</span>
                      <span className="text-sm font-bold text-indigo-600">{progress}%</span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-teal-500 rounded-full transition-all duration-700 ease-out"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                  {/* Step indicators */}
                  <div className="flex items-center gap-0 w-full">
                    {STAGES.map((stage, i) => {
                      const stageIdx = STAGES.indexOf(currentStage);
                      const done = i <= stageIdx;
                      const active = i === stageIdx;
                      return (
                        <React.Fragment key={stage}>
                          <div className="flex flex-col items-center flex-1">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all ${done ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-200 text-slate-400'
                              } ${active ? 'ring-4 ring-indigo-100 scale-110' : ''}`}>
                              {done && !active
                                ? <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                                : i + 1}
                            </div>
                            <span className={`text-[10px] font-semibold mt-1.5 tracking-wide ${done ? 'text-indigo-600' : 'text-slate-400'}`}>
                              {STAGE_LABELS[stage]}
                            </span>
                          </div>
                          {i < STAGES.length - 1 && (
                            <div className={`flex-1 h-0.5 mb-4 transition-colors ${STAGES.indexOf(currentStage) > i ? 'bg-indigo-500' : 'bg-slate-200'}`} />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Error */}
              {status === 'error' && (
                <div className="h-full flex flex-col items-center justify-center gap-4 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-rose-50 flex items-center justify-center">
                    <svg className="w-7 h-7 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  </div>
                  <div>
                    <p className="font-bold text-rose-700 mb-1">Processing Failed</p>
                    <p className="text-sm text-slate-500">{progressMsg}</p>
                  </div>
                  <button onClick={resetUpload} className="px-5 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm hover:bg-slate-50 transition-colors">
                    Try Again
                  </button>
                </div>
              )}

              {/* Results */}
              {status === 'completed' && result && (
                <ResultsViewer
                  data={result}
                  onReset={() => { }}
                  activePageNumber={activePageNumber}
                  onPageClick={setActivePageNumber}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
