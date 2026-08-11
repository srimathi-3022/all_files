import { useState, useRef } from 'react';
import { api, type ProcessStatusResponse } from '../api/client';

interface Props {
  onProcessComplete: (data: ProcessStatusResponse) => void;
}

export function UploadDashboard({ onProcessComplete }: Props) {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'processing' | 'error'>('idle');
  const [progressMsg, setProgressMsg] = useState('');
  const [currentStage, setCurrentStage] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setIsDragging(true);
    else if (e.type === 'dragleave') setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
    }
  };

  const handleProcess = async () => {
    if (!file) return;
    try {
      setStatus('uploading');
      setProgressMsg('Uploading document...');
      const { claimId } = await api.uploadPdf(file);

      setStatus('processing');
      // Poll status
      const interval = setInterval(async () => {
        try {
          const res = await api.getStatus(claimId);
          setCurrentStage(res.currentStage || '');
          setProgressMsg(`Stage: ${(res.currentStage || '').toUpperCase()}...`);

          if (res.processingStatus === 'Completed') {
            clearInterval(interval);
            setStatus('idle');
            onProcessComplete(res);
          } else if (res.processingStatus === 'Failed') {
            clearInterval(interval);
            setStatus('error');
            setProgressMsg(res.errorMessage || 'Processing failed');
          }
        } catch (err) {
          // Ignore network blips during polling
        }
      }, 2000);
    } catch (err: any) {
      setStatus('error');
      setProgressMsg(err.message || 'Failed to upload document');
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div
        className={`relative overflow-hidden flex flex-col items-center justify-center p-12 border-2 border-dashed rounded-3xl cursor-pointer transition-all duration-300 bg-white/5 backdrop-blur-xl shadow-xl
          ${isDragging
            ? 'border-cyan-400 bg-cyan-900/20 scale-[1.02] shadow-[0_0_30px_rgba(34,211,238,0.2)]'
            : 'border-white/20 hover:border-white/40 hover:bg-white/10'
          }`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          type="file"
          ref={fileInputRef}
          style={{ display: 'none' }}
          accept="application/pdf"
          onChange={e => e.target.files && setFile(e.target.files[0])}
        />

        <div className="flex flex-col items-center text-center z-10 pointer-events-none">
          <div className={`p-4 rounded-full mb-4 transition-colors ${isDragging ? 'bg-cyan-500/20 text-cyan-400' : 'bg-white/5 text-slate-300'}`}>
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">
            {file ? file.name : 'Drag & Drop PDF Here'}
          </h3>
          <p className="text-slate-400">
            {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : 'or click to browse files'}
          </p>
        </div>
      </div>

      {file && status === 'idle' && (
        <div className="flex justify-end animate-in fade-in slide-in-from-top-2 duration-300">
          <button
            className="px-8 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 font-bold text-white hover:from-cyan-400 hover:to-purple-500 transition-all shadow-[0_0_15px_rgba(6,182,212,0.5)] hover:shadow-[0_0_25px_rgba(6,182,212,0.7)] active:scale-[0.98]"
            onClick={handleProcess}
          >
            Process Claim Document
          </button>
        </div>
      )}

      {(status === 'uploading' || status === 'processing') && (
        <div className="flex flex-col p-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-300 w-full">
          <div className="flex justify-between items-center text-cyan-400 font-mono mb-3">
            <div className="flex items-center space-x-3">
              <div className="relative w-5 h-5 flex-shrink-0">
                <div className="absolute inset-0 rounded-full border-2 border-slate-700"></div>
                <div className="absolute inset-0 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin"></div>
              </div>
              <h3 className="font-semibold tracking-wide uppercase text-sm">Processing Document</h3>
            </div>
            <span>
              {currentStage === 'uploaded' ? 10 :
                currentStage === 'ocr' ? 40 :
                  currentStage === 'classification' ? 60 :
                    currentStage === 'extraction' ? 85 :
                      currentStage === 'completed' ? 100 : 0}%
            </span>
          </div>

          <div className="w-full bg-slate-800 rounded-full h-2.5 mb-2 border border-slate-700 overflow-hidden relative shadow-inner">
            <div
              className="bg-gradient-to-r from-cyan-500 to-purple-500 h-2.5 rounded-full transition-all duration-700 ease-out shadow-[0_0_10px_rgba(6,182,212,0.5)] relative overflow-hidden"
              style={{
                width: `${currentStage === 'uploaded' ? 10 :
                  currentStage === 'ocr' ? 40 :
                    currentStage === 'classification' ? 60 :
                      currentStage === 'extraction' ? 85 :
                        currentStage === 'completed' ? 100 : 0
                  }%`
              }}
            >
              <div className="absolute inset-0 bg-white/20 animate-[pulse_2s_ease-in-out_infinite]" style={{ transform: 'skewX(-20deg)' }} />
            </div>
          </div>

          <div className="flex justify-between text-xs font-mono mt-2">
            <div className={['ocr', 'classification', 'extraction', 'completed'].includes(currentStage) ? 'text-cyan-400 font-bold' : 'text-slate-500'}>OCR</div>
            <div className={['classification', 'extraction', 'completed'].includes(currentStage) ? 'text-cyan-400 font-bold' : 'text-slate-500'}>CLASSIFY</div>
            <div className={['extraction', 'completed'].includes(currentStage) ? 'text-cyan-400 font-bold' : 'text-slate-500'}>EXTRACT</div>
            <div className={currentStage === 'completed' ? 'text-cyan-400 font-bold' : 'text-slate-500'}>DONE</div>
          </div>

          <p className="text-slate-400 text-xs text-center mt-3 animate-pulse">{progressMsg}</p>
        </div>
      )}

      {status === 'error' && (
        <div className="flex items-center p-6 rounded-2xl bg-rose-950/30 backdrop-blur-xl border border-rose-500/30 shadow-[0_0_20px_rgba(244,63,94,0.1)] animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="p-3 rounded-full bg-rose-500/20 text-rose-400 mr-6">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <h3 className="text-lg font-semibold text-rose-400 mb-1">Processing Failed</h3>
            <p className="text-rose-200/70">{progressMsg}</p>
          </div>
        </div>
      )}
    </div>
  );
}
