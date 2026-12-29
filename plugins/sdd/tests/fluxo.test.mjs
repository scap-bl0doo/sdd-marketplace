import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSpec } from '../scripts/lib.mjs';
import { project, req, PURPOSE, TASK, change, deliver } from './ajuda.mjs';

test('ciclo completo na trilha quick até a spec viva', () => {
  const p = project();
  change(p, 'login', PURPOSE + '## ADDED\n\n' + req('AUTH-001', '', 2), TASK('AUTH-001'));
  p.fail(/Fase atual: "spec"/, 'archive', 'login');
  deliver(p, 'login');
  assert.match(p.ok('status', 'login'), /fase: verify/);
  p.fail(/testCommand[\s\S]*AUTH-001\.1, AUTH-001\.2/, 'mark-verified', 'login');
  p.prove('login', { 'AUTH-001.1 a': 'fail', test_AUTH_001_2: 'fail' });
  p.fail(/falhando: AUTH-001\.1, AUTH-001\.2/, 'mark-verified', 'login', '--accept-gaps', 'x');
  p.prove('login', { 'AUTH-001.1 a': 'pass', test_AUTH_001_2: 'pass' });
  p.ok('mark-verified', 'login');
  assert.match(p.ok('archive', 'login', '--dry-run'), /AUTH-001/);
  assert.ok(p.has('sdd/changes/login'));
  p.ok('archive', 'login');
  assert.ok(!p.has('sdd/changes/login'));
  assert.match(p.get('sdd/specs/auth/spec.md'), /## Propósito\n\nAutenticar pessoas\.\n\n## Requisitos\n\n### AUTH-001/);
  assert.match(p.ok('validate'), /^0 erro/);
  assert.equal(p.ok('next-id', 'AUTH').trim(), 'AUTH-002');
});

test('trilha full exige gates em ordem e vence aprovações em cascata', () => {
  const p = project();
  change(p, 'login', PURPOSE + '## ADDED\n\n' + req('AUTH-001'), TASK('AUTH-001'), { track: 'full' });
  p.put('sdd/changes/login/design.md', '# D\n');
  p.fail(/separadamente/, 'approve', 'login', 'all');
  p.fail(/Aprove "spec"/, 'approve', 'login', 'design');
  for (const g of ['spec', 'design', 'tasks']) p.ok('approve', 'login', g);
  assert.match(p.ok('status', 'login'), /fase: implement[\s\S]*próxima: T001/);
  const f = 'sdd/changes/login/proposal.md';
  p.put(f, p.get(f) + '\nmais escopo\n');
  assert.equal((p.ok('status', 'login').match(/VENCIDO/g) ?? []).length, 3);
  p.ok('approve', 'login', 'spec');
  assert.match(p.ok('status', 'login'), /spec +aprovado\n +design +VENCIDO/);
});

test('MODIFIED, REMOVED e ADDED preservam o resto da spec viva', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}\n${req('AUTH-002')}\n${req('AUTH-003')}\n## Notas\n\nManter isto.\n`);
  change(p, 'troca', `## ADDED\n\n${req('AUTH-004')}\n## MODIFIED\n\n${req('AUTH-001', ' em 1s')}\n## REMOVED\n\n### AUTH-002: Título\n\nMotivo: obsoleto.\n`,
    ['AUTH-001', 'AUTH-002', 'AUTH-004'].map((x, i) => TASK(x, `00${i + 1}`)).join(''));
  deliver(p, 'troca');
  p.ok('mark-verified', 'troca', '--accept-gaps', 'teste');
  p.ok('archive', 'troca');
  const s = p.get('sdd/specs/auth/spec.md');
  assert.deepEqual(parseSpec(s).reqs.map((r) => r.id), ['AUTH-001', 'AUTH-003', 'AUTH-004']);
  assert.match(s, /200 em 1s/);
  assert.match(s, /## Notas\n\nManter isto\./);
  assert.match(p.ok('validate'), /^0 erro/);
  assert.equal(p.ok('next-id', 'AUTH').trim(), 'AUTH-005');
});

