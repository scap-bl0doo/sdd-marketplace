import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJUnit } from '../scripts/lib.mjs';
import { project, req, PURPOSE, TASK, change, deliver } from './ajuda.mjs';

test('prova real com node --test: vermelho, verde, pulado e código alterado', () => {
  const p = project();
  p.config({ testCommand: 'node --test --test-reporter=junit --test-reporter-destination=sdd/.cache/junit.xml' });
  change(p, 'soma', PURPOSE + '## ADDED\n\n' + req('SUM-001'), TASK('SUM-001'));
  deliver(p, 'soma');
  const t = (fn) => p.put('test/a.test.mjs', `import test from 'node:test';import assert from 'node:assert';import { f } from '../src/a.mjs';\n${fn}('SUM-001.1 soma', () => assert.equal(f(), 2));\n`);
  p.put('test/a.test.mjs', "import test from 'node:test';import { f } from '../src/nada.mjs';\ntest('SUM-001.1 soma', () => f());\n");
  // Erro de importação não é o vermelho certo: o cenário nem chegou a rodar.
  assert.match(p.ok('prove', 'soma'), /SEM TESTE +SUM-001\.1/);
  p.put('src/a.mjs', 'export const f = () => 1;\n');
  t('test');
  assert.match(p.ok('prove', 'soma'), /FALHANDO +SUM-001\.1/);
  p.put('src/a.mjs', 'export const f = () => 2;\n');
  p.fail(/código mudou/, 'mark-verified', 'soma');
  t('test.skip');
  assert.match(p.ok('prove', 'soma'), /PULADO +SUM-001\.1/);
  p.fail(/teste pulado: SUM-001\.1/, 'mark-verified', 'soma');
  t('test');
  assert.match(p.ok('prove', 'soma'), /provado +SUM-001\.1/);
  p.ok('mark-verified', 'soma');
  assert.match(p.ok('status', 'soma'), /fase: archive/);
  p.put('README.md', 'documentação não vence a prova');
  assert.match(p.ok('status', 'soma'), /fase: archive/);
  p.put('src/a.mjs', 'export const f = () => 3;\n');
  assert.match(p.ok('status', 'soma'), /fase: verify[\s\S]*VENCIDA \(código mudou: src\/a\.mjs/);
  p.fail(/Fase atual: "verify"/, 'archive', 'soma');
});

test('teste que nunca falhou não prova, e mudar o cenário descarta o vermelho', () => {
  const p = project();
  change(p, 'x', PURPOSE + '## ADDED\n\n' + req('AUTH-001'), TASK('AUTH-001'));
  deliver(p, 'x');
  assert.match(p.prove('x', { 'AUTH-001.1': 'pass' }), /SEM FALHA +AUTH-001\.1/);
  p.fail(/sem nunca ter falhado: AUTH-001\.1/, 'mark-verified', 'x');
  p.prove('x', { 'AUTH-001.1': 'fail' });
  assert.match(p.prove('x', { 'AUTH-001.1': 'pass' }), /provado/);
  const f = 'sdd/changes/x/specs/auth/spec.md';
  p.put(f, p.get(f).replace('ENTÃO responde 200', 'ENTÃO responde 201'));
  p.ok('approve', 'x', 'all');
  assert.match(p.prove('x', { 'AUTH-001.1': 'pass' }), /SEM FALHA/);
  p.ok('mark-verified', 'x', '--accept-gaps', 'já existia');
});

test('MODIFIED só exige vermelho do cenário que mudou, e regressão alheia bloqueia', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001', '', 2)}\n${req('AUTH-002')}`);
  change(p, 'x', '## MODIFIED\n\n' + req('AUTH-001', '', 2).replace('#### AUTH-001.2: Cenário 2\n\n- QUANDO ocorre\n- ENTÃO responde 200', '#### AUTH-001.2: Cenário 2\n\n- QUANDO ocorre\n- ENTÃO responde 204'), TASK('AUTH-001'));
  deliver(p, 'x');
  const o = p.prove('x', { 'AUTH-001.1': 'pass', 'AUTH-001.2': 'pass', 'AUTH-002.1': 'fail' });
  assert.match(o, /provado +AUTH-001\.1/);
  assert.match(o, /SEM FALHA +AUTH-001\.2/);
  assert.match(o, /REGRESSÃO.*AUTH-002\.1/);
  p.fail(/outras specs, com teste falhando: AUTH-002\.1/, 'mark-verified', 'x');
  p.fail(/não pode ser aceito como lacuna/, 'mark-verified', 'x', '--accept-gaps', 'motivo');
});

test('prove: parcial não vale como final; relatório velho, vazio ou ausente é recusado', () => {
  const p = project();
  change(p, 'x', PURPOSE + '## ADDED\n\n' + req('AUTH-001'), TASK('AUTH-001'));
  p.fail(/Defina testCommand/, 'prove', 'x');
  deliver(p, 'x');
  assert.match(p.prove('x', { 'AUTH-001.1': 'fail' }, '--only', 'algo'), /parcial/);
  p.fail(/Nenhuma prova registrada/, 'mark-verified', 'x');
  p.config({ testCommand: 'node -e "0"' });
  p.fail(/sem gerar relatório novo/, 'prove', 'x');
  p.config({ testCommand: `node -e "require('fs').writeFileSync('sdd/.cache/junit.xml','<testsuites/>')"` });
  p.fail(/Nenhum teste foi executado/, 'prove', 'x');
});

