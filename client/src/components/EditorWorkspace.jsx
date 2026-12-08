import React, { useEffect, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Placeholder from '@tiptap/extension-placeholder';
import {
  ArrowLeft,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Highlighter,
  List,
  ListOrdered,
  Code,
  AlignLeft,
  AlignCenter,
  AlignJustify,
  Table as TableIcon,
  Save,
  CheckCircle2,
  Lock,
  Download,
  FileText,
  AlertTriangle,
  History,
  GitBranch,
  Eye,
  Pencil,
  Presentation,
} from 'lucide-react';
import { api } from '../api.js';
import { renderInlineDocumentHtml } from '../standaloneEngine.js';

export function EditorWorkspace({ documentId, onBack, onSelectVersion, onChanged }) {
  const [doc, setDoc] = useState(null);
  const [allVersions, setAllVersions] = useState([]);
  const [activeTab, setActiveTab] = useState('preview'); // 'preview' | 'editor' | 'frontmatter'
  const [renderedPreviewHtml, setRenderedPreviewHtml] = useState('');
  const [fontFamily, setFontFamily] = useState('Times New Roman');
  const [frontMatter, setFrontMatter] = useState({});
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      Highlight,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder: 'Write or edit your academic documentation...' }),
    ],
    content: '',
    editorProps: { attributes: { class: 'tiptap-academic' } },
    onUpdate: () => setDirty(true),
  });

  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;
    setError('');
    api
      .getDocument(documentId)
      .then(async (res) => {
        if (cancelled) return;
        const loaded = res.document;
        setDoc(loaded);
        setFontFamily(loaded.fontFamily || 'Times New Roman');
        setFrontMatter(loaded.frontMatter || {});
        setDirty(false);
        if (editor && loaded.htmlContent !== undefined) {
          editor.commands.setContent(loaded.htmlContent, false);
        }
        const inlineHtml = await renderInlineDocumentHtml(loaded);
        if (!cancelled) setRenderedPreviewHtml(inlineHtml);
        if (loaded.projectId) {
          const listRes = await api.listDocuments({
            projectId: loaded.projectId,
            docType: loaded.docType,
          });
          if (!cancelled) setAllVersions(listRes.documents || []);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, editor]);

  // Keep inline diagram preview synced whenever switching back to Preview tab
  useEffect(() => {
    if (activeTab !== 'preview' || !doc) return;
    let cancelled = false;
    const htmlToRender = editor ? editor.getHTML() : doc.htmlContent;
    renderInlineDocumentHtml({ ...doc, htmlContent: htmlToRender }).then((rendered) => {
      if (!cancelled) setRenderedPreviewHtml(rendered);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, doc, editor]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleSave = async () => {
    if (!doc || !editor) return;
    setSaving(true);
    setError('');
    try {
      const htmlContent = editor.getHTML();
      const res = await api.updateDocument(doc.id, { htmlContent, fontFamily, frontMatter });
      setDoc(res.document);
      setDirty(false);
      const inlineHtml = await renderInlineDocumentHtml(res.document);
      setRenderedPreviewHtml(inlineHtml);
      showToast('Draft saved. Please confirm review before exporting.');
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkReviewed = async () => {
    if (!doc) return;
    setReviewing(true);
    setError('');
    try {
      if (dirty && editor) {
        const updatedRes = await api.updateDocument(doc.id, {
          htmlContent: editor.getHTML(),
          fontFamily,
          frontMatter,
        });
        setDoc(updatedRes.document);
        setDirty(false);
      }
      const res = await api.reviewDocument(doc.id, frontMatter.authorName || 'Student');
      setDoc(res.document);
      showToast('Draft marked as reviewed — Word & PDF exports unlocked!');
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setReviewing(false);
    }
  };

  if (!doc) {
    return (
      <div className="rounded-3xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
        {error ? error : 'Loading document draft...'}
      </div>
    );
  }

  const canExport = Boolean(doc.reviewed) && !dirty;

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-zinc-200/80 bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-zinc-900">{doc.title}</h1>
              <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-orange-700">
                v{doc.versionNumber}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  canExport
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {canExport ? 'Reviewed & Exportable' : dirty ? 'Unsaved Edits' : 'Pending Review'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">
              A4 • 1.5&quot; Left Margin • Roman (i, ii) → Arabic (1, 2, 3) • Inline UML/DFD/ER Diagrams • {fontFamily}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={fontFamily}
            onChange={(e) => {
              setFontFamily(e.target.value);
              setDirty(true);
            }}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700"
          >
            <option value="Times New Roman">Times New Roman</option>
            <option value="Arial">Arial</option>
          </select>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Draft'}</span>
          </button>

          <button
            type="button"
            onClick={handleMarkReviewed}
            disabled={reviewing}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm ${
              canExport
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{canExport ? 'Reviewed ✓' : 'Mark Draft Reviewed'}</span>
          </button>

          <a
            href={canExport && !api.isStandalone() ? api.exportUrl(doc.id, 'docx') : undefined}
            onClick={async (e) => {
              if (!canExport) {
                e.preventDefault();
                setError('Review gate active: Save edits and click "Mark Draft Reviewed" before exporting.');
                return;
              }
              if (api.isStandalone()) {
                e.preventDefault();
                await api.exportStandaloneDocx(doc);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              canExport
                ? 'bg-[#0F0F13] text-white hover:bg-zinc-800'
                : 'cursor-not-allowed border border-zinc-200 bg-zinc-100 text-zinc-400'
            }`}
          >
            {canExport ? <Download className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>Word (.docx)</span>
          </a>

          <a
            href={canExport && !api.isStandalone() ? api.exportUrl(doc.id, 'pdf') : undefined}
            onClick={async (e) => {
              if (!canExport) {
                e.preventDefault();
                setError('Review gate active: Save edits and click "Mark Draft Reviewed" before exporting.');
                return;
              }
              if (api.isStandalone()) {
                e.preventDefault();
                try {
                  await api.exportStandalonePdf(doc);
                } catch (err) {
                  setError(err.message);
                }
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              canExport
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'cursor-not-allowed border border-zinc-200 bg-zinc-100 text-zinc-400'
            }`}
          >
            {canExport ? <FileText className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>PDF</span>
          </a>

          <a
            href={canExport && !api.isStandalone() ? api.exportUrl(doc.id, 'pptx') : undefined}
            onClick={async (e) => {
              if (!canExport) {
                e.preventDefault();
                setError('Review gate active: Save edits and click "Mark Draft Reviewed" before exporting.');
                return;
              }
              if (api.isStandalone()) {
                e.preventDefault();
                try {
                  await api.exportStandalonePptx(doc);
                } catch (err) {
                  setError(err.message);
                }
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              canExport
                ? 'bg-orange-600 text-white hover:bg-orange-700'
                : 'cursor-not-allowed border border-zinc-200 bg-zinc-100 text-zinc-400'
            }`}
          >
            {canExport ? <Presentation className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>PPT (.pptx)</span>
          </a>
        </div>
      </div>

      {toast && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Workspace Tabs + Main Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Document Preview (With Inline Diagrams) / TipTap Editor / Front Matter */}
        <div className="space-y-3 xl:col-span-9">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'preview'
                  ? 'bg-[#0F0F13] text-white shadow-sm'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Document Preview (With Inline Diagrams)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'editor'
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit Text (TipTap)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('frontmatter')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'frontmatter'
                  ? 'bg-[#0F0F13] text-white shadow-sm'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              Front Matter (Roman i, ii, iii)
            </button>
          </div>

          {activeTab === 'preview' && (
            <div key="preview" className="animate-tab-enter overflow-hidden rounded-3xl border border-zinc-200 bg-zinc-100/80 p-6 shadow-sm">
              <div
                className="tiptap-academic mx-auto max-w-[820px] rounded-xl border border-zinc-200 bg-white shadow-md"
                style={{
                  fontFamily: fontFamily === 'Arial' ? 'Arial, sans-serif' : '"Times New Roman", serif',
                  paddingTop: '48px',
                  paddingBottom: '48px',
                  paddingRight: '48px',
                  paddingLeft: '72px',
                }}
                dangerouslySetInnerHTML={{ __html: renderedPreviewHtml || doc.htmlContent || '' }}
              />
            </div>
          )}

          {activeTab === 'editor' && editor && (
            <div key="editor" className="animate-tab-enter overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center gap-1 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                  className={`rounded-lg px-2 py-1 text-xs font-bold ${
                    editor.isActive('heading', { level: 1 })
                      ? 'bg-orange-500 text-white'
                      : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  Chapter (16pt)
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                  className={`rounded-lg px-2 py-1 text-xs font-bold ${
                    editor.isActive('heading', { level: 2 })
                      ? 'bg-orange-500 text-white'
                      : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  Section (14pt)
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                  className={`rounded-lg px-2 py-1 text-xs font-bold ${
                    editor.isActive('heading', { level: 3 })
                      ? 'bg-orange-500 text-white'
                      : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  Sub (12pt)
                </button>
                <span className="mx-1 h-4 w-px bg-zinc-300" />
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive('bold') ? 'bg-orange-100 text-orange-700' : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive('italic') ? 'bg-orange-100 text-orange-700' : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleUnderline().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive('underline') ? 'bg-orange-100 text-orange-700' : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <UnderlineIcon className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleHighlight().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive('highlight') ? 'bg-amber-100 text-amber-800' : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <Highlighter className="h-3.5 w-3.5" />
                </button>
                <span className="mx-1 h-4 w-px bg-zinc-300" />
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleBulletList().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive('bulletList') ? 'bg-orange-100 text-orange-700' : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleOrderedList().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive('orderedList') ? 'bg-orange-100 text-orange-700' : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <ListOrdered className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive('codeBlock') ? 'bg-orange-100 text-orange-700' : 'text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <Code className="h-3.5 w-3.5" />
                </button>
                <span className="mx-1 h-4 w-px bg-zinc-300" />
                <button
                  type="button"
                  onClick={() => editor.chain().focus().setTextAlign('left').run()}
                  className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-200"
                >
                  <AlignLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().setTextAlign('center').run()}
                  className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-200"
                >
                  <AlignCenter className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                  className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-200"
                >
                  <AlignJustify className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
                  }
                  className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-200"
                >
                  <TableIcon className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="bg-zinc-100/80 p-6">
                <div
                  className="mx-auto max-w-[820px] rounded-xl border border-zinc-200 bg-white shadow-md"
                  style={{
                    fontFamily: fontFamily === 'Arial' ? 'Arial, sans-serif' : '"Times New Roman", serif',
                    paddingTop: '48px',
                    paddingBottom: '48px',
                    paddingRight: '48px',
                    paddingLeft: '72px',
                  }}
                >
                  <EditorContent editor={editor} />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'frontmatter' && (
            <div key="frontmatter" className="animate-tab-enter rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-zinc-900">
                Front Matter (Exported with Roman Numerals i, ii, iii)
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  ['documentTitle', 'Document Title'],
                  ['projectName', 'Project Name'],
                  ['authorName', 'Author / Student Name'],
                  ['rollNumber', 'Roll / Register Number'],
                  ['department', 'Department'],
                  ['institution', 'College / Institution'],
                  ['guideName', 'Faculty Guide'],
                  ['academicYear', 'Academic Year'],
                ].map(([field, label]) => (
                  <label key={field} className="block">
                    <span className="mb-1 block text-xs font-semibold text-zinc-600">{label}</span>
                    <input
                      type="text"
                      value={frontMatter[field] || ''}
                      onChange={(e) => {
                        setFrontMatter({ ...frontMatter, [field]: e.target.value });
                        setDirty(true);
                      }}
                      className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                    />
                  </label>
                ))}
              </div>
              <label className="mt-3 block">
                <span className="mb-1 block text-xs font-semibold text-zinc-600">Abstract</span>
                <textarea
                  rows={4}
                  value={frontMatter.abstract || ''}
                  onChange={(e) => {
                    setFrontMatter({ ...frontMatter, abstract: e.target.value });
                    setDirty(true);
                  }}
                  className="w-full rounded-xl border border-zinc-200 p-3 text-xs"
                />
              </label>
            </div>
          )}
        </div>

        {/* Right: Review Guardrail & Version History */}
        <div className="space-y-4 xl:col-span-3">
          <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-zinc-900">
                <AlertTriangle className="h-4 w-4 text-orange-500" />
                <span>Confirmation Checklist</span>
              </h3>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                {doc.todoCount || 0}
              </span>
            </div>
            <p className="mb-3 text-[11px] text-zinc-500">
              Items the code parser could not verify are marked{' '}
              <code>TODO: student to confirm</code> so nothing is fabricated.
            </p>
            {(doc.todos || []).length === 0 ? (
              <div className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
                All TODO markers resolved!
              </div>
            ) : (
              <ul className="max-h-60 space-y-2 overflow-y-auto text-[11px]">
                {doc.todos.map((t, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-amber-900"
                  >
                    {t}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-zinc-900">
              <History className="h-4 w-4 text-orange-500" />
              <span>Version History</span>
            </h3>
            <div className="space-y-2">
              {allVersions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectVersion(v.id)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                    v.id === doc.id
                      ? 'border-orange-500 bg-orange-50 font-semibold text-orange-950'
                      : 'border-zinc-100 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <GitBranch className="h-3.5 w-3.5" />
                      <span>Version {v.versionNumber}</span>
                    </div>
                    <span className="text-[10px] text-zinc-500">{v.pushTrigger}</span>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      v.reviewed ? 'bg-emerald-100 text-emerald-700' : 'bg-zinc-200 text-zinc-700'
                    }`}
                  >
                    {v.reviewed ? 'Reviewed' : 'Draft'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
