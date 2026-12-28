import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSpec, parseTasks } from '../scripts/lib.mjs';
import { project, req, PURPOSE, TASK, change, deliver } from './ajuda.mjs';

test('validação aponta os defeitos de spec e tarefas', () => {
  const p = project();
  change(p, 'ruim', '## ADDED\n\n### AUTH-001: A\n\nO sistema é rápido. [ESCLARECER: quanto?]\n\n### Sem id\n\n### AUTH-002: B\n\nO sistema DEVE x.\n\n#### AUTH-001.1: errado\n\n- QUANDO x\n\n## MODIFIED\n\n' + req('AUTH-009'),
    '- [ ] T001 sem requisito\n- [ ] T002 [AUTH-777] x (depende: T005)\n- [ ] solto\n');
  const { code, out } = p.run('validate', 'ruim');
  assert.equal(code, 1);
  for (const re of [/Propósito/, /falta a frase normativa/, /termo vago "rápido"/, /AUTH-001: nenhum cenário/, /Dúvida em aberto/, /Título fora do padrão/, /AUTH-001\.1 está dentro de AUTH-002/, /precisa de QUANDO e ENTÃO/, /AUTH-009 não existe/, /T001 não cita/, /AUTH-777, que não existe/, /depende de T005/, /Item fora do padrão/, /sem linha "- Verificar/, /AUTH-002 \(ADDED\) não tem nenhuma tarefa/]) assert.match(out, re);
  p.fail(/Não dá para aprovar/, 'approve', 'ruim', 'all');
});

test('templates intactos não podem ser aprovados', () => {
  const p = project();
  p.ok('new', 'cru', '--track', 'quick');
  p.fail(/Campo do template não preenchido/, 'approve', 'cru', 'spec');
});

test('rastreio não confunde IDs parecidos nem conta arquivos que não são teste', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001', '', 2)}`);
  p.put('tests/a.test.js', '// OAUTH-001.1 AUTH-001.10 AUTH-0012.1\n// AUTH-001.2\n');
  p.put('src/a.js', '// AUTH-001.1\n');
  assert.deepEqual(JSON.parse(p.ok('trace', '--json')).missing, ['AUTH-001.1']);
});

test('CRLF: aprovação sobrevive e o arquivo mantém o fim de linha', () => {
  const p = project();
  const crlf = (s) => s.replace(/\n/g, '\r\n');
  p.put('sdd/specs/auth/spec.md', crlf(`# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}`));
  change(p, 'x', '## MODIFIED\n\n' + req('AUTH-001', ' ok'), TASK('AUTH-001'));
  deliver(p, 'x');
  for (const f of ['tasks.md', 'specs/auth/spec.md']) p.put(`sdd/changes/x/${f}`, crlf(p.get(`sdd/changes/x/${f}`)));
  p.ok('mark-verified', 'x', '--accept-gaps', 'teste');
  p.ok('archive', 'x');
  const s = p.get('sdd/specs/auth/spec.md');
  assert.ok(s.includes('200 ok') && !/[^\r]\n/.test(s));
});

test('exemplos em blocos de código e comentários são ignorados', () => {
  const s = parseSpec('## ADDED\n<!--\n### AUTH-008: c\n-->\n```md\n### AUTH-009: x\n```\n' + req('AUTH-001'));
  assert.deepEqual(s.reqs.map((r) => [r.id, r.line]), [['AUTH-001', 8]]);
});

test('entradas inválidas dão mensagem clara', () => {
  const p = project();
  p.fail(/kebab-case/, 'new', '../fora');
  p.fail(/Trilha inválida/, 'new', 'x', '--track', 'gigante');
  p.fail(/Opção desconhecida/, 'status', '--foo');
  p.fail(/não existe/, 'status', 'nada');
  p.fail(/já tem/, 'init');
  p.fail(/Prefixo inválido/, 'next-id', 'auth');
  p.put('sdd/config.json', '{');
  p.fail(/JSON inválido/, 'status');
  const q = project(null);
  q.fail(/Projeto sem SDD/, 'status');
});

test('doc serve guias e respeita templates do projeto', () => {
  const p = project();
  assert.match(p.ok('doc', 'fluxo'), /Escolha da trilha/);
  assert.match(p.ok('doc', 'specs'), /EARS/);
  assert.match(p.ok('doc', 'design'), /Abordagem/);
  p.put('sdd/templates/design.md', '# Nosso modelo\n');
  assert.match(p.ok('doc', 'design'), /Nosso modelo/);
  p.fail(/desconhecido/, 'doc', '../x');
});

test('status aponta para tasks quando a spec rápida está pronta', () => {
  const p = project();
  change(p, 'login', PURPOSE + '## ADDED\n\n' + req('AUTH-001'));
  assert.match(p.ok('status', 'login'), /próximo: \/sdd:tasks login/);
});

test('caminhos de "Arquivos:" em formatos comuns', () => {
  const t = (s) => parseTasks(`- [ ] T001 [A-001] x\n  - Arquivos: ${s}\n`).tasks[0].paths;
  assert.deepEqual(t('src/a.js, ./src/b.js (novo) e src\\c.js:10-20'), ['src/a.js', 'src/b.js', 'src/c.js']);
  assert.deepEqual(t('`app/meu arquivo.js` (novo), `lib/`'), ['app/meu arquivo.js', 'lib/']);
});
