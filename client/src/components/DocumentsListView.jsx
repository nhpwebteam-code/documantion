import React from 'react';
import { FileText, Trash2, CheckCircle2, Clock, Search as SearchIcon } from 'lucide-react';
import { Reveal } from './Reveal.jsx';

export function DocumentsListView({
  documents = [],
  searchQuery = '',
  onSearchChange,
  onOpenDocument,
  onDeleteDocument,
  onCreateNew,
}) {
  const filtered = documents.filter((d) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (d.title || '').toLowerCase().includes(q) ||
      (d.docType || '').toLowerCase().includes(q) ||
      (d.portal || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Documents</h1>
          <p className="text-xs text-slate-500">
            All generated versions across your uploaded projects (previous edits are never overwritten).
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter by title or type..."
              className="rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="rounded-full bg-[#0F0F13] px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            + New Document
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FileText className="mx-auto mb-3 h-8 w-8 text-slate-400" />
          <p className="text-sm font-semibold text-slate-800">No documents found</p>
          <p className="mt-1 text-xs text-slate-500">
            Upload a project zip or load the sample MERN project in Student Portal to generate your first draft.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((doc, idx) => (
            <Reveal key={doc.id} delay={Math.min(idx * 50, 250)}>
            <div
              className="flex h-full flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-orange-200 hover:shadow-md"
            >
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-orange-700">
                    v{doc.versionNumber} • {doc.docType}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      doc.reviewed
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {doc.reviewed ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Reviewed
                      </>
                    ) : (
                      <>
                        <Clock className="h-3 w-3" /> Pending Review
                      </>
                    )}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{doc.title}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Font: {doc.fontFamily} • {doc.todoCount || 0} TODO item(s)
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenDocument(doc.id)}
                  className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                >
                  Open Document →
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteDocument(doc.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete version"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            </Reveal>
          ))}
        </div>
      )}
    </div>
  );
}
