import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { project, req, PURPOSE, TASK, change, deliver } from './ajuda.mjs';

const T = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const NAMES = fs.readdirSync(T).filter((f) => f.endsWith('.md'));
const tpl = (lang, n) => fs.readFileSync(path.join(T, ...(lang === 'en' ? ['en'] : []), n), 'utf8').replace(/\r\n/g, '\n');
const strip = (s) => s.replace(/\{\{([^}]*)\}\}/g, (_, x) => x);

// Letra acentuada ou palavra que só existe em português, em qualquer arquivo de sdd/.
const PT = /[À-ÿ]|\b(sistema|quando|deve|dado|motivo|arquivos|verificar|tarefas?|requisitos?|lacuna|parcial|ausente|contradiz|projeto|testes|comandos?|depende|problema|premissas?|esclarecimentos|resultado|causa|bloqueia|nome)\b/i;
function assertEnglish(p) {
  const files = fs.readdirSync(path.join(p.root, 'sdd'), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile()).map((e) => path.join(e.parentPath ?? e.path, e.name));
  assert.ok(files.length > 3);
  for (const f of files) {
    assert.doesNotMatch(path.relative(p.root, f), PT);
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => assert.doesNotMatch(l, PT, `${path.relative(p.root, f)}:${i + 1}`));
  }
}
const REQ = (id) => `### ${id}: Sign in\n\nWHEN valid credentials are sent, the system SHALL respond 200.\n\n#### ${id}.1: Valid credentials\n\n- GIVEN an account\n- WHEN it signs in\n- THEN the response is 200\n`;
const TASK_EN = (id, n = '001', deps = '') => `- [ ] T${n} [${id}] Do it${deps}\n  - Files: src/a.js\n  - Verify: npm test\n`;

