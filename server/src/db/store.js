import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { ProjectModel, DocumentVersionModel, ActivityModel } from './models.js';

const STORE_FILE = path.join(env.dataDir, 'docuhub-db.json');

let usingMongo = false;
let localDb = {
  projects: [],
  documents: [],
  activities: [],
};

function loadLocalDb() {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      localDb = {
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      };
    }
  } catch {
    localDb = { projects: [], documents: [], activities: [] };
  }
}

function saveLocalDb() {
  fs.writeFileSync(STORE_FILE, JSON.stringify(localDb, null, 2), 'utf8');
}

export async function initDatabase() {
  loadLocalDb();
  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 2000,
    });
    usingMongo = true;
    console.log('[DB] Connected to MongoDB:', env.mongodbUri);
  } catch (err) {
    usingMongo = false;
    console.log('[DB] MongoDB not reachable, using local JSON store:', STORE_FILE);
  }
  return { mode: usingMongo ? 'mongodb' : 'local-json' };
}

export function getDbMode() {
  return usingMongo ? 'mongodb' : 'local-json';
}

export const store = {
  async listProjects() {
    if (usingMongo) {
      return ProjectModel.find({}).sort({ updatedAt: -1 }).lean();
    }
    return [...localDb.projects].sort(
      (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
    );
  },

  async getProject(id) {
    if (usingMongo) {
      return ProjectModel.findOne({ id }).lean();
    }
    return localDb.projects.find((p) => p.id === id) || null;
  },

  async findProjectByRepoUrl(repoUrl) {
    const normalized = (repoUrl || '').trim().replace(/\.git$/i, '').toLowerCase();
    if (!normalized) return null;
    const all = await this.listProjects();
    return (
      all.find(
        (p) => (p.repoUrl || '').trim().replace(/\.git$/i, '').toLowerCase() === normalized
      ) || null
    );
  },

  async saveProject(project) {
    const now = new Date().toISOString();
    const record = { ...project, updatedAt: now, createdAt: project.createdAt || now };
    if (usingMongo) {
      return ProjectModel.findOneAndUpdate({ id: record.id }, record, {
        upsert: true,
        new: true,
      }).lean();
    }
    const idx = localDb.projects.findIndex((p) => p.id === record.id);
    if (idx >= 0) {
      localDb.projects[idx] = record;
    } else {
      localDb.projects.unshift(record);
    }
    saveLocalDb();
    return record;
  },

  async listDocuments(filter = {}) {
    if (usingMongo) {
      const q = {};
      if (filter.projectId) q.projectId = filter.projectId;
      if (filter.portal) q.portal = filter.portal;
      if (filter.docType) q.docType = filter.docType;
      return DocumentVersionModel.find(q).sort({ versionNumber: -1, updatedAt: -1 }).lean();
    }
    return localDb.documents
      .filter((d) => {
        if (filter.projectId && d.projectId !== filter.projectId) return false;
        if (filter.portal && d.portal !== filter.portal) return false;
        if (filter.docType && d.docType !== filter.docType) return false;
        return true;
      })
      .sort((a, b) => {
        if (b.versionNumber !== a.versionNumber) return (b.versionNumber || 0) - (a.versionNumber || 0);
        return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
      });
  },

  async getDocument(id) {
    if (usingMongo) {
      return DocumentVersionModel.findOne({ id }).lean();
    }
    return localDb.documents.find((d) => d.id === id) || null;
  },

  async saveDocument(doc) {
    const now = new Date().toISOString();
    const record = { ...doc, updatedAt: now, createdAt: doc.createdAt || now };
    if (usingMongo) {
      return DocumentVersionModel.findOneAndUpdate({ id: record.id }, record, {
        upsert: true,
        new: true,
      }).lean();
    }
    const idx = localDb.documents.findIndex((d) => d.id === record.id);
    if (idx >= 0) {
      localDb.documents[idx] = record;
    } else {
      localDb.documents.unshift(record);
    }
    saveLocalDb();
    return record;
  },

  async deleteDocument(id) {
    if (usingMongo) {
      await DocumentVersionModel.deleteOne({ id });
      return true;
    }
    localDb.documents = localDb.documents.filter((d) => d.id !== id);
    saveLocalDb();
    return true;
  },

  async listActivities(limit = 20) {
    if (usingMongo) {
      return ActivityModel.find({}).sort({ createdAtIso: -1 }).limit(limit).lean();
    }
    return [...localDb.activities]
      .sort((a, b) => new Date(b.createdAtIso) - new Date(a.createdAtIso))
      .slice(0, limit);
  },

  async addActivity(activity) {
    const record = {
      ...activity,
      createdAtIso: activity.createdAtIso || new Date().toISOString(),
    };
    if (usingMongo) {
      await ActivityModel.create(record);
      return record;
    }
    localDb.activities.unshift(record);
    localDb.activities = localDb.activities.slice(0, 100);
    saveLocalDb();
    return record;
  },
};
