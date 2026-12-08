# DocuHub — Code-Grounded Documentation Generator

**Live Demo:** https://docuhub-studio-2026.surge.sh

DocuHub automatically generates academic and professional documentation directly from your source code (`.zip` upload or GitHub repository) combined with your explanation and follow-up questionnaire.

## Features
- **Code-Grounded Analysis:** Parses directory tree, `package.json`, dependencies, Express/Python/Next.js routes, Mongoose/Prisma/SQL schemas, and key functions. Flags unverified details with `TODO: student to confirm`.
- **Student Documents (Priority Order):**
  1. Project Report (10-Chapter + References academic structure)
  2. Synopsis
  3. Software Requirement Specification (SRS)
  4. Software Design Specification (SDS)
  5. User Manual
  6. Test Cases
  7. Viva / Presentation Notes
  8. README
  9. Project PPT (`.pptx`)
- **Employee Documents (Later Phase):** Status Report, Meeting Minutes, Project Proposal, SOPs, Policy Documents, Invoice, Contract.
- **Inline Diagrams:** Generates System Architecture, Data Flow (DFD), Use Case, Activity, Sequence, Class, and ER Mermaid diagrams embedded inline inside the document and exported files.
- **Rich Review & Version History:** TipTap editor with mandatory **Mark Draft Reviewed** gate before export, plus immutable version history across code pushes and GitHub webhooks.
- **Strict Academic Formatting (`.docx` & `.pdf`):**
  - Paper: A4 | Margins: Top/Bottom/Right `1"`, Left `1.5"` (binding)
  - Fonts: `Times New Roman` or `Arial` (`Courier New` for code snippets)
  - Line spacing: `1.5` body text, `1.0` tables & code
  - Chapter headings (`16pt`, Bold, UPPERCASE, Centered, new page), Section (`14pt`, Bold, Left), Sub-section (`12pt`, Bold, Left), Body (`12pt`, Regular, Justified), Captions (`10.5pt`, Regular, Centered)
  - Page numbers: Bottom center — Roman (`i, ii, iii`) front pages, Arabic (`1, 2, 3`) main chapters

## Tech Stack
- **Frontend:** React, Vite, Tailwind CSS, TipTap, Mermaid, JSZip, `docx`, `pptxgenjs`
- **Backend:** Node.js, Express, MongoDB (`mongoose` with local JSON fallback), BullMQ + Redis (with in-process fallback), `docx`, `puppeteer-core`, `pdf-lib`, `pptxgenjs`

## Local Development
```bash
npm install
npm --prefix server install
npm --prefix client install
npm run dev
```

## Run Tests
```bash
npm test
```
