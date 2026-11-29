#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");
const FIXTURES_DIR = path.join(ROOT, "src", "data", "fixtures");

const PROHIBITED_AI_PATTERNS = [
  { label: "openai import/ref", regex: /from\s+['"]openai['"]|require\(['"]openai['"]\)|api\.openai\.com/i },
  { label: "anthropic import/ref", regex: /from\s+['"]@anthropic-ai\/|require\(['"]@anthropic-ai\/|api\.anthropic\.com/i },
  { label: "standalone @google/generative-ai", regex: /from\s+['"]@google\/generative-ai['"]|require\(['"]@google\/generative-ai['"]\)/i },
  { label: "standalone @google/genai", regex: /from\s+['"]@google\/genai['"]|require\(['"]@google\/genai['"]\)/i },
  { label: "direct Gemini REST endpoint", regex: /generativelanguage\.googleapis\.com/i },
  { label: "mock AI provider in runtime src", regex: /\bmockAiProvider\b|\bfakeAiClient\b/i },
];

// Synthetic-fixture PII guard: detect SSNs, realistic NANP phones, and personal email domains
const SSN_PATTERN = /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/;
const PHONE_PATTERN = /\b(?:\+?1[-.\s]?)?\(?(?!555)[2-9]\d{2}\)?[-.\s](?!555)\d{3}[-.\s]\d{4}\b/;
const REAL_EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@(?!example\.(?:com|org|net)|synthetic\.invalid|marrow\.local)[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/i;

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next") continue;
      out.push(...walk(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

const errors = [];

for (const file of walk(SRC_DIR)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const isTest = /\.(test|spec)\.(ts|tsx)$/.test(rel) || rel.includes("/__tests__/");
  const text = fs.readFileSync(file, "utf8");

  if (/\.(ts|tsx|js|mjs)$/.test(rel) && !isTest) {
    for (const rule of PROHIBITED_AI_PATTERNS) {
      if (rule.regex.test(text)) {
        errors.push(`${rel}: prohibited AI pattern (${rule.label})`);
      }
    }
  }

  if (rel.startsWith("src/lib/audit/") && !isTest) {
    if (/from\s+['"](@\/lib\/ai|@\/lib\/firebase|firebase\/)/.test(text)) {
      errors.push(`${rel}: audit engine must not import AI or Firebase modules`);
    }
    if (/\b(window|document|localStorage|sessionStorage)\b/.test(text)) {
      errors.push(`${rel}: audit engine must not access browser DOM APIs`);
    }
  }

  if (rel.startsWith("src/data/fixtures/")) {
    if (SSN_PATTERN.test(text)) {
      errors.push(`${rel}: contains SSN-like pattern in synthetic fixture`);
    }
    if (PHONE_PATTERN.test(text)) {
      errors.push(`${rel}: contains non-555 phone pattern in synthetic fixture`);
    }
    if (REAL_EMAIL_PATTERN.test(text)) {
      errors.push(`${rel}: contains non-example email domain in synthetic fixture`);
    }
  }
}

if (errors.length > 0) {
  console.error("Marrow compliance check failed:\n" + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}

console.log(`Marrow compliance check passed (${walk(SRC_DIR).length} files scanned under src/).`);
