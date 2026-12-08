import fs from 'node:fs';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';

export function createSampleMernProjectOnDisk() {
  const sampleDir = path.join(env.uploadsDir, `sample-mern-${uuidv4().slice(0, 8)}`);
  fs.mkdirSync(path.join(sampleDir, 'server/models'), { recursive: true });
  fs.mkdirSync(path.join(sampleDir, 'server/routes'), { recursive: true });
  fs.mkdirSync(path.join(sampleDir, 'client/src/pages'), { recursive: true });

  fs.writeFileSync(
    path.join(sampleDir, 'package.json'),
    JSON.stringify(
      {
        name: 'campus-hostel-portal',
        version: '1.0.0',
        description: 'MERN stack hostel complaint and room allocation system',
        scripts: {
          dev: 'concurrently "npm run server" "npm run client"',
          server: 'node server/index.js',
          client: 'vite',
        },
        dependencies: {
          express: '^4.19.2',
          mongoose: '^8.4.0',
          jsonwebtoken: '^9.0.2',
          bcryptjs: '^2.4.3',
          react: '^18.3.1',
          tailwindcss: '^3.4.4',
        },
      },
      null,
      2
    )
  );

  fs.writeFileSync(
    path.join(sampleDir, 'README.md'),
    '# Campus Hostel Portal\n\nA React + Node.js + Express + MongoDB application for managing student hostel complaints, room allocations, and maintenance staff assignments.\n'
  );

  fs.writeFileSync(
    path.join(sampleDir, '.env.example'),
    'PORT=5000\nMONGO_URI=mongodb://localhost:27017/hostel\nJWT_SECRET=supersecret\n'
  );

  fs.writeFileSync(
    path.join(sampleDir, 'server/models/User.js'),
    `import mongoose from 'mongoose';
const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  role: { type: String, enum: ['student', 'warden', 'technician'], default: 'student' },
  roomNumber: { type: String }
}, { timestamps: true });
export default mongoose.model('User', UserSchema);
`
  );

  fs.writeFileSync(
    path.join(sampleDir, 'server/models/Complaint.js'),
    `import mongoose from 'mongoose';
const ComplaintSchema = new mongoose.Schema({
  title: { type: String, required: true },
  category: { type: String, required: true },
  status: { type: String, enum: ['open', 'assigned', 'resolved'], default: 'open' },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
export default mongoose.model('Complaint', ComplaintSchema);
`
  );

  fs.writeFileSync(
    path.join(sampleDir, 'server/routes/authRoutes.js'),
    `import express from 'express';
const router = express.Router();
export async function registerUser(req, res) { res.json({ ok: true }); }
export async function loginUser(req, res) { res.json({ token: 'jwt' }); }
router.post('/api/auth/register', registerUser);
router.post('/api/auth/login', loginUser);
export default router;
`
  );

  fs.writeFileSync(
    path.join(sampleDir, 'server/routes/complaintRoutes.js'),
    `import express from 'express';
const router = express.Router();
export async function listComplaints(req, res) { res.json([]); }
export async function createComplaint(req, res) { res.status(201).json({}); }
export async function assignTechnician(req, res) { res.json({}); }
router.get('/api/complaints', listComplaints);
router.post('/api/complaints', createComplaint);
router.patch('/api/complaints/:id/assign', assignTechnician);
export default router;
`
  );

  fs.writeFileSync(
    path.join(sampleDir, 'client/src/pages/Dashboard.jsx'),
    `import React from 'react';
export function Dashboard() {
  return <div>Hostel Complaint Dashboard</div>;
}
`
  );

  return sampleDir;
}
