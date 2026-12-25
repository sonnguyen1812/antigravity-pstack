#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const warnings = [];

const fail = (file, msg) => errors.push(`${file}: ${msg}`);
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name === ".git" || name === "node_modules" || name === ".DS_Store") return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const raw = m[1];
  const fields = {};
  const lines = raw.split(/\r?\n/);
  let currentKey = null;
  let mode = null; // "block" | "list"
  for (const line of lines) {
    if (/^\s*#/.test(line)) continue;
    const kv = line.match(/^([a-zA-Z0-9_-]+):(?:\s*(.*))?$/);
    if (kv && !line.startsWith(" ") && !line.startsWith("\t")) {
      currentKey = kv[1];
      const val = (kv[2] ?? "").trim();
      if (val === ">-" || val === ">" || val === "|-" || val === "|") {
        fields[currentKey] = "";
        mode = "block";
      } else if (val === "") {
        fields[currentKey] = [];
        mode = "list";
      } else if (val.startsWith("[") && val.endsWith("]")) {
        fields[currentKey] = val
          .slice(1, -1)
          .split(",")
          .map((s) => s.trim().replace(/^["']|["']$/g, ""))
          .filter(Boolean);
        mode = null;
      } else {
        fields[currentKey] = val.replace(/^["'](.*)["']$/, "$1");
        mode = null;
      }
      continue;
    }
    if (currentKey && mode === "block" && /^\s+/.test(line)) {
      fields[currentKey] = (fields[currentKey] ? fields[currentKey] + " " : "") + line.trim();
    } else if (currentKey && mode === "list") {
      const item = line.match(/^\s*-\s+(.*)$/);
      if (item && Array.isArray(fields[currentKey])) {
        fields[currentKey].push(item[1].trim().replace(/^["'](.*)["']$/, "$1"));
      }
    }
  }
  return fields;
}

const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

// 1. Validate package.json (omp plugin manifest)
const manifestPath = join(ROOT, "package.json");
if (!existsSync(manifestPath)) {
  fail("package.json", "missing required package.json at plugin root");
} else {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (err) {
    fail("package.json", `invalid JSON: ${err.message}`);
  }
  if (manifest) {
    if (!manifest.name || !KEBAB_RE.test(manifest.name)) {
      fail("package.json", `name "${manifest.name ?? ""}" must be lowercase kebab-case`);
    }
    if (!manifest.version || !SEMVER_RE.test(manifest.version)) {
      fail("package.json", `version "${manifest.version ?? ""}" must be valid semver`);
    }
    if (!manifest.description || typeof manifest.description !== "string") {
      fail("package.json", "description is required");
    }
    const extensions = manifest.omp?.extensions;
    if (!Array.isArray(extensions) || extensions.length === 0) {
      fail("package.json", "omp.extensions must be a non-empty array");
    } else {
      for (const ext of extensions) {
        if (typeof ext !== "string" || ext.length === 0) {
          fail("package.json", "omp.extensions entries must be non-empty strings");
          continue;
        }
        if (!existsSync(resolve(ROOT, ext))) {
          fail("package.json", `omp.extensions entry "${ext}" does not exist`);
        }
      }
    }
  }
}

// 2. Validate skills/<name>/SKILL.md
const ALLOWED_SKILL_KEYS = new Set([
  "name",
  "description",
  "disable-model-invocation",
  "license",
  "compatibility",
  "allowed-tools",
  "model",
  "metadata",
]);
const skillsDir = join(ROOT, "skills");
const skillNames = existsSync(skillsDir)
  ? readdirSync(skillsDir).filter((n) => statSync(join(skillsDir, n)).isDirectory()).sort()
  : [];
const skillNameSet = new Set(skillNames);

for (const dirName of skillNames) {
  const rel = `skills/${dirName}/SKILL.md`;
  const full = join(skillsDir, dirName, "SKILL.md");
  if (!existsSync(full)) {
    fail(rel, "missing SKILL.md");
    continue;
  }
  const text = readFileSync(full, "utf8");
  const fm = parseFrontmatter(text);
  if (!fm) {
    fail(rel, "missing YAML frontmatter");
    continue;
  }
  for (const key of Object.keys(fm)) {
    if (!ALLOWED_SKILL_KEYS.has(key)) {
      fail(rel, `unsupported frontmatter key "${key}"`);
    }
  }
  if (fm.name !== dirName) {
    fail(rel, `frontmatter name "${fm.name ?? ""}" does not match folder "${dirName}"`);
  }
  if (!KEBAB_RE.test(dirName) || dirName.length > 64) {
    fail(rel, `skill name "${dirName}" must be lowercase kebab-case (<=64 chars)`);
  }
  if (!fm.description || typeof fm.description !== "string" || fm.description.length > 1024) {
    fail(rel, "description must be 1-1024 characters");
  }
}

// 3. Validate agents/<name>.md
const OMP_MODEL_RE = /^@pstack-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const QUOTED_OMP_MODEL_RE = /^model:\s*["']@pstack-[a-z0-9]+(?:-[a-z0-9]+)*["']\s*$/m;
const FORBIDDEN_AGENT_KEYS = new Set([
  "mainAgent",
  "subagent",
  "commandExecutionPolicy",
  "is_background",
  "inheritMcp",
  "inheritCustomizations",
]);
const VALID_TOOLS = new Set([
  "read",
  "edit",
  "write",
  "bash",
  "grep",
  "glob",
  "find",
  "web_search",
  "task",
  "wait",
  "todo",
  "ask",
  "eval",
  "lsp",
  "ast_grep",
  "ast_edit",
  "debug",
  "github",
  "gitlab",
  "checkpoint",
  "rewind",
  "context_notes",
  "new_context",
  "security_scan",
  "manage_skill",
  "memory_edit",
  "retain",
  "recall",
  "reflect",
  "learn",
]);

const agentsDir = join(ROOT, "agents");
const agentFiles = existsSync(agentsDir)
  ? readdirSync(agentsDir).filter((n) => n.endsWith(".md")).sort()
  : [];

for (const file of agentFiles) {
  const rel = `agents/${file}`;
  const text = readFileSync(join(agentsDir, file), "utf8");
  const fm = parseFrontmatter(text);
  if (!fm) {
    fail(rel, "missing YAML frontmatter");
    continue;
  }
  const fmMatch = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const fmText = fmMatch ? fmMatch[1] : "";
  if (!fm.name) fail(rel, "missing required frontmatter field: name");
  if (!fm.description) fail(rel, "missing required frontmatter field: description");
  for (const key of Object.keys(fm)) {
    if (FORBIDDEN_AGENT_KEYS.has(key)) {
      fail(rel, `Antigravity-specific frontmatter key "${key}" is not valid in omp`);
    }
  }
  if (!fm.model) {
    fail(rel, "missing required frontmatter field: model (must be a quoted @pstack-* role alias)");
  } else if (!OMP_MODEL_RE.test(fm.model)) {
    fail(rel, `invalid model "${fm.model}" (must be a quoted @pstack-* role alias)`);
  } else if (!QUOTED_OMP_MODEL_RE.test(fmText)) {
    fail(rel, `model "${fm.model}" must be quoted in frontmatter`);
  }
  if (!Array.isArray(fm.tools) || fm.tools.length === 0) {
    fail(rel, "tools allowlist must be explicitly declared and non-empty");
  } else {
    for (const t of fm.tools) {
      if (!VALID_TOOLS.has(t)) {
        fail(rel, `unrecognized omp tool name "${t}"`);
      } else if (t === "ask") {
        fail(rel, 'tools must not include "ask" (subagents must not prompt the human per worker.md)');
      }
    }
  }
  if (fm.autoloadSkills !== undefined) {
    if (
      !Array.isArray(fm.autoloadSkills) ||
      fm.autoloadSkills.some((s) => typeof s !== "string" || s.length === 0)
    ) {
      fail(rel, "autoloadSkills must be an array of non-empty skill names");
    } else {
      for (const s of fm.autoloadSkills) {
        if (!skillNameSet.has(s)) {
          fail(rel, `autoloadSkills references unknown skill "${s}"`);
        }
      }
    }
  }
}

// 4. Scan skills/, agents/, docs/guide/, and README.md for leftover Antigravity/Cursor-only references
const FORBIDDEN_PATTERNS = [
  ["~/.cursor/", /~\/\.cursor\//],
  [".cursor/rules", /\.cursor\/rules/],
  [".cursor/skills", /\.cursor\/skills/],
  [".cursor-plugin", /\.cursor-plugin/],
  ["pstack-models.mdc", /pstack-models\.mdc/],
  ["pstack-models.md", /pstack-models\.md/],
  ["AskQuestion", /\bAskQuestion\b/],
  ["generalPurpose", /\bgeneralPurpose\b/],
  ["invoke_subagent", /\binvoke_subagent\b/],
  ["update_steps", /\bupdate_steps\b/],
  ["update_focus", /\bupdate_focus\b/],
  ["run_command", /\brun_command\b/],
  ["read_file", /\bread_file\b/],
  ["edit_file", /\bedit_file\b/],
  ["write_file", /\bwrite_file\b/],
  ["ask_question", /\bask_question\b/],
  ["TypeName", /\bTypeName\b/],
  ["Workspace:", /\bWorkspace\s*:/],
  [".gemini", /\.gemini\b/],
  ["agy ", /\bagy\s/],
  ["Antigravity", /\bAntigravity\b/],
  ["pstack-swarm skill path", /skills\/pstack-swarm\b/],
  ["pstack-swarm skill name", /(?:the\s+\*\*pstack-swarm\*\*|\bpstack-swarm)\s+skill\b/i],
  ['model tier "pro"', /`pro`|\bpro\s+(?:model\s+)?tier\b/i],
  ['model tier "flash"', /`flash`|\bflash\s+(?:model\s+)?tier\b/i],
  ['model tier "flash_lite"', /`flash_lite`|\bflash_lite\b/],
  ["Cursor's `/loop`", /Cursor's `\/loop`/],
  ["Cursor cloud agent", /Cursor cloud agent/i],
];

const scanFiles = [
  ...walk(skillsDir),
  ...walk(agentsDir),
  ...walk(join(ROOT, "docs", "guide")),
  ...(existsSync(join(ROOT, "README.md")) ? [join(ROOT, "README.md")] : []),
].filter((p) => p.endsWith(".md"));

for (const filePath of scanFiles) {
  const rel = relative(ROOT, filePath).replace(/\\/g, "/");
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const [label, re] of FORBIDDEN_PATTERNS) {
      if (re.test(line)) {
        fail(`${rel}:${idx + 1}`, `leftover Antigravity/Cursor-only reference "${label}"`);
      }
    }
  });
}

// 5. Verify all relative markdown links in skills/, agents/, README.md, docs/guide/
const LINK_RE = /\]\(([^)\s]+)\)/g;
const mdFilesToCheck = [
  ...walk(skillsDir),
  ...walk(agentsDir),
  ...walk(join(ROOT, "docs", "guide")),
  ...(existsSync(join(ROOT, "README.md")) ? [join(ROOT, "README.md")] : []),
].filter((p) => p.endsWith(".md"));

for (const filePath of mdFilesToCheck) {
  const rel = relative(ROOT, filePath).replace(/\\/g, "/");
  const text = readFileSync(filePath, "utf8");
  let fenced = false;
  text.split(/\r?\n/).forEach((line, idx) => {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (fenced) return;
    for (const [, href] of line.matchAll(LINK_RE)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("#")) continue;
      const target = href.split("#")[0].split("?")[0];
      if (!target) continue;
      const resolved = resolve(dirname(filePath), target);
      if (!existsSync(resolved)) {
        fail(`${rel}:${idx + 1}`, `broken relative link "${href}"`);
      }
    }
  });
}

console.log(
  `Validated pstack: ${skillNames.length} skills, ${agentFiles.length} agents, ${errors.length} error(s), ${warnings.length} warning(s)`
);
for (const w of warnings) console.warn(`WARN  ${w}`);
for (const e of errors) console.error(`ERROR ${e}`);
process.exit(errors.length > 0 ? 1 : 0);
