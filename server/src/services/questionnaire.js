export function generateFollowUpQuestions(codeFacts, explanation = {}, existingAnswers = {}) {
  const questions = [];

  const summaryText = (explanation.summary || '').trim();
  const purposeText = (explanation.purpose || existingAnswers.purpose || '').trim();
  const usersText = (explanation.targetUsers || existingAnswers.targetUsers || '').trim();
  const modulesText = (explanation.modulesSummary || existingAnswers.modulesSummary || '').trim();
  const techText = (explanation.technologiesNote || existingAnswers.technologiesNote || '').trim();
  const testingText = (explanation.testingNote || existingAnswers.testingNote || '').trim();

  if (!purposeText && summaryText.length < 40) {
    questions.push({
      id: 'purpose',
      category: 'Purpose & Problem Statement',
      question:
        'What real-world problem does this project solve, and what is its primary objective? (Required for Abstract, Introduction, and Synopsis)',
      placeholder: 'e.g., Automates college hostel complaint tracking and technician assignment...',
      required: true,
      answered: false,
    });
  }

  if (!usersText) {
    const inferredRoles = codeFacts?.models?.some((m) => /user|student|admin|doctor|teacher/i.test(m.name))
      ? 'We spotted user-related models in your code, but not their exact permissions.'
      : 'No explicit user role definitions were detected in the repository.';
    questions.push({
      id: 'targetUsers',
      category: 'Target Users & Actors',
      question: `Who are the target users/roles of this system and what can each role do? (${inferredRoles})`,
      placeholder: 'e.g., Students submit requests; Wardens approve and assign staff; Admins monitor analytics.',
      required: true,
      answered: false,
    });
  }

  if (!modulesText && (codeFacts?.modules?.length || 0) > 0) {
    const topMods = codeFacts.modules
      .slice(0, 5)
      .map((m) => m.name)
      .join(', ');
    questions.push({
      id: 'modulesSummary',
      category: 'Module Responsibilities',
      question: `We detected modules (${topMods}). Could you briefly confirm the workflow connecting these modules from user action to database storage?`,
      placeholder: 'e.g., React frontend sends REST requests to Express routes, which validate JWTs and persist data in MongoDB.',
      required: false,
      answered: false,
    });
  }

  if (!techText) {
    const detected = (codeFacts?.techStack || []).join(', ') || 'not automatically identified';
    questions.push({
      id: 'technologiesNote',
      category: 'Technologies & Constraints',
      question: `The parser detected [${detected}]. Are there external services, hosting targets, or hardware/software constraints not visible in package.json?`,
      placeholder: 'e.g., Deployed on Render + MongoDB Atlas, requires Node 20+ and modern browser.',
      required: false,
      answered: false,
    });
  }

  if (!testingText) {
    questions.push({
      id: 'testingNote',
      category: 'Testing & Verification',
      question:
        'Which scenarios did you manually or automatically test (e.g., login validation, CRUD flows, error handling), and what were the observed outcomes?',
      placeholder: 'e.g., Tested API endpoints with Postman and verified form validation in Chrome.',
      required: false,
      answered: false,
    });
  }

  return questions.map((q) => ({
    ...q,
    answered: Boolean((existingAnswers[q.id] || explanation[q.id] || '').trim()),
    answer: existingAnswers[q.id] || explanation[q.id] || '',
  }));
}
