#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const skillsDir = join(repoRoot, '.agents', 'skills');

const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function fail(message) {
  console.error(`  x ${message}`);
  return 1;
}

function parseFrontmatter(text) {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) return null;
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return null;
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (value && value !== '|' && value !== '>') data[m[1]] = value;
  }
  return { data, body: text.slice(match[0].length) };
}

function validateSkill(dirName) {
  const file = join(skillsDir, dirName, 'SKILL.md');
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return fail(`${dirName}: missing SKILL.md`);
  }

  const parsed = parseFrontmatter(text);
  if (!parsed) return fail(`${dirName}: missing YAML frontmatter`);

  const { data, body } = parsed;
  let errors = 0;

  if (data.name !== dirName) {
    errors += fail(`${dirName}: name "${data.name ?? ''}" must match folder name`);
  }
  if (!data.name || !NAME_RE.test(data.name) || data.name.length > 64) {
    errors += fail(`${dirName}: name must be 1-64 lowercase letters, digits and hyphens`);
  }
  if (!data.description || data.description.length > 1024) {
    errors += fail(`${dirName}: description must be 1-1024 characters`);
  }

  const bodyLines = body.trimEnd().split(/\r?\n/).length;
  if (bodyLines > 500) {
    errors += fail(`${dirName}: SKILL.md body is ${bodyLines} lines (max 500)`);
  }

  return errors;
}

if (!statSync(skillsDir, { throwIfNoEntry: false })) {
  console.error(`No skills directory at ${skillsDir}`);
  process.exit(1);
}

const dirs = readdirSync(skillsDir)
  .filter((name) => statSync(join(skillsDir, name), { throwIfNoEntry: false })?.isDirectory())
  .sort();

if (dirs.length === 0) {
  console.error(`No skills found in ${skillsDir}`);
  process.exit(1);
}

let total = 0;
for (const dir of dirs) {
  const errors = validateSkill(dir);
  if (errors === 0) console.log(`  ok ${dir}`);
  total += errors;
}

console.log(`\n${dirs.length} skill(s) checked, ${total} error(s).`);
process.exit(total === 0 ? 0 : 1);
