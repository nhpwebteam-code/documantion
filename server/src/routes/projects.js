import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { store } from '../db/store.js';
import { enqueueDocJob } from '../queue/jobQueue.js';
import {
  analyzeCodeDirectory,
  cloneGithubRepo,
  extractZipToDir,
} from '../services/codeParser.js';
import { generateFollowUpQuestions } from '../services/questionnaire.js';
import { createSampleMernProjectOnDisk } from '../services/sampleProject.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

router.get('/', async (req, res) => {
  const projects = await store.listProjects();
  res.json({ projects });
});

router.get('/:id', async (req, res) => {
  const project = await store.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const versions = await store.listDocuments({ projectId: project.id });
  res.json({ project, versions });
});

router.post('/upload-zip', upload.single('archive'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a .zip file in field "archive".' });
    }
    const projectId = uuidv4();
    const extractBase = path.join(env.uploadsDir, projectId);
    const codeRoot = extractZipToDir(req.file.buffer, extractBase);
    const rawName = (req.body.name || req.file.originalname.replace(/\.zip$/i, '')).trim();
    const codeFacts = analyzeCodeDirectory(codeRoot, rawName);

    const explanation = {
      summary: req.body.summary || '',
      purpose: req.body.purpose || '',
      targetUsers: req.body.targetUsers || '',
      modulesSummary: req.body.modulesSummary || '',
      technologiesNote: req.body.technologiesNote || '',
      testingNote: req.body.testingNote || '',
    };

    const questions = generateFollowUpQuestions(codeFacts, explanation, {});
    const project = await store.saveProject({
      id: projectId,
      name: codeFacts.projectName || rawName || 'Uploaded Project',
      portal: req.body.portal === 'employee' ? 'employee' : 'student',
      sourceType: 'zip',
      repoUrl: req.body.repoUrl || '',
      branch: req.body.branch || 'main',
      ownerName: req.body.ownerName || 'Student',
      institution: req.body.institution || '',
      department: req.body.department || 'Department of Computer Science & Engineering',
      guideName: req.body.guideName || '',
      rollNumber: req.body.rollNumber || '',
      academicYear: req.body.academicYear || '2026-2027',
      explanation,
      questionnaire: { questions, answers: {} },
      latestCodeFacts: codeFacts,
      latestVersionNumber: 0,
      webhookEvents: [],
    });

    res.status(201).json({ project, codeFacts, questions });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to parse uploaded zip' });
  }
});

router.post('/connect-github', async (req, res) => {
  try {
    const { repoUrl, branch = 'main', name, ownerName, portal = 'student', summary = '' } = req.body || {};
    if (!repoUrl || !/^https?:\/\//i.test(repoUrl)) {
      return res.status(400).json({ error: 'Valid GitHub repository URL is required.' });
    }

    const projectId = uuidv4();
    const cloneDir = path.join(env.uploadsDir, projectId);
    await cloneGithubRepo(repoUrl, cloneDir, branch);

    const inferredFromUrl = repoUrl.split('/').filter(Boolean).pop()?.replace(/\.git$/i, '') || 'GitHub Project';
    const codeFacts = analyzeCodeDirectory(cloneDir, (name || inferredFromUrl).trim());
    const explanation = { summary, purpose: '', targetUsers: '', modulesSummary: '', technologiesNote: '', testingNote: '' };
    const questions = generateFollowUpQuestions(codeFacts, explanation, {});

    const project = await store.saveProject({
      id: projectId,
      name: codeFacts.projectName || inferredFromUrl,
      portal: portal === 'employee' ? 'employee' : 'student',
      sourceType: 'github',
      repoUrl: repoUrl.trim(),
      branch,
      ownerName: ownerName || 'Student',
      institution: req.body.institution || '',
      department: req.body.department || 'Department of Computer Science & Engineering',
      guideName: req.body.guideName || '',
      rollNumber: req.body.rollNumber || '',
      academicYear: req.body.academicYear || '2026-2027',
      explanation,
      questionnaire: { questions, answers: {} },
      latestCodeFacts: codeFacts,
      latestVersionNumber: 0,
      webhookEvents: [],
    });

    res.status(201).json({ project, codeFacts, questions });
  } catch (err) {
    res.status(500).json({
      error: `Failed to clone GitHub repository: ${err.message}. You can also upload a .zip archive.`,
    });
  }
});

