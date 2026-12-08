import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { createSampleMernProjectOnDisk } from '../src/services/sampleProject.js';
import { analyzeCodeDirectory } from '../src/services/codeParser.js';
import { generateFollowUpQuestions } from '../src/services/questionnaire.js';
import { summarizeModules } from '../src/services/llmSummarizer.js';
import { generateMermaidDiagrams } from '../src/services/diagramGenerator.js';
import { generateStructuredDocument } from '../src/services/templates.js';
import { parseHtmlToBlocks } from '../src/services/docBlocks.js';
import { exportDocumentToDocx } from '../src/services/exportDocx.js';
import { exportDocumentToPdf } from '../src/services/exportPdf.js';
import { exportDocumentToPptx } from '../src/services/exportPptx.js';

test('Full documentation pipeline: parse -> summarize -> diagrams -> template -> DOCX & PDF', async () => {
  const sampleDir = createSampleMernProjectOnDisk();
  try {
    const codeFacts = analyzeCodeDirectory(sampleDir, 'Campus Hostel Portal');
    assert.ok(codeFacts.fileCount >= 7, 'Should analyze sample project files');
    assert.ok(codeFacts.routes.length >= 5, 'Should extract Express routes');
    assert.ok(codeFacts.models.length >= 2, 'Should extract Mongoose models');
    assert.ok(codeFacts.techStack.includes('React'));
    assert.ok(codeFacts.techStack.includes('Express.js'));
    assert.ok(codeFacts.techStack.includes('MongoDB / Mongoose'));

    const questions = generateFollowUpQuestions(codeFacts, { summary: 'Hostel app' }, {});
    assert.ok(questions.length >= 3, 'Should generate follow-up questions for missing info');

    const summaries = await summarizeModules(codeFacts, {});
    assert.ok(summaries.length >= 3, 'Should summarize detected modules');

    const diagrams = generateMermaidDiagrams(codeFacts, { targetUsers: 'Students, Wardens' });
    assert.ok(diagrams.architecture.code.includes('flowchart TD'));
    assert.ok(diagrams.dfd.code.includes('flowchart LR'));
    assert.ok(diagrams.useCase.code.includes('flowchart LR'));
    assert.ok(diagrams.activity.code.includes('flowchart TD'));
    assert.ok(diagrams.sequence.code.includes('sequenceDiagram'));
    assert.ok(diagrams.classDiagram.code.includes('classDiagram'));
    assert.ok(diagrams.er.code.includes('erDiagram'));

    const project = {
      id: 'test-proj',
      name: 'Campus Hostel Portal',
      ownerName: 'Student',
      rollNumber: '22CSE041',
      department: 'Computer Science & Engineering',
      institution: 'Demo Institute',
      guideName: 'Dr. S. Rao',
      academicYear: '2026-2027',
      explanation: { summary: 'Hostel complaint management portal' },
      questionnaire: { answers: {} },
    };

    const structured = generateStructuredDocument({
      project,
      docType: 'project-report',
      codeFacts,
      moduleSummaries: summaries,
      diagrams,
    });

    assert.ok(structured.htmlContent.includes('1. INTRODUCTION'));
    assert.ok(structured.htmlContent.includes('4. SYSTEM DESIGN'));
    assert.ok(structured.htmlContent.includes('10. FUTURE SCOPE'));
    assert.ok(structured.todoCount >= 1, 'Should flag missing parts with TODO: student to confirm');

    // Simulate TipTap edit
    const editedHtml = structured.htmlContent.replace(
      '1.1 Introduction to the Project',
      '1.1 Introduction to the Project (Edited by Student)'
    );
    const parsedBlocks = parseHtmlToBlocks(editedHtml, diagrams);
    assert.ok(
      parsedBlocks.some(
        (b) => b.type === 'section' && b.text === '1.1 Introduction to the Project (Edited by Student)'
      )
    );

    const docRecord = {
      id: 'doc-1',
      title: structured.title,
      versionNumber: 1,
      fontFamily: 'Times New Roman',
      frontMatter: structured.frontMatter,
      diagrams,
      htmlContent: editedHtml,
    };

    const docxBuffer = await exportDocumentToDocx(docRecord);
    assert.ok(Buffer.isBuffer(docxBuffer) && docxBuffer.length > 5000, 'DOCX buffer should be generated');
    assert.equal(docxBuffer.subarray(0, 2).toString('utf8'), 'PK', 'DOCX should be valid ZIP/OOXML');

    const pdfBuffer = await exportDocumentToPdf(docRecord);
    assert.ok(Buffer.isBuffer(pdfBuffer) && pdfBuffer.length > 5000, 'PDF buffer should be generated');
    assert.equal(pdfBuffer.subarray(0, 5).toString('utf8'), '%PDF-', 'PDF should start with %PDF-');

    const pdfDoc = await PDFDocument.load(pdfBuffer);
    assert.ok(pdfDoc.getPageCount() >= 5, 'PDF should include front pages (Roman) + chapter pages (Arabic)');

    const pptxBuffer = await exportDocumentToPptx(docRecord);
    assert.ok(Buffer.isBuffer(pptxBuffer) && pptxBuffer.length > 5000, 'PPTX buffer should be generated');
    assert.equal(pptxBuffer.subarray(0, 2).toString('utf8'), 'PK', 'PPTX should be valid OOXML zip');

    const synopsisDoc = generateStructuredDocument({ project, docType: 'synopsis', codeFacts, moduleSummaries: summaries, diagrams });
    const srsDoc = generateStructuredDocument({ project, docType: 'srs', codeFacts, moduleSummaries: summaries, diagrams });
    const pptDoc = generateStructuredDocument({ project, docType: 'ppt', codeFacts, moduleSummaries: summaries, diagrams });
    assert.notEqual(synopsisDoc.htmlContent, structured.htmlContent, 'Synopsis should differ from Project Report');
    assert.notEqual(srsDoc.htmlContent, synopsisDoc.htmlContent, 'SRS should differ from Synopsis');
    assert.ok(pptDoc.htmlContent.includes('Slide 1'), 'PPT doc should contain slides');
  } finally {
    fs.rmSync(sampleDir, { recursive: true, force: true });
  }
});
