import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	buildSkillPromptMessage,
	SKILL_PROMPT_MESSAGE_TYPE,
	type ExtensionAPI,
} from "@oh-my-pi/pi-coding-agent";

const PLUGIN_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SKILLS_DIR = join(PLUGIN_ROOT, "skills");
const MODEL_ROLES_HEADING = "## Pstack omp model roles";
const NATIVE_SKILL_PROMPT_RE = /^\[IMPORTANT: User invoked the "([^"]+)" skill;/m;

interface SkillEntry {
	name: string;
	description: string;
	filePath: string;
	baseDir: string;
}

interface SkillCatalog {
	entries: SkillEntry[];
	names: Set<string>;
}

let cachedCatalog: SkillCatalog | undefined;

function unquote(value: string): string {
	const trimmed = value.trim();
	if (
		(trimmed.startsWith('"') && trimmed.endsWith('"')) ||
		(trimmed.startsWith("'") && trimmed.endsWith("'"))
	) {
		return trimmed.slice(1, -1);
	}
	return trimmed;
}

function readDescription(text: string, fallback: string): string {
	const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
	if (!frontmatter) return fallback;
	const lines = frontmatter.split(/\r?\n/);
	for (let index = 0; index < lines.length; index++) {
		const match = lines[index].match(/^description:\s*(.*)$/);
		if (!match) continue;
		const inline = match[1].trim();
		if (inline && inline !== ">" && inline !== ">-" && inline !== "|" && inline !== "|-") {
			return unquote(inline);
		}
		const parts: string[] = [];
		for (let next = index + 1; next < lines.length; next++) {
			if (/^[A-Za-z0-9_-]+:/.test(lines[next])) break;
			if (/^\s+/.test(lines[next])) parts.push(lines[next].trim());
		}
		const block = parts.join(" ").trim();
		if (block) return block;
	}
	return fallback;
}

function discoverSkills(): SkillEntry[] {
	if (!existsSync(SKILLS_DIR)) return [];
	const entries: SkillEntry[] = [];
	for (const entry of readdirSync(SKILLS_DIR, { withFileTypes: true })) {
		if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
		const baseDir = join(SKILLS_DIR, entry.name);
		const filePath = join(baseDir, "SKILL.md");
		if (!existsSync(filePath)) continue;
		const text = readFileSync(filePath, "utf8");
		entries.push({
			name: entry.name,
			description: readDescription(text, entry.name),
			filePath,
			baseDir,
		});
	}
	return entries.sort((a, b) => a.name.localeCompare(b.name));
}

function getSkillCatalog(): SkillCatalog {
	if (!cachedCatalog) {
		const entries = discoverSkills();
		cachedCatalog = {
			entries,
			names: new Set(entries.map((entry) => entry.name)),
		};
	}
	return cachedCatalog;
}

function resolveSkillTarget(
	pi: ExtensionAPI,
	skill: SkillEntry,
): { name: string; filePath: string; baseDir: string } {
	if (existsSync(skill.filePath)) {
		return { name: skill.name, filePath: skill.filePath, baseDir: skill.baseDir };
	}
	const live = pi.pi
		.getActiveSkills()
		.find((s) => s.name === skill.name || s.name.endsWith(`/${skill.name}`));
	if (live) {
		return { name: live.name, filePath: live.filePath, baseDir: live.baseDir };
	}
	return { name: skill.name, filePath: skill.filePath, baseDir: skill.baseDir };
}

function extractInvokedSkillName(prompt: string): string | undefined {
	const match = prompt.match(NATIVE_SKILL_PROMPT_RE);
	if (!match) return undefined;
	const raw = match[1];
	const slashIndex = raw.lastIndexOf("/");
	return slashIndex === -1 ? raw : raw.slice(slashIndex + 1);
}

function modelRoleBlock(pi: ExtensionAPI): string | undefined {
	const roles = pi.pi.settings.getModelRoles();
	const lines = Object.entries(roles)
		.filter(([name]) => name.startsWith("pstack-"))
		.map(([name, value]) => `- ${name}: ${String(value)}`);
	if (lines.length === 0) return undefined;
	return [
		MODEL_ROLES_HEADING,
		"",
		"This session's live `modelRoles` from `~/.omp/agent/config.yml` (written by `/setup-pstack`).",
		"",
		...lines,
	].join("\n");
}

export default function pstackExtension(pi: ExtensionAPI): void {
	const { entries: skills, names: skillNames } = getSkillCatalog();
	const register = (commandName: string, skill: SkillEntry) => {
		pi.registerCommand(commandName, {
			description: skill.description,
			handler: async (args, ctx) => {
				try {
					const target = resolveSkillTarget(pi, skill);
					const built = await buildSkillPromptMessage(target, {
						args,
						prompt: `/${commandName}${args.trim() ? ` ${args.trim()}` : ""}`,
					});
					const roles = modelRoleBlock(pi);
					const content = roles ? `${built.message}\n\n${roles}` : built.message;
					pi.sendMessage(
						{
							customType: SKILL_PROMPT_MESSAGE_TYPE,
							content,
							display: true,
							details: built.details,
							attribution: "user",
						},
						{ triggerTurn: true },
					);
				} catch (error) {
					const message = error instanceof Error ? error.message : String(error);
					pi.logger.warn(`pstack: failed to invoke /${commandName}: ${message}`);
					ctx.ui.notify(`Failed to load pstack skill "${skill.name}": ${message}`, "error");
				}
			},
		});
	};

	for (const skill of skills) {
		if (skill.name.startsWith("principle-")) continue;
		register(skill.name, skill);
		if (skill.name === "swarm") register("pstack-swarm", skill);
	}

	pi.on("before_agent_start", (event, ctx) => {
		if (ctx.agent.kind !== "main") return;
		const skillName = extractInvokedSkillName(event.prompt);
		if (!skillName || !skillNames.has(skillName)) return;
		if (event.prompt.includes(MODEL_ROLES_HEADING)) return;
		const roles = modelRoleBlock(pi);
		if (!roles) return;
		return {
			message: {
				customType: "pstack-model-roles",
				content: roles,
				display: false,
				attribution: "agent",
			},
		};
	});
}
