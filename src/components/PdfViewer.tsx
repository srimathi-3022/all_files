import { useState, useEffect, useRef } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

// Set up worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface Props {
  url: string;
  onPageChange: (pageNumber: number) => void;
  activePageNumber?: number;
  /** When true: shows one page at a time with bottom numbered pagination (review mode).
   *  When false/undefined: scrollable all-pages view (upload mode). */
  singlePageMode?: boolean;
}

export function PdfViewer({ url, onPageChange, activePageNumber, singlePageMode = false }: Props) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number>(1.0);
  const [manualScale, setManualScale] = useState<number | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(600);
  const [containerHeight, setContainerHeight] = useState<number>(800);

  // For single-page mode — track the displayed page locally
  const [displayPage, setDisplayPage] = useState(activePageNumber ?? 1);

  const effectiveScale = manualScale !== null ? manualScale : scale;

  const handleZoomIn = () => setManualScale(prev => Math.min((prev !== null ? prev : scale) + 0.1, 4.0));
  const handleZoomOut = () => setManualScale(prev => Math.max((prev !== null ? prev : scale) - 0.1, 0.3));
  const handleResetZoom = () => setManualScale(null);

  function onDocumentLoadSuccess({ numPages }: { numPages: number }) {
    setNumPages(numPages);
  }

  // Keep displayPage in sync with external activePageNumber
  useEffect(() => {
    if (singlePageMode && activePageNumber && activePageNumber !== displayPage) {
      setDisplayPage(activePageNumber);
    }
  }, [activePageNumber, singlePageMode]);

  const goToPage = (page: number) => {
    if (!numPages) return;
    const clamped = Math.max(1, Math.min(page, numPages));
    setDisplayPage(clamped);
    onPageChange(clamped);
  };

  // ── Scroll-all mode helpers ──────────────────────────────────────────────
  const observerRef = useRef<IntersectionObserver | null>(null);
  const activePageRef = useRef(activePageNumber);
  const onPageChangeRef = useRef(onPageChange);
  const lastObservedPageRef = useRef(activePageNumber);
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    activePageRef.current = activePageNumber;
    onPageChangeRef.current = onPageChange;
  }, [activePageNumber, onPageChange]);

  useEffect(() => {
    if (singlePageMode) return;
    observerRef.current = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries.filter(entry => entry.isIntersecting);
        if (visibleEntries.length > 0) {
          visibleEntries.sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          const activePageNum = parseInt(visibleEntries[0].target.getAttribute('data-page-number') || '1', 10);
          if (activePageNum !== activePageRef.current && !isProgrammaticScrollRef.current) {
            lastObservedPageRef.current = activePageNum;
            onPageChangeRef.current(activePageNum);
          }
        }
      },
      { root: containerRef.current, threshold: [0.1, 0.3, 0.5, 0.7, 0.9] }
    );
    return () => { if (observerRef.current) observerRef.current.disconnect(); };
  }, [singlePageMode]);

  const observePage = (el: HTMLDivElement | null) => {
    if (el && observerRef.current) observerRef.current.observe(el);
  };

  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        const containerW = containerRef.current.clientWidth - 40;
        const containerH = containerRef.current.clientHeight - 80;
        if (containerW > 0) {
          setContainerWidth(prev => Math.abs(prev - containerW) > 30 ? containerW : prev);
          setContainerHeight(prev => {
            const h = containerH > 0 ? containerH : 600;
            return Math.abs(prev - h) > 30 ? h : prev;
          });
          setScale(1.0);
        }
      }
    };
    const resizeObserver = new ResizeObserver(handleResize);
    if (containerRef.current) resizeObserver.observe(containerRef.current);
    handleResize();
    return () => resizeObserver.disconnect();
  }, [singlePageMode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = -e.deltaY * 0.005;
        setManualScale(prev => {
          const current = prev !== null ? prev : scale;
          return Math.min(Math.max(current + delta, 0.3), 4.0);
        });
      }
    };
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [scale]);

  // Scroll-to-page for scroll-all mode
  useEffect(() => {
    if (singlePageMode) return;
    if (activePageNumber && containerRef.current) {
      if (activePageNumber === lastObservedPageRef.current) return;
      const pageElement = containerRef.current.querySelector(`[data-page-number="${activePageNumber}"]`);
      if (pageElement) {
        isProgrammaticScrollRef.current = true;
        pageElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = setTimeout(() => { isProgrammaticScrollRef.current = false; }, 800);
      }
    }
  }, [activePageNumber, singlePageMode]);

  // Build pagination page buttons (show up to 5 around current page)
  const getPageButtons = () => {
    if (!numPages) return [];
    const maxButtons = 5;
    let start = Math.max(1, displayPage - Math.floor(maxButtons / 2));
    let end = start + maxButtons - 1;
    if (end > numPages) { end = numPages; start = Math.max(1, end - maxButtons + 1); }
    const pages: number[] = [];
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  // ── SINGLE-PAGE MODE ────────────────────────────────────────────────────
  if (singlePageMode) {
    return (
      <div className="flex flex-col h-full min-h-0">
        {/* Top bar with zoom options */}
        <div className="flex-none flex items-center justify-center p-2 bg-white border-b border-slate-100 z-10 shadow-sm relative">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <button onClick={handleZoomOut} className="p-1 hover:bg-indigo-100 rounded text-slate-500 hover:text-indigo-600 transition-colors" title="Zoom Out">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg>
            </button>
            <div className="text-xs font-semibold text-slate-600 w-12 text-center select-none">
              {Math.round(effectiveScale * 100)}%
            </div>
            <button onClick={handleZoomIn} className="p-1 hover:bg-indigo-100 rounded text-slate-500 hover:text-indigo-600 transition-colors" title="Zoom In">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            </button>
            {manualScale !== null && (
              <button onClick={handleResetZoom} className="ml-2 pl-2 border-l border-slate-200 text-xs text-slate-400 hover:text-indigo-600 font-medium transition-colors">Reset</button>
            )}
          </div>
        </div>

        {/* Page display */}
        <div ref={containerRef} className="flex-1 overflow-auto bg-slate-100 p-4 min-h-0">
          <div className="min-h-full min-w-full flex">
            <div className="m-auto flex flex-col">
              <Document
              file={url}
            onLoadSuccess={onDocumentLoadSuccess}
            loading={
              <div className="flex flex-col items-center justify-center py-20 gap-3">
                <div className="w-8 h-8 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                <span className="text-sm text-slate-400">Loading PDF...</span>
              </div>
            }
            error={
              <div className="flex items-center justify-center py-10 text-rose-500 text-sm">
                Failed to load PDF document.
              </div>
            }
          >
            {numPages && (
              <div className="bg-white rounded-lg shadow-md border-2 border-indigo-200 overflow-hidden inline-block relative">
                <Page
                  pageNumber={displayPage}
                  height={containerHeight * effectiveScale}
                  className={effectiveScale === 1.0 ? "max-h-full max-w-full object-contain" : ""}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                />
              </div>
            )}
          </Document>
          </div>
        </div>
      </div>

        {/* Bottom pagination */}
        {numPages && numPages > 1 && (
          <div className="flex-none flex items-center justify-start sm:justify-center gap-2 px-4 py-4 bg-white overflow-x-auto whitespace-nowrap scrollbar-hide">
            <button
              onClick={() => goToPage(displayPage - 1)}
              disabled={displayPage <= 1}
              className="w-10 h-10 flex-none rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors border border-slate-200"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            </button>
            
            {getPageButtons().map(page => (
              <button
                key={page}
                onClick={() => goToPage(page)}
                className={`w-10 h-10 flex-none rounded-xl text-sm font-semibold transition-all border ${
                  page === displayPage
                    ? 'bg-[#5b50f6] text-white border-[#5b50f6] shadow-md shadow-indigo-200/50'
                    : 'bg-white text-[#334155] border-[#e2e8f0] hover:border-[#cbd5e1] hover:bg-slate-50'
                }`}
              >
                {page}
              </button>
            ))}
            
            <button
              onClick={() => goToPage(displayPage + 1)}
              disabled={displayPage >= numPages}
              className="w-10 h-10 flex-none rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors border border-slate-200"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </button>
            
            {numPages > 5 && displayPage + 2 < numPages && (
              <>
                {displayPage + 3 < numPages && <span className="text-[#64748b] text-base tracking-widest mx-1 font-bold">...</span>}
                <button
                  onClick={() => goToPage(numPages)}
                  className="w-10 h-10 flex-none rounded-xl text-sm font-semibold bg-white text-[#334155] border border-[#e2e8f0] hover:border-[#cbd5e1] hover:bg-slate-50 transition-all"
                >
                  {numPages}
                </button>
                <button
                  onClick={() => goToPage(displayPage + 1)}
                  disabled={displayPage >= numPages}
                  className="px-4 h-10 flex-none rounded-xl text-sm font-medium bg-white text-[#334155] border border-[#e2e8f0] hover:border-[#cbd5e1] hover:bg-slate-50 transition-all disabled:opacity-30"
                >
                  Next &rsaquo;
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  // ── SCROLL-ALL MODE (original) ──────────────────────────────────────────
  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-y-auto overflow-x-auto bg-slate-50 p-4 relative"
    >
      <div className="min-w-max flex flex-col items-center gap-4">
        <div className="sticky top-2 z-10 flex items-center gap-2 bg-white/80 backdrop-blur-md px-4 py-2 rounded-full shadow-sm border border-slate-200 mb-2">
        <button onClick={handleZoomOut} className="p-1 hover:bg-indigo-50 rounded-full text-slate-500 hover:text-indigo-600 transition-colors" title="Zoom Out">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg>
        </button>
        <div className="text-xs font-semibold text-slate-600 w-10 text-center select-none">
          {Math.round(effectiveScale * 100)}%
        </div>
        <button onClick={handleZoomIn} className="p-1 hover:bg-indigo-50 rounded-full text-slate-500 hover:text-indigo-600 transition-colors" title="Zoom In">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
        </button>
        {manualScale !== null && (
          <button onClick={handleResetZoom} className="ml-2 pl-2 border-l border-slate-200 text-xs text-slate-400 hover:text-indigo-600 font-medium transition-colors">Reset</button>
        )}
      </div>

      <Document
        file={url}
        onLoadSuccess={onDocumentLoadSuccess}
        onLoadError={(error) => console.error('Error while loading document!', error)}
        loading={
          <div className="flex items-center justify-center p-10 text-slate-400 animate-pulse text-sm">
            Loading PDF...
          </div>
        }
        error={
          <div className="flex items-center justify-center p-10 text-rose-500 text-sm">
            Failed to load PDF document. Check console for details.
          </div>
        }
      >
        {numPages && Array.from(new Array(numPages), (_el, index) => (
          <div
            key={`page_${index + 1}`}
            ref={observePage}
            data-page-number={index + 1}
            className="mb-5 shadow-sm rounded border border-slate-200"
          >
            <Page
              pageNumber={index + 1}
              width={containerWidth}
              scale={manualScale !== null ? manualScale : 1.0}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              className="bg-white rounded"
            />
          </div>
        ))}
        </Document>
      </div>
    </div>
  );
}
