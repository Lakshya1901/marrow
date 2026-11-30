#!/usr/bin/env node
/*
 * Seeds the public Firestore catalog used by the Firebase logic page.
 *
 *   publicCatalog/datasetRelease  <- src/data/dataset-release.json
 *   publicCatalog/verifiedPortals <- src/data/verified-portals.json
 *
 * firebase-admin is intentionally not a dependency of this repo. Run with:
 *   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
 *   npx -p firebase-admin node scripts/seed-firestore.mjs --project <project-id>
 * or install it globally first: npm i -g firebase-admin
 *
 * Add --dry-run to validate and print the documents without writing.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const projectFlag = args.indexOf("--project");
const projectId = projectFlag >= 0 ? args[projectFlag + 1] : process.env.GOOGLE_CLOUD_PROJECT;

function readJson(file) {
  return JSON.parse(readFileSync(path.join(root, "src", "data", file), "utf8"));
}

// These checks mirror firestore.rules. The rules reject extra keys, so only these keys are written.
function pick(source, keys, label) {
  const out = {};
  for (const key of keys) {
    if (source[key] === undefined) throw new Error(`${label}: missing "${key}"`);
    out[key] = source[key];
  }
  return out;
}

function buildDatasetRelease() {
  const doc = pick(readJson("dataset-release.json"), ["version", "publishedOn", "notice"], "dataset-release.json");
  if (!/^[0-9]{4}[.][0-9]{2}([.][0-9]+)?$/.test(doc.version)) throw new Error("version must look like 2026.11");
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(doc.publishedOn)) throw new Error("publishedOn must be YYYY-MM-DD");
  if (typeof doc.notice !== "string" || doc.notice.length > 240) {
    throw new Error("notice must be a string of at most 240 characters");
  }
  return doc;
}

function buildVerifiedPortals() {
  const doc = pick(
    readJson("verified-portals.json"),
    ["appeals", "cms", "stateDirectory", "datasetNote"],
    "verified-portals.json",
  );
  const fixed = {
    appeals: "https://www.healthcare.gov/appeal-insurance-company-decision/",
    cms: "https://www.cms.gov/medical-bill-rights",
    stateDirectory: "https://content.naic.org/state-insurance-departments",
  };
  for (const [key, value] of Object.entries(fixed)) {
    if (doc[key] !== value) throw new Error(`${key} must equal ${value} to satisfy firestore.rules`);
  }
  if (typeof doc.datasetNote !== "string" || doc.datasetNote.length === 0 || doc.datasetNote.length > 240) {
    throw new Error("datasetNote must be a string of 1 to 240 characters");
  }
  return doc;
}

const documents = {
  datasetRelease: buildDatasetRelease(),
  verifiedPortals: buildVerifiedPortals(),
};

if (dryRun) {
  console.log(JSON.stringify(documents, null, 2));
  console.log("Dry run: nothing written.");
  process.exit(0);
}

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error("Set GOOGLE_APPLICATION_CREDENTIALS to the path of a service account key file.");
  process.exit(1);
}

let admin;
try {
  // Resolve from the current directory, then from the global/npx module path.
  const require = createRequire(path.join(process.cwd(), "noop.js"));
  admin = require("firebase-admin");
} catch {
  try {
    admin = (await import("firebase-admin")).default;
  } catch {
    console.error("firebase-admin is not installed.");
    console.error("Run: npx -p firebase-admin node scripts/seed-firestore.mjs --project <project-id>");
    console.error("Or install it first: npm i -g firebase-admin");
    process.exit(1);
  }
}

admin.initializeApp(projectId ? { projectId } : undefined);
const db = admin.firestore();
for (const [id, data] of Object.entries(documents)) {
  await db.collection("publicCatalog").doc(id).set(data);
  console.log(`Wrote publicCatalog/${id}`);
}
console.log("Done.");