test('cada modelo existe nos dois idiomas, com a mesma estrutura', () => {
  assert.deepEqual(fs.readdirSync(path.join(T, 'en')).sort(), [...NAMES].sort());
  const shape = (s) => s.split('\n').map((l) => l.match(/^(#+ |\s*- (\[ \] T\d+)?|\||<!--|-->)/)?.[0] ?? (l ? 'x' : ''));
  for (const n of NAMES) {
    assert.deepEqual(shape(tpl('en', n)), shape(tpl('pt', n)), n);
    assert.doesNotMatch(tpl('en', n), PT, n);
  }
});

test('init, new e doc usam os modelos do idioma do projeto', () => {
  for (const [flag, lang] of [[null, 'pt'], ['pt-BR', 'pt'], ['es', 'pt'], ['en', 'en'], ['en-US', 'en'], ['EN', 'en']]) {
    const p = project('warn', flag);
    assert.equal(p.get('sdd/constitution.md'), tpl(lang, 'constitution.md'), flag);
    p.ok('new', 'a', '--track', 'quick');
    p.ok('new', 'b', '--track', 'bugfix');
    assert.equal(p.get('sdd/changes/a/proposal.md'), tpl(lang, 'proposal.md'), flag);
    assert.equal(p.get('sdd/changes/b/bug.md'), tpl(lang, 'bug.md'), flag);
    for (const n of NAMES) assert.equal(p.ok('doc', n.replace('.md', '')), tpl(lang, n) + '\n', `${flag} ${n}`);
  }
});

test('modelo próprio do projeto vale mais que o do plugin em inglês', () => {
  const p = project('warn', 'en');
  p.put('sdd/templates/proposal.md', '# Ours\n');
  p.ok('new', 'a', '--track', 'quick');
  assert.equal(p.get('sdd/changes/a/proposal.md'), '# Ours\n');
  assert.equal(p.ok('doc', 'proposal').trim(), '# Ours');
});

test('projeto em inglês vai de init a archive sem português em sdd/', () => {
  const p = project('warn', 'en');
  // Preenche os modelos como vieram, para que os títulos deles passem pelo ciclo inteiro.
  p.put('sdd/constitution.md', strip(p.get('sdd/constitution.md')));
  p.ok('new', 'login', '--track', 'full');
  const dir = 'sdd/changes/login/';
  p.put(`${dir}proposal.md`, strip(p.get(`${dir}proposal.md`)));
  p.put(`${dir}design.md`, strip(p.ok('doc', 'design')));
  p.put(`${dir}specs/auth/spec.md`, strip(p.ok('doc', 'delta-spec')));
  p.put(`${dir}tasks.md`, strip(p.ok('doc', 'tasks')));
  for (const g of ['spec', 'design', 'tasks']) p.ok('approve', 'login', g);
  const add = (gap, t) => p.ok('converge', 'login', '--ref', 'ABC-001.1', '--gap', gap, '--files', 'src/a.js', '--verify', 'npm test', t);
  add('partial', 'Handle null');
  add('contradiz', 'Fix status');
  const tasks = p.get(`${dir}tasks.md`);
  assert.equal(tasks.match(/^## Convergence$/gm).length, 1);
  assert.match(tasks, /T003 \[ABC-001\] ABC-001\.1: Handle null \(gap: partial\)\n {2}- Files: src\/a\.js\n {2}- Verify: npm test\n/);
  assert.match(tasks, /T004 .*\(gap: contradicts\)/);
  p.put(`${dir}tasks.md`, tasks.replace(/^- \[ \]/gm, '- [x]'));
  p.prove('login', { 'ABC-001.1': 'fail' });
  // O JUnit falso de ajuda.mjs traz a mensagem em português; aqui ela vem do projeto.
  p.put(`${dir}evidence.json`, p.get(`${dir}evidence.json`).replaceAll('esperado 200', 'expected 200'));
  p.prove('login', { 'ABC-001.1': 'pass' });
  p.put('sdd/.cache/fake.cjs', '');
  p.ok('mark-verified', 'login');
  p.ok('archive', 'login');
  assert.match(p.get('sdd/specs/auth/spec.md'), /^# auth\n\n## Purpose\n\n.+\n\n## Requirements\n\n### ABC-001: /);
  assert.match(p.ok('why'), /src\/a\.js .*em "## Code" da spec/);
  assert.match(p.ok('validate'), /^0 erro/);
  assertEnglish(p);

  // A mudança seguinte altera, remove e acrescenta sobre a spec viva em inglês.
  p.ok('new', 'next', '--track', 'quick');
  p.put('sdd/changes/next/proposal.md', strip(p.get('sdd/changes/next/proposal.md')));
  p.put('sdd/changes/next/specs/auth/spec.md', `## ADDED\n\n${REQ('ABC-002')}\n## REMOVED\n\n### ABC-001: Old\n\nReason: obsolete.\n`);
  p.put('sdd/changes/next/tasks.md', TASK_EN('ABC-001') + TASK_EN('ABC-002', '002', ' (depends: T001)'));
  deliver(p, 'next');
  p.config({ testCommand: null });
  p.ok('mark-verified', 'next', '--accept-gaps', 'demo');
  p.ok('archive', 'next');
  assert.match(p.get('sdd/specs/auth/spec.md'), /## Requirements\n\n### ABC-002: Sign in/);
  assertEnglish(p);
});

test('lacuna da suíte é registrada no idioma do projeto', () => {
  for (const [lang, word] of [['pt-BR', 'suíte'], ['en', 'suite']]) {
    const p = project('warn', lang);
    change(p, 'x', '## Purpose\n\nSign in.\n\n## ADDED\n\n' + REQ('ABC-001'), TASK_EN('ABC-001'));
    deliver(p, 'x');
    p.prove('x', { 'ABC-001.1': 'fail' });
    p.put('sdd/.cache/exit.cjs', "require('fs').writeFileSync('sdd/.cache/junit.xml','<testsuites><testcase name=\"ABC-001.1 ok\"/></testsuites>');process.exit(3)");
    p.config({ testCommand: 'node sdd/.cache/exit.cjs' });
    p.ok('prove', 'x');
    p.ok('mark-verified', 'x', '--accept-gaps', 'demo');
    assert.deepEqual(JSON.parse(p.get('sdd/changes/x/state.json')).verified.gaps, [word]);
  }
});

test('a validação sugere as palavras do idioma do projeto', () => {
  const bad = '## ADDED\n\n' + REQ('ABC-001') + '\n## REMOVED\n\n### ABC-002: Old\n\nx\n';
  for (const [lang, yes, no] of [['pt-BR', ['Propósito', 'Motivo:', 'Verificar:', 'Arquivos:'], ['Purpose', 'Reason:', 'Verify:', 'Files:']], ['en', ['Purpose', 'Reason:', 'Verify:', 'Files:'], ['Propósito', 'Motivo:', 'Verificar:', 'Arquivos:']]]) {
    const p = project('warn', lang);
    change(p, 'x', bad, '- [ ] T001 [ABC-001] Do it\n');
    const { out } = p.run('validate', 'x');
    for (const w of yes) assert.ok(out.includes(w), `${lang}: ${w}\n${out}`);
    for (const w of no) assert.ok(!out.includes(w), `${lang}: ${w}\n${out}`);
  }
});

test('projeto em português mantém títulos e convergência, inclusive sem language', () => {
  for (const drop of [false, true]) {
    const p = project();
    if (drop) p.config({ language: undefined });
    change(p, 'login', PURPOSE + '## ADDED\n\n' + req('AUTH-001'), TASK('AUTH-001'));
    deliver(p, 'login');
    // Aceita o nome da lacuna em inglês, mas grava no idioma do projeto.
    for (const g of ['parcial', 'missing']) p.ok('converge', 'login', '--ref', 'AUTH-001', '--gap', g, '--files', 'src/a.js', '--verify', 'npm test', 'Tratar nulo');
    const f = 'sdd/changes/login/tasks.md';
    assert.match(p.get(f), /\n## Convergência\n\n- \[ \] T002 \[AUTH-001\] Tratar nulo \(lacuna: parcial\)\n {2}- Arquivos: src\/a\.js\n {2}- Verificar: npm test\n- \[ \] T003 .*\(lacuna: ausente\)/);
    p.put(f, p.get(f).replaceAll('- [ ]', '- [x]'));
    p.ok('mark-verified', 'login', '--accept-gaps', 'teste');
    p.ok('archive', 'login');
    assert.match(p.get('sdd/specs/auth/spec.md'), /^# auth\n\n## Propósito\n\nAutenticar pessoas\.\n\n## Requisitos\n\n### AUTH-001/);
    assert.match(p.ok('why'), /src\/a\.js .*em "## Código" da spec/);
  }
});
