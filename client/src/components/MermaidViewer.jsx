import React, { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';
import { Code2, Copy, Check } from 'lucide-react';

mermaid.initialize({
  startOnLoad: false,
  theme: 'default',
  securityLevel: 'loose',
});

export function MermaidViewer({ title, caption, code }) {
  const uid = useId().replace(/:/g, '_');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      if (!code) return;
      try {
        setError('');
        const { svg: rendered } = await mermaid.render(`mmd_${uid}_${Date.now()}`, code);
        if (!cancelled) setSvg(rendered);
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Unable to render diagram');
      }
    }
    render();
    return () => {
      cancelled = true;
    };
  }, [code, uid]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
          {caption && <p className="text-xs text-slate-500">{caption}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCode((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <Code2 className="h-3.5 w-3.5" />
            {showCode ? 'Preview' : 'Mermaid Code'}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      {showCode ? (
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
          {code}
        </pre>
      ) : error ? (
        <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
          Diagram preview fallback: {error}
          <pre className="mt-2 overflow-x-auto font-mono text-[11px]">{code}</pre>
        </div>
      ) : (
        <div
          className="flex min-h-[160px] items-center justify-center overflow-x-auto rounded-lg bg-slate-50/70 p-3"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </div>
  );
}
