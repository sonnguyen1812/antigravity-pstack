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

interface SkillEntry {
	name: string;
	description: string;
	filePath: string;
	baseDir: string;
}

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

function modelRoleBlock(pi: ExtensionAPI): string | undefined {
	const roles = pi.pi.settings.getModelRoles();
	const lines = Object.entries(roles)
		.filter(([name]) => name.startsWith("pstack-"))
		.map(([name, value]) => `- ${name}: ${String(value)}`);
	if (lines.length === 0) return undefined;
	return [
		"## Pstack omp model roles",
		"",
		"This session's live `modelRoles` from `~/.omp/agent/config.yml` (written by `/setup-pstack`).",
		"",
		...lines,
	].join("\n");
}

export default function pstackExtension(pi: ExtensionAPI): void {
	const skills = discoverSkills();
	const register = (commandName: string, skill: SkillEntry) => {
		pi.registerCommand(commandName, {
			description: skill.description,
			handler: async (args, ctx) => {
				try {
					const built = await buildSkillPromptMessage(
						{ name: skill.name, filePath: skill.filePath, baseDir: skill.baseDir },
						{
							args,
							prompt: `/${commandName}${args.trim() ? ` ${args.trim()}` : ""}`,
						},
					);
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
		register(skill.name, skill);
		if (skill.name === "swarm") register("pstack-swarm", skill);
	}
}