router.post('/create-sample', async (req, res) => {
  try {
    const sampleDir = createSampleMernProjectOnDisk();
    const projectId = uuidv4();
    const codeFacts = analyzeCodeDirectory(sampleDir, 'Campus Hostel Portal');
    const explanation = {
      summary: 'Web portal for hostel students to submit maintenance complaints and wardens to assign technicians.',
      purpose: '',
      targetUsers: 'Students, Wardens, Maintenance Technicians',
      modulesSummary: '',
      technologiesNote: '',
      testingNote: '',
    };
    const questions = generateFollowUpQuestions(codeFacts, explanation, {});
    const project = await store.saveProject({
      id: projectId,
      name: 'Campus Hostel Portal',
      portal: 'student',
      sourceType: 'sample',
      repoUrl: 'https://github.com/demo/campus-hostel-portal',
      branch: 'main',
      ownerName: req.body?.ownerName || 'Student',
      institution: 'Institute of Engineering & Technology',
      department: 'Department of Computer Science & Engineering',
      guideName: 'Dr. S. Rao',
      rollNumber: '22CSE041',
      academicYear: '2026-2027',
      explanation,
      questionnaire: { questions, answers: {} },
      latestCodeFacts: codeFacts,
      latestVersionNumber: 0,
      webhookEvents: [],
    });
    res.status(201).json({ project, codeFacts, questions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/push-zip', upload.single('archive'), async (req, res) => {
  try {
    const project = await store.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (!req.file) return res.status(400).json({ error: 'Archive file is required' });

    const extractBase = path.join(env.uploadsDir, `${project.id}-push-${Date.now()}`);
    const codeRoot = extractZipToDir(req.file.buffer, extractBase);
    const codeFacts = analyzeCodeDirectory(codeRoot, project.name);
    const questions = generateFollowUpQuestions(
      codeFacts,
      project.explanation || {},
      project.questionnaire?.answers || {}
    );

    const updated = await store.saveProject({
      ...project,
      latestCodeFacts: codeFacts,
      questionnaire: {
        questions,
        answers: project.questionnaire?.answers || {},
      },
    });

    let job = null;
    if (req.body.autoGenerate === 'true' || req.body.docType) {
      const jobId = uuidv4();
      job = await enqueueDocJob(jobId, {
        projectId: project.id,
        docType: req.body.docType || 'project-report',
        pushTrigger: 'code-push-zip',
        fontFamily: req.body.fontFamily || 'Times New Roman',
      });
    }

    res.json({ project: updated, codeFacts, questions, job });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id/explanation', async (req, res) => {
  try {
    const project = await store.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { explanation = {}, answers = {}, metadata = {} } = req.body || {};
    const mergedExplanation = { ...(project.explanation || {}), ...explanation };
    const mergedAnswers = { ...(project.questionnaire?.answers || {}), ...answers };

    // Mirror questionnaire answers back into explanation fields
    for (const [k, v] of Object.entries(mergedAnswers)) {
      if (v && typeof v === 'string') {
        mergedExplanation[k] = v;
      }
    }

    const questions = generateFollowUpQuestions(
      project.latestCodeFacts,
      mergedExplanation,
      mergedAnswers
    );

    const updated = await store.saveProject({
      ...project,
      ownerName: metadata.ownerName ?? project.ownerName,
      institution: metadata.institution ?? project.institution,
      department: metadata.department ?? project.department,
      guideName: metadata.guideName ?? project.guideName,
      rollNumber: metadata.rollNumber ?? project.rollNumber,
      academicYear: metadata.academicYear ?? project.academicYear,
      explanation: mergedExplanation,
      questionnaire: {
        questions,
        answers: mergedAnswers,
      },
    });

    res.json({ project: updated, questions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/generate', async (req, res) => {
  try {
    const project = await store.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { docType = 'project-report', fontFamily = 'Times New Roman' } = req.body || {};
    const jobId = uuidv4();
    const job = await enqueueDocJob(jobId, {
      projectId: project.id,
      docType,
      pushTrigger: 'manual',
      fontFamily,
    });
    res.status(202).json({ job });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
