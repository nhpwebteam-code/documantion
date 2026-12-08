import mongoose from 'mongoose';

const ProjectSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    portal: { type: String, enum: ['student', 'employee'], default: 'student' },
    sourceType: { type: String, enum: ['zip', 'github', 'sample'], default: 'zip' },
    repoUrl: { type: String, default: '' },
    branch: { type: String, default: 'main' },
    ownerName: { type: String, default: 'Student' },
    institution: { type: String, default: '' },
    department: { type: String, default: '' },
    guideName: { type: String, default: '' },
    rollNumber: { type: String, default: '' },
    academicYear: { type: String, default: '2026-2027' },
    explanation: {
      summary: { type: String, default: '' },
      purpose: { type: String, default: '' },
      targetUsers: { type: String, default: '' },
      modulesSummary: { type: String, default: '' },
      technologiesNote: { type: String, default: '' },
      deploymentNote: { type: String, default: '' },
      testingNote: { type: String, default: '' },
    },
    questionnaire: {
      questions: { type: Array, default: [] },
      answers: { type: Object, default: {} },
    },
    latestCodeFacts: { type: Object, default: null },
    latestVersionNumber: { type: Number, default: 0 },
    webhookEvents: { type: Array, default: [] },
  },
  { timestamps: true }
);

const DocumentVersionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    projectId: { type: String, required: true, index: true },
    docType: { type: String, required: true },
    title: { type: String, required: true },
    portal: { type: String, enum: ['student', 'employee'], default: 'student' },
    versionNumber: { type: Number, required: true },
    pushTrigger: { type: String, default: 'manual' },
    commitSha: { type: String, default: '' },
    status: {
      type: String,
      enum: ['queued', 'processing', 'draft', 'reviewed', 'exported', 'failed'],
      default: 'draft',
    },
    reviewed: { type: Boolean, default: false },
    reviewedAt: { type: String, default: null },
    reviewedBy: { type: String, default: '' },
    fontFamily: { type: String, enum: ['Times New Roman', 'Arial'], default: 'Times New Roman' },
    codeFactsSnapshot: { type: Object, default: null },
    moduleSummaries: { type: Array, default: [] },
    diagrams: { type: Object, default: {} },
    frontMatter: { type: Object, default: {} },
    chapters: { type: Array, default: [] },
    htmlContent: { type: String, default: '' },
    todoCount: { type: Number, default: 0 },
    todos: { type: Array, default: [] },
    exportHistory: { type: Array, default: [] },
  },
  { timestamps: true }
);

const ActivitySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    projectId: { type: String, default: '' },
    documentId: { type: String, default: '' },
    fileName: { type: String, required: true },
    actor: { type: String, default: 'Student' },
    portal: { type: String, enum: ['Student', 'Employee'], default: 'Student' },
    action: { type: String, default: 'Generated' },
    createdAtIso: { type: String, required: true },
  },
  { timestamps: true }
);

export const ProjectModel =
  mongoose.models.Project || mongoose.model('Project', ProjectSchema);
export const DocumentVersionModel =
  mongoose.models.DocumentVersion || mongoose.model('DocumentVersion', DocumentVersionSchema);
export const ActivityModel =
  mongoose.models.Activity || mongoose.model('Activity', ActivitySchema);
