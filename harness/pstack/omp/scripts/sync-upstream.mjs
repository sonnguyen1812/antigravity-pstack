#!/usr/bin/env node

// Check or sync the 42 platform-agnostic upstream skills from cursor/plugins/pstack
// without overwriting omp-adapted core skills or agents.
//
// Usage:
//   node scripts/sync-upstream.mjs [--check | --apply] [--source <local-pstack-dir> | --github]
//
// If --source is omitted, auto-detects sibling ../../../pstack when inside cursor/plugins,
// otherwise fetches upstream files from GitHub main (cursor/plugins/pstack).

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const UPSTREAM_REPO = "cursor/plugins";
const UPSTREAM_BRANCH = "main";

// Platform-agnostic skills safe to sync verbatim from upstream pstack.
const CLEAN_UPSTREAM_SKILLS = [
  "architect",
  "benchmark-checklist",
  "blast-radius",
  "bro",
  "correct",
  "create-formal-verification-skill",
  "in-your-own-words",
  "ketchup",
  "ketchup-video",
  "maintain-formal-verification-skill",
  "principle-attack-the-premise",
  "principle-boundary-discipline",
  "principle-build-the-lever",
  "principle-encode-lessons-in-structure",
  "principle-exhaust-the-design-space",
  "principle-experience-first",
  "principle-explain-the-number",
  "principle-fix-root-causes",
  "principle-foundational-thinking",
  "principle-guard-the-context-window",
  "principle-laziness-protocol",
  "principle-make-operations-idempotent",
  "principle-migrate-callers-then-delete-legacy-apis",
  "principle-minimize-reader-load",
  "principle-model-the-domain",
  "principle-never-block-on-the-human",
  "principle-outcome-oriented-execution",
  "principle-prove-it-works",
  "principle-redesign-from-first-principles",
  "principle-separate-before-serializing-shared-state",
  "principle-sequence-verifiable-units",
  "principle-subtract-before-you-add",
  "principle-test-behavior-not-implementation",
  "principle-type-system-discipline",
  "reframe",
  "sharpen",
  "statechart",
  "tdd",
  "teach",
  "technical-writing",
  "unslop",
  "why",
];

// Core skills adapted natively for omp (never overwritten automatically).
const NATIVE_ADAPTED_SKILLS = [
  "arena",
  "automate-me",
  "create-verification-skill",
  "deslop", // local extra: not shipped upstream under this name
  "figure-it-out",
  "how",
  "interrogate",
  "maintain-verification-skill",
  "no-comments",
  "no-prose",
  "poteto-help",
  "poteto-mode",
  "recall",
  "reflect",
  "setup-pstack",
  "show-me-your-work",
  "swarm",
  "typescript-best-practices",
];

// Cursor-Automations-only skill, omitted from this omp bundle.
const EXCLUDED_SUBPATHS = [/^skills\/make-bot-ui\//];

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const forceGitHub = args.includes("--github");
const srcFlag = args.indexOf("--source");
const siblingUpstream = resolve(ROOT, "../../../pstack");
const localSource = forceGitHub
  ? null
  : srcFlag !== -1
    ? resolve(args[srcFlag + 1])
    : existsSync(join(siblingUpstream, "skills"))
      ? siblingUpstream
      : null;

function walkFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name === ".git" || name === "node_modules" || name === ".DS_Store") return [];
    const full = join(dir, name);
    return statSync(full).isDirectory()
      ? walkFiles(full, base)
      : [relative(base, full).replace(/\\/g, "/")];
  });
}

function isExcluded(relPath) {
  return EXCLUDED_SUBPATHS.some((re) => re.test(relPath));
}

async function fetchUpstreamTreeFromGitHub() {
  const url = `https://api.github.com/repos/${UPSTREAM_REPO}/git/trees/${UPSTREAM_BRANCH}?recursive=1`;
  const res = await fetch(url, { headers: { "User-Agent": "pstack-omp-sync" } });
  if (!res.ok) throw new Error(`GitHub tree API failed: ${res.status} ${res.statusText}`);
  const data = await res.json();
  return data.tree
    .filter((entry) => entry.type === "blob" && entry.path.startsWith("pstack/skills/"))
    .map((entry) => entry.path.slice("pstack/".length))
    .filter((rel) => !isExcluded(rel));
}

async function readUpstreamFile(relPath) {
  if (localSource) {
    return readFileSync(join(localSource, relPath));
  }
  const url = `https://raw.githubusercontent.com/${UPSTREAM_REPO}/${UPSTREAM_BRANCH}/pstack/${relPath}`;
  const res = await fetch(url, { headers: { "User-Agent": "pstack-omp-sync" } });
  if (!res.ok) throw new Error(`Failed to fetch ${relPath}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const upstreamFiles = localSource
    ? walkFiles(join(localSource, "skills"), localSource).filter((rel) => !isExcluded(rel))
    : await fetchUpstreamTreeFromGitHub();

  const cleanSet = new Set(CLEAN_UPSTREAM_SKILLS);
  const adaptedSet = new Set(NATIVE_ADAPTED_SKILLS);
  const upstreamSkills = new Set(upstreamFiles.map((rel) => rel.split("/")[1]));

  const newUpstreamSkills = [...upstreamSkills].filter(
    (s) => !cleanSet.has(s) && !adaptedSet.has(s)
  );

  const changedClean = [];
  for (const rel of upstreamFiles) {
    const skill = rel.split("/")[1];
    if (!cleanSet.has(skill)) continue;
    const upstreamBytes = await readUpstreamFile(rel);
    const localPath = join(ROOT, rel);
    const localBytes = existsSync(localPath) ? readFileSync(localPath) : null;
    if (!localBytes || !localBytes.equals(upstreamBytes)) {
      changedClean.push({ rel, upstreamBytes });
      if (apply) {
        mkdirSync(dirname(localPath), { recursive: true });
        writeFileSync(localPath, upstreamBytes);
      }
    }
  }

  console.log(`Mode: ${apply ? "APPLY" : "CHECK"} (${localSource ? `local: ${localSource}` : `github:${UPSTREAM_REPO}@${UPSTREAM_BRANCH}`})`);
  console.log(`Clean skills tracked: ${CLEAN_UPSTREAM_SKILLS.length}`);
  console.log(`Native omp-adapted skills (manual review only): ${NATIVE_ADAPTED_SKILLS.length}`);
  console.log(`Clean files out of sync: ${changedClean.length}`);
  for (const { rel } of changedClean) {
    console.log(`  ${apply ? "UPDATED" : "DIFF   "} ${rel}`);
  }
  if (newUpstreamSkills.length > 0) {
    console.log(`New upstream skills not yet classified: ${newUpstreamSkills.join(", ")}`);
  }
  if (!apply && changedClean.length > 0) {
    console.log("Run `node scripts/sync-upstream.mjs --apply` to update clean upstream skills.");
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
