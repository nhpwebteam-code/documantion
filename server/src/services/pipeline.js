import { v4 as uuidv4 } from 'uuid';
import { store } from '../db/store.js';
import { summarizeModules } from './llmSummarizer.js';
import { generateMermaidDiagrams } from './diagramGenerator.js';
import { generateStructuredDocument, getDocTypeMeta } from './templates.js';

export async function runGenerationPipeline(payload, reportProgress = () => {}) {
  const { projectId, docType = 'project-report', pushTrigger = 'manual', commitSha = '', fontFamily = 'Times New Roman' } = payload;

  const project = await store.getProject(projectId);
  if (!project) {
    throw new Error(`Project ${projectId} not found`);
  }

  const codeFacts = project.latestCodeFacts || {
    projectName: project.name,
    fileCount: 0,
    directoryTree: '',
    techStack: [],
    routes: [],
    models: [],
    functions: [],
    modules: [],
    envVariables: [],
    keySnippets: [],
  };

  reportProgress(25, 'Summarizing codebase modules with grounded prompts');
  const moduleSummaries = await summarizeModules(codeFacts, project.explanation || {});

  reportProgress(55, 'Generating Mermaid architecture, ER, sequence & use-case diagrams');
  const diagrams = generateMermaidDiagrams(codeFacts, project.explanation || {});

  reportProgress(80, 'Populating academic document template');
  const generated = generateStructuredDocument({
    project,
    docType,
    codeFacts,
    moduleSummaries,
    diagrams,
  });

  const existingVersions = await store.listDocuments({ projectId, docType: generated.docType });
  const nextVersionNumber =
    existingVersions.reduce((max, d) => Math.max(max, d.versionNumber || 0), 0) + 1;

  const docMeta = getDocTypeMeta(generated.docType);
  const docId = uuidv4();

  const savedDoc = await store.saveDocument({
    id: docId,
    projectId,
    docType: generated.docType,
    title: generated.title,
    portal: generated.portal,
    versionNumber: nextVersionNumber,
    pushTrigger,
    commitSha,
    status: 'draft',
    reviewed: false,
    reviewedAt: null,
    reviewedBy: '',
    fontFamily: fontFamily === 'Arial' ? 'Arial' : 'Times New Roman',
    codeFactsSnapshot: codeFacts,
    moduleSummaries,
    diagrams,
    frontMatter: generated.frontMatter,
    chapters: generated.chapters,
    htmlContent: generated.htmlContent,
    todoCount: generated.todoCount,
    todos: generated.todos,
    exportHistory: [],
  });

  await store.saveProject({
    ...project,
    latestVersionNumber: Math.max(project.latestVersionNumber || 0, nextVersionNumber),
  });

  await store.addActivity({
    id: uuidv4(),
    projectId,
    documentId: docId,
    fileName: `${project.name} - ${docMeta.name} (v${nextVersionNumber})`,
    actor: project.ownerName || 'Student',
    portal: generated.portal === 'employee' ? 'Employee' : 'Student',
    action: pushTrigger === 'github-webhook' ? 'Auto-versioned via GitHub Push' : 'Generated Draft',
    createdAtIso: new Date().toISOString(),
  });

  reportProgress(100, 'Draft ready for review', { documentId: docId });
  return savedDoc;
}
