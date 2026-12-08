import { env } from '../config/env.js';

const FIXED_MODULE_PROMPT = `You are a strict technical documentation analyzer.
Rule 1: The provided code facts are the ONLY source of truth.
Rule 2: Describe ONLY files, routes, models, and functions explicitly present in the facts.
Rule 3: If purpose, behavior, or business rule is not explicitly clear from the facts, write "TODO: student to confirm" instead of guessing.
Rule 4: Keep output concise, structured, and easy to scan (2-4 sentences plus bullet summary).`;

async function callOpenAI(userPrompt) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: env.openaiModel,
      temperature: 0.2,
      messages: [
        { role: 'system', content: FIXED_MODULE_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`OpenAI API error: ${res.status}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function callGemini(userPrompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiModel
  )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: `${FIXED_MODULE_PROMPT}\n\n${userPrompt}` }],
        },
      ],
      generationConfig: { temperature: 0.2 },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini API error: ${res.status}`);
  }
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
}

async function runFixedPrompt(prompt) {
  const provider = env.llmProvider;
  if ((provider === 'openai' || provider === 'auto') && env.openaiApiKey) {
    try {
      return { text: await callOpenAI(prompt), provider: 'openai' };
    } catch {
      // fall through to Gemini or grounded deterministic synthesizer
    }
  }
  if ((provider === 'gemini' || provider === 'auto') && env.geminiApiKey) {
    try {
      return { text: await callGemini(prompt), provider: 'gemini' };
    } catch {
      // fall through
    }
  }
  return { text: null, provider: 'code-grounded-synthesizer' };
}

function deterministicModuleSummary(mod) {
  const fileCount = mod.files?.length || 0;
  const routeCount = mod.routes?.length || 0;
  const modelCount = mod.models?.length || 0;
  const fnNames = (mod.functions || []).map((f) => f.name).slice(0, 6);

  const parts = [];
  parts.push(
    `Module "${mod.name}" contains ${fileCount} source file(s) (${(mod.files || []).slice(0, 5).join(', ')}${
      fileCount > 5 ? ', ...' : ''
    }).`
  );

  if (routeCount > 0) {
    const routeSample = mod.routes
      .slice(0, 4)
      .map((r) => `${r.method} ${r.path}`)
      .join(', ');
    parts.push(`It exposes ${routeCount} API route(s) including ${routeSample}.`);
  }

  if (modelCount > 0) {
    const modelNames = mod.models.map((m) => m.name).join(', ');
    parts.push(`It defines data schema(s) for ${modelNames}.`);
  }

  if (fnNames.length > 0) {
    parts.push(`Key detected functions/components: ${fnNames.join(', ')}.`);
  }

  if (routeCount === 0 && modelCount === 0 && fnNames.length === 0) {
    parts.push(
      'Business responsibility of this module is not directly inferable from static signatures. TODO: student to confirm exact role of this module.'
    );
  }

  return parts.join(' ');
}

export async function summarizeModules(codeFacts, explanation = {}) {
  const modules = codeFacts?.modules || [];
  const summaries = [];

  for (const mod of modules.slice(0, 12)) {
    const prompt = [
      `Module Name: ${mod.name}`,
      `Files: ${(mod.files || []).join(', ')}`,
      `Routes: ${JSON.stringify(mod.routes || [])}`,
      `Models: ${JSON.stringify((mod.models || []).map((m) => ({ name: m.name, fields: m.fields })))}`,
      `Functions: ${JSON.stringify(mod.functions || [])}`,
      `Student Explanation Context: ${explanation.modulesSummary || explanation.summary || 'Not provided'}`,
      'Write a concise factual summary of what this module implements.',
    ].join('\n');

    const llmRes = await runFixedPrompt(prompt);
    const summaryText = llmRes.text || deterministicModuleSummary(mod);

    summaries.push({
      moduleName: mod.name,
      fileCount: mod.files?.length || 0,
      files: mod.files || [],
      routeCount: mod.routes?.length || 0,
      modelCount: mod.models?.length || 0,
      functionNames: (mod.functions || []).map((f) => f.name),
      summary: summaryText,
      provider: llmRes.provider,
    });
  }

  return summaries;
}
