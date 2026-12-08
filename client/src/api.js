import {
  standaloneEngine,
  generateBrowserDocxBlob,
  generateBrowserPptxBlob,
  openBrowserPrintPdf,
} from './standaloneEngine.js';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

let backendAvailable = null;

async function checkBackend() {
  if (backendAvailable !== null) return backendAvailable;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
    clearTimeout(timer);
    backendAvailable = res.ok && (res.headers.get('content-type') || '').includes('application/json');
  } catch {
    backendAvailable = false;
  }
  return backendAvailable;
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => ({}));
      message = data.error || message;
    } else {
      message = (await res.text().catch(() => '')) || message;
    }
    throw new Error(message);
  }
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res;
}

export const api = {
  isStandalone: () => backendAvailable === false,
  getDashboard: async () => ((await checkBackend()) ? request('/dashboard') : standaloneEngine.getDashboard()),
  getTemplates: async () => ((await checkBackend()) ? request('/documents/templates') : standaloneEngine.getTemplates()),
  getProject: async (id) => ((await checkBackend()) ? request(`/projects/${id}`) : standaloneEngine.getProject(id)),
  createSampleProject: async (ownerName) =>
    (await checkBackend())
      ? request('/projects/create-sample', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ownerName }),
        })
      : standaloneEngine.createSampleProject(ownerName),
  uploadProjectZip: async (formData) =>
    (await checkBackend())
      ? request('/projects/upload-zip', { method: 'POST', body: formData })
      : standaloneEngine.uploadProjectZip(formData),
  connectGithub: async (payload) =>
    (await checkBackend())
      ? request('/projects/connect-github', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : standaloneEngine.connectGithub(payload),
  pushProjectZip: async (projectId, formData) =>
    (await checkBackend())
      ? request(`/projects/${projectId}/push-zip`, { method: 'POST', body: formData })
      : standaloneEngine.pushProjectZip(projectId, formData),
  saveExplanation: async (projectId, payload) =>
    (await checkBackend())
      ? request(`/projects/${projectId}/explanation`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : standaloneEngine.saveExplanation(projectId, payload),
  generateDocument: async (projectId, payload) =>
    (await checkBackend())
      ? request(`/projects/${projectId}/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : standaloneEngine.generateDocument(projectId, payload),
  getJob: async (jobId) => ((await checkBackend()) ? request(`/jobs/${jobId}`) : standaloneEngine.getJob(jobId)),
  listDocuments: async (params = {}) => {
    if (!(await checkBackend())) return standaloneEngine.listDocuments(params);
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return request(`/documents${qs ? `?${qs}` : ''}`);
  },
  getDocument: async (id) => ((await checkBackend()) ? request(`/documents/${id}`) : standaloneEngine.getDocument(id)),
  updateDocument: async (id, payload) =>
    (await checkBackend())
      ? request(`/documents/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : standaloneEngine.updateDocument(id, payload),
  reviewDocument: async (id, reviewerName) =>
    (await checkBackend())
      ? request(`/documents/${id}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviewed: true, reviewerName }),
        })
      : standaloneEngine.reviewDocument(id, reviewerName),
  deleteDocument: async (id) =>
    (await checkBackend())
      ? request(`/documents/${id}`, { method: 'DELETE' })
      : standaloneEngine.deleteDocument(id),
  simulateGithubWebhook: async (payload) =>
    (await checkBackend())
      ? request('/webhooks/github', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : standaloneEngine.simulateGithubWebhook(payload),
  exportUrl: (id, format) => `${API_BASE}/documents/${id}/export/${format}`,
  exportStandaloneDocx: async (doc) => {
    const blob = await generateBrowserDocxBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(doc.title || 'document').replace(/[^a-zA-Z0-9_-]+/g, '_')}_v${doc.versionNumber}.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  exportStandalonePdf: async (doc) => openBrowserPrintPdf(doc),
  exportStandalonePptx: async (doc) => {
    const blob = await generateBrowserPptxBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(doc.title || 'presentation').replace(/[^a-zA-Z0-9_-]+/g, '_')}_v${doc.versionNumber}.pptx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
