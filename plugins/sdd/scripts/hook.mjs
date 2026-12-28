#!/usr/bin/env node
// Hooks do plugin. Fora de projetos com sdd/config.json, não fazem nada.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as L from './lib.mjs';

const event = process.argv[2];
const emit = (hookEventName, extra) => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, ...extra } }));
const tmp = (...k) => path.join(os.tmpdir(), `sdd-${crypto.createHash('sha256').update(k.join('\0')).digest('hex').slice(0, 24)}`);
// Compactar a conversa apaga os avisos do contexto, então eles voltam a valer.
const epoch = (session) => { try { return fs.readFileSync(tmp('epoch', session), 'utf8'); } catch { return ''; } };
function once(input, ...key) {
  const session = `${input.session_id}/${input.agent_id ?? ''}`;
  try { fs.writeFileSync(tmp(session, epoch(input.session_id), ...key), '', { flag: 'wx' }); return true; } catch { return false; }
}
function memory(root, rel, config, input) {
  if (!config.memory || rel.startsWith('sdd/') || rel.startsWith('../')) return null;
  const rows = L.why(root, rel);
  if (!rows.length || !once(input, 'memory', root, rel)) return null;
  const isTest = new RegExp(config.testPathRegex).test(rel);
  return [
    `SDD: ${rel} ${isTest ? 'prova' : 'sustenta'} comportamento já especificado:`,
    ...rows.slice(0, 8).map((r) => `- ${r.id} ${r.title}${r.change ? ` (em alteração por "${r.change}": siga o delta)` : ''}: ${r.rule}`),
    ...(rows.length > 8 ? [`- e mais ${rows.length - 8}: ${rows.slice(8, 30).map((r) => r.id).join(', ')}`] : []),
    isTest ? 'Não enfraqueça a prova. Se a regra precisa mudar, mude antes a spec.' : 'Preserve essas regras ao editar. Se o pedido quebra alguma, avise o usuário ANTES de editar, ou desfaça se já editou: mudança de regra passa por um delta.',
  ].join('\n');
}

function guard(root, rel, config, input) {
  if (config.guard === 'off' || rel.startsWith('sdd/') || config.guardIgnore.some((g) => L.glob(g, rel))) return null;
  // Testes ficam livres: reproduzir um bug vem antes de aprovar a correção.
  if (new RegExp(config.testPathRegex).test(rel)) return null;
  // Só a fase, sem summary: isto roda a cada edição e não pode reler o código do projeto.
  const changes = L.listChanges(root).map((slug) => ({ slug, phase: L.phase(L.loadChange(root, slug)) }));
  if (changes.some((s) => ['implement', 'verify', 'archive'].includes(s.phase))) return null;
  const why = `SDD: ${rel} está sendo editado sem nenhuma mudança com tarefas aprovadas. ${changes.length ? `Em andamento: ${changes.map((s) => `${s.slug} (fase ${s.phase})`).join(', ')}.` : 'Nenhuma mudança ativa.'} Mudanças de comportamento passam por /sdd:specify ou /sdd:fix; ajustes triviais, sem efeito no comportamento, não precisam. O modo da guarda fica em sdd/config.json.`;
  if (config.guard === 'warn') return once(input, 'guard', root) ? { additionalContext: why } : null;
  return { permissionDecision: config.guard, permissionDecisionReason: why };
}

function run(input) {
  const cwd = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const target = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  const file = target && path.resolve(input.cwd ?? cwd, target);
  const root = L.findRoot(file ? path.dirname(file) : cwd);
  if (!root) return;
  const config = L.loadConfig(root);

  if (event === 'session-start') {
    if (input.source === 'compact' || input.source === 'clear') try { fs.writeFileSync(tmp('epoch', input.session_id), String(Date.now())); } catch { /* só perde o reaviso */ }
    const specs = L.mainSpecs(root);
    const active = L.listChanges(root).map((s) => L.summary(root, s));
    const lines = [
      'Este projeto usa Spec-Driven Development (plugin sdd). Princípios em sdd/constitution.md; comportamento atual em sdd/specs/; trabalho em andamento em sdd/changes/.',
      `Idioma dos artefatos: ${config.language}.`,
      `Specs vivas: ${specs.map((s) => s.cap).join(', ') || 'nenhuma ainda'}.`,
      active.length ? 'Mudanças ativas:' : 'Nenhuma mudança ativa. Mudanças de comportamento começam por /sdd:specify; bugs, por /sdd:fix.',
      ...active.map((s) => `- ${s.slug}: fase ${s.phase}, tarefas ${s.tasks.done}/${s.tasks.total}, próximo passo ${s.next}`),
    ];
    return emit('SessionStart', { additionalContext: lines.join('\n') });
  }
  if (!file) return;
  const rel = L.slash(path.relative(root, file));

  // O contexto do PreToolUse só chega junto com o resultado da edição. A leitura vem antes dela,
  // então é o momento certo; o aviso na edição fica de reserva para quem leu por outro meio.
  if (event === 'read') {
    const note = memory(root, rel, config, input);
    return note ? emit('PostToolUse', { additionalContext: note }) : undefined;
  }
  if (event === 'guard') {
    const g = guard(root, rel, config, input);
    // Bloqueada a edição, a memória não ajuda; ela aparece quando a edição for permitida.
    const note = g?.permissionDecision === 'deny' ? null : memory(root, rel, config, input);
    const additionalContext = [g?.additionalContext, note].filter(Boolean).join('\n\n');
    if (g || note) emit('PreToolUse', { ...g, ...(additionalContext && { additionalContext }) });
    return;
  }
  if (event === 'post-edit') {
    const m = rel.match(/^sdd\/(?:changes\/([^/]+)\/|specs\/).*\.md$/);
    if (!m) return;
    const all = m[1] ? L.validateChange(L.loadChange(root, m[1])) : L.validateSpecs(root);
    // Só o arquivo editado, e sem cobrar dúvidas em aberto: são normais num rascunho.
    const mine = all.filter((i) => i.file === rel && i.kind !== 'open').slice(0, 15);
    if (mine.length) emit('PostToolUse', { additionalContext: `Validação SDD de ${rel}:\n${mine.map((i) => `${i.level === 'error' ? 'ERRO' : 'AVISO'} linha ${i.line}: ${i.msg}`).join('\n')}` });
  }
}
try { run(JSON.parse(fs.readFileSync(0, 'utf8') || '{}')); } catch (e) {
  // Falha do plugin não pode travar o trabalho do usuário: exit 1 é erro não bloqueante.
  console.error(`sdd: ${e.message}`);
  process.exitCode = 1;
}
