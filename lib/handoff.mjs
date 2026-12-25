import { readFileSync } from 'node:fs';
import { scanSecretsInLine } from './secrets.mjs';

const MAX_BYTES = 65536;
const text = { type: 'string', pattern: '\\S', maxLength: 1024 };
const filePart = /(?!\.{1,2}(?:\/|$))[^\/\\\x00-\x1f\u2028\u2029]+/.source;
const relativeFile = { ...text, pattern: `^(?![a-zA-Z]:)(?=.*\\S)${filePart}(?:/${filePart})*$` };
const labelPattern = /(?=\S)[^:\/\\\x00-\x1f\u2028\u2029]+/.source;
const label = { ...text, pattern: `^${labelPattern}$` };
const list = items => ({ type: 'array', items, maxItems: 64 });
const choice = (...values) => ({ enum: values });
const record = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const commit = '(?:[0-9a-f]{40}|[0-9a-f]{64})';

const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'FLOW Handoff v1',
  ...record({
    version: { const: 1 },
    task: record({ id: text, goal: text, status: choice('in_progress', 'blocked', 'done') }),
    source: record({
      agent: text, project: label, worktree: label, branch: text,
      commit: { ...text, pattern: `^(${commit}|unknown)$` },
      state: choice('clean', 'dirty', 'unknown'),
    }),
    decisions: list(text),
    constraints: list(text),
    completed: list(text),
    in_progress: list(text),
    pending: list(text),
    files: list(relativeFile),
    attempts: list(text),
    verification: list(record({
      check: text,
      result: choice('passed', 'failed', 'not_run', 'unknown'),
      reference: { ...text, pattern: `^(commit:${commit}|worktree:${labelPattern}|unknown)$` },
    })),
    unknowns: list(text),
    omissions: list(text),
    next: text,
  }),
};

function problem(rule, value, path) {
  if ('const' in rule) return value === rule.const ? null : `${path}: unsupported version`;
  if (rule.enum) return rule.enum.includes(value) ? null : `${path}: expected ${rule.enum.join(' or ')}`;
  if (rule.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return `${path}: expected object`;
    if (Object.keys(value).some(key => !Object.hasOwn(rule.properties, key))) return `${path}: unknown field`;
    for (const key of rule.required) {
      if (!Object.hasOwn(value, key)) return `${path}.${key}: missing field`;
      const failure = problem(rule.properties[key], value[key], `${path}.${key}`);
      if (failure) return failure;
    }
  } else if (rule.type === 'array') {
    if (!Array.isArray(value) || value.length > rule.maxItems) return `${path}: expected array of at most ${rule.maxItems} items`;
    for (const [index, item] of value.entries()) {
      const failure = problem(rule.items, item, `${path}[${index}]`);
      if (failure) return failure;
    }
  } else {
    if (typeof value !== 'string' || [...value].length > rule.maxLength || !new RegExp(rule.pattern).test(value)) return `${path}: invalid text, see flow handoff schema`;
    if (scanSecretsInLine({ file: 'handoff.json', text: value }).length) return `${path}: possible secret, remove before sharing`;
  }
  return null;
}

export function checkHandoff(value) {
  return problem(schema, value, 'handoff');
}

function countKeys(json) {
  let count = 0;
  for (const token of json.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?/g)) {
    if (token[1]) count++;
  }
  return count;
}

async function readHandoff(input) {
  const chunks = [];
  let size = 0;
  for await (const chunk of input) {
    size += chunk.length;
    if (size > MAX_BYTES) return `Handoff exceeds ${MAX_BYTES} bytes`;
    chunks.push(chunk);
  }
  let json, value;
  try {
    json = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    value = JSON.parse(json);
  } catch {
    return 'Expected one UTF-8 JSON handoff on stdin';
  }
  const failure = checkHandoff(value);
  if (failure) return failure;
  return countKeys(json) === countKeys(JSON.stringify(value)) ? null : 'Duplicate JSON field';
}

export async function cmdHandoff(args) {
  if (args.length === 1 && args[0] === 'schema') {
    console.log(JSON.stringify(schema, null, 2));
  } else if (args.length === 1 && args[0] === 'example') {
    process.stdout.write(readFileSync(new URL('../skills/flow-handoff/references/example.json', import.meta.url)));
  } else if (args.length === 1 && args[0] === 'check' && !process.stdin.isTTY) {
    const failure = await readHandoff(process.stdin);
    if (failure) {
      console.error(failure);
      return 1;
    }
    console.log('Valid handoff v1. Review content and verify the workspace before use.');
  } else {
    console.error('Usage: flow handoff schema | example | check (pipe JSON to stdin)');
    return 2;
  }
  return 0;
}
