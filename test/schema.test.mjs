import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { PRECEDENCE, REVIEW_WHEN, SIZES, reviewSentence, sizeTable } from '../lib/schema.mjs';
import { SIZE_PATH } from '../lib/size.mjs';

const PACK = path.resolve(import.meta.dirname, '..');
const read = (...p) => fs.readFileSync(path.join(PACK, ...p), 'utf8');
const cap = (s) => s[0].toUpperCase() + s.slice(1);

test('the flow skill states the size table and the approval rule exactly as the code defines them', () => {
  const skill = read('skills', 'flow', 'SKILL.md');
  assert.ok(skill.includes(sizeTable()), `size table drifted from lib/schema.mjs:\n${sizeTable()}`);
  assert.ok(skill.includes(reviewSentence()), `approval rule drifted from lib/schema.mjs:\n${reviewSentence()}`);
  assert.deepEqual(Object.keys(SIZE_PATH), Object.keys(SIZES));
  assert.equal(REVIEW_WHEN.length, 3, 'the sentence says "một trong ba"');
});

test('the conventions reference lists the layers in the order the code resolves them', () => {
  const ref = read('skills', 'flow', 'references', 'conventions.md');
  const listed = [...ref.matchAll(/^\d+\. (.+)$/gm)].map((m) => m[1]);
  PRECEDENCE.forEach((layer, i) => assert.ok(listed[i]?.startsWith(cap(layer)), `layer ${i + 1}: "${listed[i]}" should start with "${cap(layer)}"`));
});

test('defaults that text refers to are not written out again in code', () => {
  for (const f of ['commands.mjs', 'workspace.mjs', 'size.mjs', 'install-health.mjs']) {
    const src = read('lib', f);
    assert.doesNotMatch(src, /humanReviewAt: \d/, f);
    assert.doesNotMatch(src, /'## agent-flow — quy trình toàn cục'/, f);
  }
  assert.doesNotMatch(read('install.mjs'), /mặc định trung tính → /);
});

test('một agent mới có thể trao đổi bản bàn giao v1 mà không cần cài adapter', async () => {
  const { spawnSync } = await import('node:child_process');
  const run = (action, input = '') => spawnSync(process.execPath, [path.join(PACK, 'bin/flow.mjs'), 'handoff', action], { input, encoding: 'utf8' });
  const schema = run('schema');
  assert.equal(schema.status, 0, schema.stderr || schema.stdout);
  const contract = JSON.parse(schema.stdout);
  assert.equal(contract.properties.version.const, 1);
  assert.equal(contract.additionalProperties, false);
  const example = run('example');
  assert.equal(example.status, 0, example.stderr);
  const data = JSON.parse(example.stdout);
  data.source.agent = 'library-assistant';
  data.next = 'Đối chiếu ngày hẹn trả';
  data.decisions.push('A field named "next": still ordinary text, { }');
  const result = run('check', JSON.stringify(data));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /v1/);
  assert.doesNotMatch(result.stdout, /library-assistant|ngày hẹn/);
  const duplicate = run('check', JSON.stringify(data).replace('"task":{', '"task":{"i\\u0064":"private-message",'));
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /duplicate/i);
  assert.doesNotMatch(duplicate.stderr, /private-message/);
  for (const input of ['', '{ "private-message":', Buffer.from([0xff]), 'x'.repeat(65537)]) {
    const bad = run('check', input);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /JSON|UTF-8|65536/);
    assert.doesNotMatch(bad.stderr + bad.stdout, /private-message|xxxx/);
  }
});

test('từ chối bản bàn giao thiếu việc dở, thêm quyền hoặc chứa bí mật mà không in dữ liệu', async () => {
  const { checkHandoff } = await import('../lib/handoff.mjs');
  const sample = JSON.parse(read('skills', 'flow-handoff', 'references', 'example.json'));
  const check = patch => checkHandoff({ ...sample, ...patch });
  assert.equal(check({}), null);
  assert.match(check({ version: 2 }), /version/);
  assert.match(check({ next: ' ' }), /next/);
  assert.match(check({ in_progress: null }), /in_progress/);
  assert.match(check({ pending: [''] }), /pending/);
  assert.match(check({ source: { ...sample.source, commit: 'abc' } }), /commit/);
  assert.match(check({ verification: [{ ...sample.verification[0], result: 'maybe' }] }), /result/);
  for (const field of Object.keys(sample)) {
    const partial = { ...sample };
    delete partial[field];
    assert.match(checkHandoff(partial), new RegExp(field));
  }
  for (const patch of [{ permissions: 'all' }, { source: { ...sample.source, transcript: 'private-message' } }, { diff: 'private-message' }]) {
    assert.match(check(patch), /unknown/i);
    assert.doesNotMatch(check(patch), /private-message/);
  }
  for (const file of ['.', 'src/', 'src//loan', 'src/.', '../loan', 'src/../loan', '/private/loan', 'C:\\loan', 'src/loan\u0000', 'src\u2028/../../loan', 'src\u2029/../loan']) {
    assert.match(check({ files: [file] }), /files/);
  }
  for (const label of ['/private/location', 'C:\\Users\\reader', '\\\\server\\location', '~/library']) {
    assert.match(check({ source: { ...sample.source, project: label } }), /project/);
    assert.match(check({ source: { ...sample.source, worktree: label } }), /worktree/);
    assert.match(check({ verification: [{ ...sample.verification[0], reference: 'worktree:' + label }] }), /reference/);
  }
  const sensitive = ['gh', 'p_', 'Z'.repeat(36)].join('');
  const error = check({ pending: [sensitive] });
  assert.match(error, /secret/i);
  assert.ok(!error.includes(sensitive));
});
