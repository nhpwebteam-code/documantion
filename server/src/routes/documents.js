import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { store } from '../db/store.js';
import { ACADEMIC_FORMAT_SPEC, extractTodoMarkers } from '../services/docBlocks.js';
import { EMPLOYEE_DOC_TYPES, STUDENT_DOC_TYPES } from '../services/templates.js';
import { exportDocumentToDocx } from '../services/exportDocx.js';
import { exportDocumentToPdf } from '../services/exportPdf.js';
import { exportDocumentToPptx } from '../services/exportPptx.js';

const router = express.Router();

router.get('/templates', (req, res) => {
  res.json({
    studentDocuments: STUDENT_DOC_TYPES,
    employeeDocuments: EMPLOYEE_DOC_TYPES,
    academicFormatSpec: ACADEMIC_FORMAT_SPEC,
  });
});

router.get('/', async (req, res) => {
  const { portal, projectId, docType, q } = req.query;
  let docs = await store.listDocuments({ portal, projectId, docType });
  if (q && String(q).trim()) {
    const needle = String(q).trim().toLowerCase();
    docs = docs.filter(
      (d) =>
        (d.title || '').toLowerCase().includes(needle) ||
        (d.docType || '').toLowerCase().includes(needle)
    );
  }
  res.json({ documents: docs });
});

router.get('/:id', async (req, res) => {
  const doc = await store.getDocument(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Document version not found' });
  res.json({ document: doc });
});

router.put('/:id', async (req, res) => {
  const doc = await store.getDocument(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Document version not found' });

  const { htmlContent, fontFamily, frontMatter, title } = req.body || {};
  const nextHtml = typeof htmlContent === 'string' ? htmlContent : doc.htmlContent;
  const nextFrontMatter = frontMatter ? { ...(doc.frontMatter || {}), ...frontMatter } : doc.frontMatter;
  const todos = extractTodoMarkers(`${nextHtml}\n${nextFrontMatter?.abstract || ''}`);

  const updated = await store.saveDocument({
    ...doc,
    title: title || doc.title,
    fontFamily: fontFamily === 'Arial' ? 'Arial' : fontFamily === 'Times New Roman' ? 'Times New Roman' : doc.fontFamily,
    frontMatter: nextFrontMatter,
    htmlContent: nextHtml,
    todos,
    todoCount: todos.length,
    // If edited after review, require quick re-confirmation before export
    reviewed: false,
    status: 'draft',
  });

  res.json({ document: updated });
});

router.post('/:id/review', async (req, res) => {
  const doc = await store.getDocument(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Document version not found' });

  const { reviewed = true, reviewerName } = req.body || {};
  const updated = await store.saveDocument({
    ...doc,
    reviewed: Boolean(reviewed),
    reviewedAt: reviewed ? new Date().toISOString() : null,
    reviewedBy: reviewerName || doc.frontMatter?.authorName || 'Student',
    status: reviewed ? 'reviewed' : 'draft',
  });

  res.json({ document: updated });
});

router.get('/:id/export/docx', async (req, res) => {
  try {
    const doc = await store.getDocument(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    if (!doc.reviewed) {
      return res.status(403).json({
        error: 'Review required before export. Please review the draft and click "Mark Draft Reviewed" first.',
      });
    }

    const buffer = await exportDocumentToDocx(doc);
    const safeName = (doc.title || 'document').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `${safeName}_v${doc.versionNumber}.docx`;

    await store.saveDocument({
      ...doc,
      status: 'exported',
      exportHistory: [
        ...(doc.exportHistory || []),
        { format: 'docx', exportedAt: new Date().toISOString(), filename },
      ],
    });

    await store.addActivity({
      id: uuidv4(),
      projectId: doc.projectId,
      documentId: doc.id,
      fileName: filename,
      actor: doc.reviewedBy || 'Student',
      portal: doc.portal === 'employee' ? 'Employee' : 'Student',
      action: 'Exported DOCX',
      createdAtIso: new Date().toISOString(),
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'DOCX export failed' });
  }
});

router.get('/:id/export/pdf', async (req, res) => {
  try {
    const doc = await store.getDocument(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    if (!doc.reviewed) {
      return res.status(403).json({
        error: 'Review required before export. Please review the draft and click "Mark Draft Reviewed" first.',
      });
    }

    const buffer = await exportDocumentToPdf(doc);
    const safeName = (doc.title || 'document').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `${safeName}_v${doc.versionNumber}.pdf`;

    await store.saveDocument({
      ...doc,
      status: 'exported',
      exportHistory: [
        ...(doc.exportHistory || []),
        { format: 'pdf', exportedAt: new Date().toISOString(), filename },
      ],
    });

    await store.addActivity({
      id: uuidv4(),
      projectId: doc.projectId,
      documentId: doc.id,
      fileName: filename,
      actor: doc.reviewedBy || 'Student',
      portal: doc.portal === 'employee' ? 'Employee' : 'Student',
      action: 'Exported PDF',
      createdAtIso: new Date().toISOString(),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'PDF export failed' });
  }
});

router.get('/:id/export/pptx', async (req, res) => {
  try {
    const doc = await store.getDocument(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    if (!doc.reviewed) {
      return res.status(403).json({
        error: 'Review required before export. Please review the draft and click "Mark Draft Reviewed" first.',
      });
    }

    const buffer = await exportDocumentToPptx(doc);
    const safeName = (doc.title || 'presentation').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `${safeName}_v${doc.versionNumber}.pptx`;

    await store.saveDocument({
      ...doc,
      status: 'exported',
      exportHistory: [
        ...(doc.exportHistory || []),
        { format: 'pptx', exportedAt: new Date().toISOString(), filename },
      ],
    });

    await store.addActivity({
      id: uuidv4(),
      projectId: doc.projectId,
      documentId: doc.id,
      fileName: filename,
      actor: doc.reviewedBy || 'Student',
      portal: doc.portal === 'employee' ? 'Employee' : 'Student',
      action: 'Exported PPTX',
      createdAtIso: new Date().toISOString(),
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'PPTX export failed' });
  }
});

router.delete('/:id', async (req, res) => {
  await store.deleteDocument(req.params.id);
  res.json({ deleted: true });
});

export default router;
