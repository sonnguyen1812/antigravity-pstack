#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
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

// 1. Validate plugin.json against Antigravity v1 schema rules
const ALLOWED_MANIFEST_KEYS = new Set([
  "$schema",
  "name",
  "displayName",
  "description",
  "version",
  "disabled",
  "logo",
  "suggestedPrompts",
  "skills",
  "author",
  "homepage",
  "repository",
  "license",
  "keywords",
  "extensions",
]);
const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOGO_EXTS = new Set([".png", ".svg", ".jpg", ".jpeg", ".webp"]);

const manifestPath = join(ROOT, "plugin.json");
if (!existsSync(manifestPath)) {
  fail("plugin.json", "missing required plugin.json at plugin root");
} else {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (err) {
    fail("plugin.json", `invalid JSON: ${err.message}`);
  }
  if (manifest) {
    for (const key of Object.keys(manifest)) {
      if (!ALLOWED_MANIFEST_KEYS.has(key)) {
        fail("plugin.json", `unsupported top-level key "${key}" (not in Antigravity v1 schema)`);
      }
    }
    if (!manifest.name || !KEBAB_RE.test(manifest.name)) {
      fail("plugin.json", `name "${manifest.name ?? ""}" must be lowercase kebab-case`);
    }
    if (!manifest.description || typeof manifest.description !== "string") {
      fail("plugin.json", "description is required");
    }
    if (manifest.logo) {
      const logoFull = join(ROOT, manifest.logo);
      if (!existsSync(logoFull)) {
        fail("plugin.json", `logo "${manifest.logo}" does not exist`);
      } else if (!LOGO_EXTS.has(extname(manifest.logo).toLowerCase())) {
        fail("plugin.json", `logo "${manifest.logo}" has unsupported extension`);
      }
    } else {
      warn("plugin.json", "logo is not set");
    }
    if (Array.isArray(manifest.suggestedPrompts) && manifest.suggestedPrompts.length > 3) {
      fail("plugin.json", `suggestedPrompts has ${manifest.suggestedPrompts.length} items (max 3)`);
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
]);
const skillsDir = join(ROOT, "skills");
const skillNames = existsSync(skillsDir)
  ? readdirSync(skillsDir).filter((n) => statSync(join(skillsDir, n)).isDirectory()).sort()
  : [];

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
const VALID_MODELS = new Set(["inherit", "flash_lite", "flash", "pro"]);
const VALID_POLICIES = new Set(["off", "auto", "eager", "sandbox"]);
const VALID_TOOLS = new Set([
  "read_file",
  "edit_file",
  "write_file",
  "run_command",
  "manage_task",
  "search_web",
  "invoke_subagent",
  "define_subagent",
  "manage_subagents",
  "send_message",
  "ask_question",
  "update_steps",
  "update_focus",
  "run_workflow",
  "schedule",
  "swarm",
  "call_mcp_tool",
  "list_resources",
  "read_resource",
  "search_marketplace",
  "list_plugin_accounts",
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
  if (!fm.name) fail(rel, "missing required frontmatter field: name");
  if (!fm.description) fail(rel, "missing required frontmatter field: description");
  if (fm.model && !VALID_MODELS.has(fm.model)) {
    fail(rel, `invalid model tier "${fm.model}" (allowed: ${[...VALID_MODELS].join(", ")})`);
  }
  if (fm.commandExecutionPolicy && !VALID_POLICIES.has(fm.commandExecutionPolicy)) {
    fail(rel, `invalid commandExecutionPolicy "${fm.commandExecutionPolicy}"`);
  }
  if (!Array.isArray(fm.tools) || fm.tools.length === 0) {
    fail(rel, "tools allowlist must be explicitly declared and non-empty");
  } else {
    for (const t of fm.tools) {
      if (!VALID_TOOLS.has(t)) {
        fail(rel, `unrecognized Antigravity tool name "${t}"`);
      }
    }
  }
}

// 4. Scan skills/ and agents/ for leftover Cursor-only references
const FORBIDDEN_PATTERNS = [
  ["~/.cursor/", /~\/\.cursor\//],
  [".cursor/rules", /\.cursor\/rules/],
  [".cursor/skills", /\.cursor\/skills/],
  [".cursor-plugin", /\.cursor-plugin/],
  ["pstack-models.mdc", /pstack-models\.mdc/],
  ["AskQuestion", /\bAskQuestion\b/],
  ["generalPurpose", /\bgeneralPurpose\b/],
  ["claude-opus-5-5", /claude-opus-5-5/],
  ["claude-fable-", /claude-fable-/],
  ["gemini-4-neon", /gemini-4-neon/],
  ["make-bot-ui", /\bmake-bot-ui\b/],
  ["cursor-team-kit", /\bcursor-team-kit\b/],
  ["automations/benny", /automations\/benny/],
  ["the **swarm** skill", /the \*\*swarm\*\* skill/],
  ["Cursor's `/loop`", /Cursor's `\/loop`/],
  ["Cursor cloud agent", /Cursor cloud agent/i],
];

for (const filePath of [...walk(skillsDir), ...walk(agentsDir)]) {
  if (!filePath.endsWith(".md")) continue;
  const rel = relative(ROOT, filePath).replace(/\\/g, "/");
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const [label, re] of FORBIDDEN_PATTERNS) {
      if (re.test(line)) {
        fail(`${rel}:${idx + 1}`, `leftover Cursor-only reference "${label}"`);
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
