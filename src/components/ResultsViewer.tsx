import { useState, useRef, useEffect } from 'react';
import type { ProcessStatusResponse } from '../api/client';

interface Props {
  data: ProcessStatusResponse;
  onReset: () => void;
  activePageNumber?: number;
  onPageClick?: (pageNum: number) => void;
}

export function ResultsViewer({ data, onReset: _onReset, activePageNumber, onPageClick }: Props) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const activePageRef = useRef(activePageNumber);
  const lastObservedPageRef = useRef(activePageNumber);
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    activePageRef.current = activePageNumber;
  }, [activePageNumber]);

  useEffect(() => {
    if (activePageNumber && scrollContainerRef.current) {
      if (activePageNumber === lastObservedPageRef.current) return;
      isProgrammaticScrollRef.current = true;
      setTimeout(() => {
        const el = scrollContainerRef.current?.querySelector(`#json-page-${activePageNumber}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 800);
      }, 100);
    }
  }, [activePageNumber]);

  // const [filter, setFilter] = useState<'all' | 'valid' | 'invalid'>('all');
  const claims = data?.claims || [];


  let validPatients = 0;
  let actionRequired = 0;
  claims.forEach(claim => {
    if (claim.validation?.isValid === false) actionRequired++;
    else validPatients++;
  });




  useEffect(() => {
    if (!scrollContainerRef.current) return;
    observerRef.current = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries.filter(entry => entry.isIntersecting);
        if (visibleEntries.length > 0) {
          visibleEntries.sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          const pageNum = parseInt(visibleEntries[0].target.getAttribute('data-json-page') || '1', 10);
          if (onPageClick && pageNum !== activePageRef.current && !isProgrammaticScrollRef.current) {
            lastObservedPageRef.current = pageNum;
            onPageClick(pageNum);
          }
        }
      },
      { root: scrollContainerRef.current, threshold: 0.5 }
    );

    const elements = scrollContainerRef.current.querySelectorAll('[data-json-page]');
    elements.forEach(el => observerRef.current?.observe(el));

    return () => { if (observerRef.current) observerRef.current.disconnect(); };
  }, [data, onPageClick]);

  return (
    <div className="flex flex-col gap-4 w-full h-full">




      {/* JSON viewer */}
      <div
        ref={scrollContainerRef}
        className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex-1 overflow-auto relative font-mono text-sm"
      >


        {(() => {
          const pageNumbers = new Set<number>();
          claims.forEach(c => { if ((c as any).Page) pageNumbers.add((c as any).Page); });
          data.unknown_data?.forEach(u => { if (u.page_number) pageNumbers.add(u.page_number); });

          const pages = Array.from(pageNumbers).sort((a, b) => a - b);

          if (pages.length === 0) {
            return (
              <pre className="m-0 text-indigo-800 leading-relaxed whitespace-pre-wrap text-xs">
                {JSON.stringify({ claims, unknown_data: data.unknown_data }, null, 2)}
              </pre>
            );
          }

          return (
            <div className="flex flex-col gap-5">
              {pages.map(pageNum => {
                const pageClaims = claims.filter(c => (c as any).Page === pageNum);
                const pageUnknown = data.unknown_data?.filter(u => u.page_number === pageNum) || [];
                const pageData: any = {};

                if (pageClaims.length > 0) pageData.claims = pageClaims;
                if (pageUnknown.length > 0) pageData.unknown_data = pageUnknown;

                const isActive = activePageNumber === pageNum;
                return (
                  <div
                    key={`json-page-${pageNum}`}
                    id={`json-page-${pageNum}`}
                    data-json-page={pageNum}
                    onClick={() => onPageClick && onPageClick(pageNum)}
                    className={`rounded-xl p-3 cursor-pointer transition-all border ${isActive
                      ? 'bg-indigo-50 border-indigo-200 shadow-sm'
                      : 'bg-white border-slate-100 hover:border-slate-200 hover:bg-slate-50'
                      }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold ${isActive ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                        {pageNum}
                      </span>
                      <span className={`text-[10px] font-bold uppercase tracking-wider ${isActive ? 'text-indigo-600' : 'text-slate-400'}`}>
                        Page {pageNum} Extracted Data
                      </span>
                    </div>
                    <pre className={`m-0 leading-relaxed whitespace-pre-wrap text-xs ${isActive ? 'text-indigo-900' : 'text-slate-600'}`}>
                      {JSON.stringify(pageData, null, 2)}
                    </pre>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