test('JUnit: aninhado, entidades, CDATA, erro e uma linha só', () => {
  const c = parseJUnit(`<?xml version="1.0"?><!-- <testcase name="NAO-001.1"/> -->
<testsuites><testsuite name="AUTH-001.1 bloqueia"><testcase name="a &gt; b" classname="C"/>
<testcase classname='x' name='it&#39;s "q"'><failure type="E"><![CDATA[<testcase name="falso"/> esperado 1
resto]]></failure></testcase></testsuite><testsuite name="t"/>
<testcase name="p"><skipped/></testcase><testcase name="e"><error message="&lt;boom&gt;"/></testcase></testsuites>`);
  assert.deepEqual(c.map((x) => [x.name, x.status, x.message]), [
    ['a > b', 'pass', ''], ['it\'s "q"', 'fail', '<testcase name="falso"/> esperado 1'], ['p', 'skip', ''], ['e', 'fail', '<boom>']]);
  assert.match(c[0].full, /AUTH-001\.1/);
  assert.doesNotMatch(c[2].full, /AUTH/);
});

test('convergência acrescenta tarefa sem vencer a aprovação e recusa escopo novo', () => {
  const p = project();
  change(p, 'x', PURPOSE + '## ADDED\n\n' + req('AUTH-001'), TASK('AUTH-001'));
  const add = (ref, gap, ...t) => ['converge', 'x', '--ref', ref, '--gap', gap, '--files', 'src/a.js', '--verify', 'npm test', ...t];
  p.fail(/precisam estar aprovadas/, ...add('AUTH-001.1', 'parcial', 'Tratar nulo'));
  deliver(p, 'x');
  p.prove('x', { 'AUTH-001.1': 'fail' });
  p.prove('x', { 'AUTH-001.1': 'pass' });
  p.ok('mark-verified', 'x');
  assert.match(p.ok(...add('AUTH-001.1', 'parcial', 'Tratar nulo')), /T002 acrescentada/);
  p.ok(...add('AUTH-001', 'ausente', 'Registrar log'));
  assert.match(p.ok('status', 'x'), /tasks +aprovado[\s\S]*1\/3, próxima: T002/);
  assert.equal(p.get('sdd/changes/x/tasks.md').match(/## Convergência/g).length, 1);
  assert.match(p.ok('validate', 'x'), /^0 erro/);
  p.fail(/não faz parte desta mudança/, ...add('AUTH-001.9', 'parcial', 'x'));
  p.fail(/não faz parte desta mudança/, ...add('AUTH-777', 'parcial', 'x'));
  p.fail(/decisão do usuário/, ...add('AUTH-001', 'extra', 'x'));
  p.fail(/colchetes/, ...add('AUTH-001', 'parcial', '[AUTH-777] x'));
  // Edição à mão continua vencendo a aprovação.
  p.put('sdd/changes/x/tasks.md', p.get('sdd/changes/x/tasks.md') + '\n' + TASK('AUTH-001', '009'));
  assert.match(p.ok('status', 'x'), /tasks +VENCIDO/);
});

test('teste falhando sem ID de cenário impede verificar e arquivar, mesmo com --accept-gaps', () => {
  const p = project();
  change(p, 'x', PURPOSE + '## ADDED\n\n' + req('AUTH-001'), TASK('AUTH-001'));
  deliver(p, 'x');
  p.prove('x', { 'AUTH-001.1': 'fail' });
  assert.match(p.prove('x', { 'AUTH-001.1': 'pass', 'soma sem id': 'fail' }), /provado +AUTH-001\.1[\s\S]*Testes falhando: soma sem id/);
  p.fail(/1 teste falhando[\s\S]*soma sem id[\s\S]*prove x/, 'mark-verified', 'x');
  p.fail(/não pode ser aceito como lacuna/, 'mark-verified', 'x', '--accept-gaps', 'depois eu vejo');
  assert.match(p.ok('status', 'x'), /fase: verify[\s\S]*1 teste falhando/);
  p.prove('x', { 'AUTH-001.1': 'pass', 'soma sem id': 'pass' });
  p.ok('mark-verified', 'x');
  // A suíte pode quebrar depois da verificação sem o código mudar: dependência, dado externo, teste instável.
  p.prove('x', { 'AUTH-001.1': 'pass', 'soma sem id': 'fail' });
  assert.match(p.ok('status', 'x'), /fase: verify/);
  p.fail(/1 teste falhando[\s\S]*soma sem id/, 'archive', 'x');
  p.prove('x', { 'AUTH-001.1': 'pass', 'soma sem id': 'pass' });
  p.ok('archive', 'x');
});