test('conflito entre mudanças paralelas bloqueia o arquivamento', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}`);
  for (const s of ['um', 'dois']) {
    change(p, s, `## MODIFIED\n\n${req('AUTH-001', ` via ${s}`)}`, TASK('AUTH-001'));
    deliver(p, s);
    p.ok('mark-verified', s, '--accept-gaps', 'teste');
  }
  assert.match(p.ok('validate', 'um'), /AVISO.*dois/);
  p.ok('archive', 'um');
  p.fail(/Conflito: AUTH-001/, 'archive', 'dois');
  assert.match(p.get('sdd/specs/auth/spec.md'), /via um/);
});

test('remover o último requisito remove a spec', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}`);
  change(p, 'fim', '## REMOVED\n\n### AUTH-001: T\n\nMotivo: saiu.\n', TASK('AUTH-001'));
  deliver(p, 'fim');
  p.ok('mark-verified', 'fim');
  p.ok('archive', 'fim');
  assert.ok(!p.has('sdd/specs/auth/spec.md'));
  assert.equal(p.ok('next-id', 'AUTH').trim(), 'AUTH-002');
});

test('bugfix sem delta cita requisito existente', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}`);
  p.ok('new', 'bug', '--track', 'bugfix', '--no-delta');
  p.put('sdd/changes/bug/bug.md', '# Bug\n\ntexto\n');
  p.put('sdd/changes/bug/tasks.md', TASK('INFRA'));
  p.fail(/ao menos uma tarefa deve citar/, 'approve', 'bug', 'all');
  p.put('sdd/changes/bug/tasks.md', TASK('AUTH-001'));
  deliver(p, 'bug');
  p.fail(/AUTH-001\.1/, 'mark-verified', 'bug');
  p.prove('bug', { 'AUTH-001.1 ok': 'pass' });
  p.fail(/nenhum teste reproduziu: AUTH-001/, 'mark-verified', 'bug');
  p.prove('bug', { 'AUTH-001.1 ok': 'fail' });
  p.prove('bug', { 'AUTH-001.1 ok': 'pass' });
  p.ok('mark-verified', 'bug');
  p.ok('archive', 'bug');
});

test('refatoração em área sem spec: captura, cita o requisito e prova que nada mudou', () => {
  const p = project();
  p.ok('new', 'refatora', '--track', 'quick', '--no-delta');
  p.put('sdd/changes/refatora/proposal.md', '# Refatorar\n\n## Problema\n\nCódigo repetido.\n');
  p.put('sdd/changes/refatora/tasks.md', TASK('INFRA'));
  // Sem requisito citado não há cenário a provar. O erro precisa dizer como sair daqui.
  p.fail(/ao menos uma tarefa deve citar[^\n]*\/sdd:capture/, 'approve', 'refatora', 'all');

  // O que /sdd:capture produz: o comportamento atual, direto na spec viva.
  const live = `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}\n## Código\n\n- \`src/a.js\`: AUTH-001\n`;
  p.put('sdd/specs/auth/spec.md', live);
  assert.match(p.ok('validate'), /^0 erro/);
  p.put('sdd/changes/refatora/tasks.md', TASK('INFRA') + TASK('AUTH-001', '002'));
  deliver(p, 'refatora');

  p.prove('refatora', { 'AUTH-001.1 ok': 'fail' });
  p.fail(/falhando: AUTH-001\.1/, 'mark-verified', 'refatora', '--accept-gaps', 'x');
  p.prove('refatora', { 'AUTH-001.1 ok': 'pass' });
  p.ok('mark-verified', 'refatora');
  p.ok('archive', 'refatora');
  assert.equal(p.get('sdd/specs/auth/spec.md'), live);
});

test('refatoração não exige ver o cenário capturado falhando', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}`);
  p.ok('new', 'refatora', '--track', 'quick', '--no-delta');
  p.put('sdd/changes/refatora/proposal.md', '# Refatorar\n\n## Problema\n\nCódigo repetido.\n');
  p.put('sdd/changes/refatora/tasks.md', TASK('AUTH-001'));
  deliver(p, 'refatora');
  assert.match(p.prove('refatora', { 'AUTH-001.1 ok': 'pass' }), /provado +AUTH-001\.1/);
  p.ok('mark-verified', 'refatora');
});
