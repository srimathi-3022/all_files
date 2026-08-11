import { useState, useEffect } from 'react';
import { api, type ProcessStatusResponse } from '../api/client';
import { ResultsViewer } from './ResultsViewer';
import { PdfViewer } from './PdfViewer';

interface Props {
  onLogout: () => void;
  onNavigateHome: () => void;
}

export function HistoryLog({ onLogout, onNavigateHome: _onNavigateHome }: Props) {
  const [claims, setClaims] = useState<ProcessStatusResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedClaim, setSelectedClaim] = useState<ProcessStatusResponse | null>(null);
  const [selectedPdfUrl, setSelectedPdfUrl] = useState<string | null>(null);
  const [activePageNumber, setActivePageNumber] = useState<number>(1);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, _setStatusFilter] = useState('All Status');
  const [sortOrder, setSortOrder] = useState('Newest First');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Reset to page 1 on filter changes or rows per page changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, sortOrder, rowsPerPage]);

  useEffect(() => {
    fetchHistory(true);

    const interval = setInterval(() => {
      fetchHistory(false); // Silent refresh
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  const fetchHistory = async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      const res = await api.getHistory();
      setClaims(res.claims || []);
    } catch (err: any) {
      if (err.message === 'No authentication token found') {
        onLogout();
      }
      if (showLoading) setError('Failed to load history');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleString();
  };

  if (selectedClaim) {
    const handleDownloadJson = () => {
      if (!selectedClaim) return;
      const blob = new Blob([JSON.stringify(selectedClaim, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `claim_${selectedClaim.claimId}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    const closeDetail = () => {
      setSelectedClaim(null);
      if (selectedPdfUrl) { URL.revokeObjectURL(selectedPdfUrl); setSelectedPdfUrl(null); }
    };

    // Derive document metadata from the claim
    const docType = selectedClaim.claims?.[0] ? ' Charge' : 'Payment';
    const docName = `${selectedClaim.claimId}`;
    const docDate = formatDate(selectedClaim.updatedAt || (selectedClaim as any).createdAt);

    return (
      <div className="h-full flex flex-col min-h-0 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden animate-fade-in">

        {/* ── Top toolbar ─────────────────────────────────────────────── */}
        <div className="flex-none flex items-center gap-3 px-5 py-3 border-b border-slate-100 bg-white z-20">
          {/* Return to Queue */}
          <button
            onClick={closeDetail}
            className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors font-medium flex-none"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            Back
          </button>

          {/* <div className="w-px h-5 bg-slate-200 mx-1" /> */}

          {/* Doc info */}
          <div className="flex items-center gap-3 flex-none">
            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center">
              <svg className="w-5 h-5 text-slate-400" fill="currentColor" viewBox="0 0 24 24">
                <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 11c0 .55-.45 1-1 1H7v2H5V9h4c1.66 0 3 1.34 3 3v2zm6-1c0 1.66-1.34 3-3 3h-2V9h2c1.66 0 3 1.34 3 3v1zm4-2h-3v2h3v2h-3v2h-2V9h5v2zm-12 0H7v2h1v-2zm6-1h-1v3h1c.55 0 1-.45 1-1v-1c0-.55-.45-1-1-1z" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800 leading-tight"><span className="font-mono text-indigo-600">{docName}</span></p>
              <p className="text-xs text-slate-400">{docType}</p>
            </div>
          </div>

          {/* Spacer */}
          <div className="flex-1" />




          {/* Download JSON */}
          <button
            onClick={handleDownloadJson}
            className="flex-none flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-700 text-xs font-semibold transition-colors"
            title="Download JSON"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
            JSON
          </button>
        </div>

        {/* ── Split view ──────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0">

          {/* Left: PDF viewer */}
          <div className="w-full md:w-[48%] flex-none flex flex-col border-r border-slate-100 min-h-0">
            {selectedPdfUrl ? (
              <PdfViewer
                url={selectedPdfUrl}
                onPageChange={(page) => setActivePageNumber(page)}
                activePageNumber={activePageNumber}
                singlePageMode={true}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-2">
                <svg className="w-10 h-10 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <p className="text-sm">PDF not available for this claim</p>
              </div>
            )}
          </div>

          {/* Right: Extracted JSON data */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 overflow-auto p-5">
              <ResultsViewer
                data={selectedClaim}
                activePageNumber={activePageNumber}
                onPageClick={setActivePageNumber}
                onReset={closeDetail}
              />
            </div>
          </div>

        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0 animate-fade-in">
      <div className="w-full flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden h-full min-h-0">

        {/* Header */}
        <div className="flex-none px-6 py-5 border-b border-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500 to-teal-500 flex items-center justify-center shadow-sm">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">Claims Management</h2>
              <p className="text-sm text-slate-400">View and manage processed insurance claims</p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            {/* Search */}
            <div className="relative flex-1 md:w-64">
              <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search claims..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 transition-colors text-slate-700 placeholder-slate-400"
              />
            </div>

            {/* Sort */}
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="py-2.5 pl-4 pr-8 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-400 appearance-none cursor-pointer text-slate-700 font-medium"
              style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 24 24\' stroke=\'%2394a3b8\'%3E%3Cpath stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'2\' d=\'M19 9l-7 7-7-7\'%3E%3C/path%3E%3C/svg%3E")', backgroundPosition: 'right 0.6rem center', backgroundRepeat: 'no-repeat', backgroundSize: '0.9em' }}
            >
              <option>Newest First</option>
              <option>Oldest First</option>
            </select>

            {/* Refresh */}
            <button
              onClick={() => fetchHistory()}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>

            </button>
          </div>
        </div>

        {/* Body */}
        {loading ? (
          <div className="flex-1 p-8 flex flex-col gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="skeleton h-12 rounded-xl" />
            ))}
          </div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center text-rose-500 text-sm">{error}</div>
        ) : claims.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 p-8">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
              <svg className="w-7 h-7 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
            </div>
            <p className="text-slate-500 font-medium">No claims found</p>
            <p className="text-slate-400 text-sm">Upload a document to get started.</p>
          </div>
        ) : (
          <div className="overflow-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3.5">Claim ID</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Stage</th>
                  <th className="px-5 py-3.5">Time Taken</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {(() => {
                  const filteredAndSortedClaims = claims
                    .filter(claim => {
                      const matchesSearch = claim.claimId.toLowerCase().includes(searchQuery.toLowerCase());
                      const matchesStatus = statusFilter === 'All Status' || claim.processingStatus === statusFilter;
                      return matchesSearch && matchesStatus;
                    })
                    .sort((a, b) => {
                      const dateA = new Date(a.updatedAt || (a as any).createdAt || 0).getTime();
                      const dateB = new Date(b.updatedAt || (b as any).createdAt || 0).getTime();
                      return sortOrder === 'Newest First' ? dateB - dateA : dateA - dateB;
                    });

                  const currentClaims = filteredAndSortedClaims.slice(
                    (currentPage - 1) * rowsPerPage,
                    currentPage * rowsPerPage
                  );

                  if (currentClaims.length === 0) {
                    return (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-slate-400 text-sm">
                          No claims match your search.
                        </td>
                      </tr>
                    );
                  }

                  return currentClaims.map((claim) => (
                    <tr key={claim.claimId} className="hover:bg-slate-50 transition-colors group">
                      <td className="px-5 py-4 font-mono text-sm text-slate-700">{claim.claimId}</td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${claim.processingStatus === 'Completed'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : claim.processingStatus === 'Failed'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${claim.processingStatus === 'Completed' ? 'bg-emerald-500' :
                            claim.processingStatus === 'Failed' ? 'bg-rose-500' : 'bg-amber-500'
                            }`} />
                          {claim.processingStatus}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-500 capitalize">{claim.currentStage || '—'}</td>
                      <td className="px-5 py-4 text-sm text-slate-500">
                        {claim.elapsedTime ? `${claim.elapsedTime.toFixed(1)}s` : '—'}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-500">
                        {formatDate(claim.updatedAt || (claim as any).createdAt)}
                      </td>
                      <td className="px-5 py-4">
                        <button
                          onClick={async () => {
                            try {
                              const fullClaim = await api.getClaim(claim.claimId);
                              setSelectedClaim(fullClaim);
                              setActivePageNumber(1);
                              try {
                                const pdfBlob = await api.getPdf(claim.claimId);
                                setSelectedPdfUrl(URL.createObjectURL(pdfBlob));
                              } catch (e) {
                                console.warn('Could not load PDF', e);
                              }
                            } catch (err) {
                              console.error('Failed to load full claim', err);
                              alert('Failed to load claim details.');
                            }
                          }}
                          disabled={claim.processingStatus !== 'Completed'}
                          className="px-3.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 hover:border-indigo-300 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                        >
                          View Results
                        </button>
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && claims.length > 0 && (
          <div className="flex-none px-6 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => setRowsPerPage(Number(e.target.value))}
                className="bg-white border border-slate-200 text-xs text-slate-700 font-medium rounded-lg px-2 py-1 focus:outline-none cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>

            <div className="text-xs text-slate-500 font-medium">
              {(() => {
                const totalFiltered = claims.filter(claim =>
                  (statusFilter === 'All Status' || claim.processingStatus === statusFilter) &&
                  claim.claimId.toLowerCase().includes(searchQuery.toLowerCase())
                ).length;
                const start = (currentPage - 1) * rowsPerPage + 1;
                const end = Math.min(currentPage * rowsPerPage, totalFiltered);
                return totalFiltered === 0 ? '0 of 0' : `${start}–${end} of ${totalFiltered}`;
              })()}
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:border-slate-200 border border-transparent disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
              </button>
              <button
                onClick={() => setCurrentPage(p => p + 1)}
                disabled={(() => {
                  const totalFiltered = claims.filter(claim =>
                    (statusFilter === 'All Status' || claim.processingStatus === statusFilter) &&
                    claim.claimId.toLowerCase().includes(searchQuery.toLowerCase())
                  ).length;
                  return currentPage >= Math.ceil(totalFiltered / rowsPerPage);
                })()}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:border-slate-200 border border-transparent disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
