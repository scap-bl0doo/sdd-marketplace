#!/usr/bin/env node
// Hooks do plugin. Fora de projetos com sdd/config.json, não fazem nada.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as L from './lib.mjs';

const event = process.argv[2];
const emit = (hookEventName, extra) => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, ...extra } }));
// Glob mínimo: "**" cruza pastas, "*" não. Sem "/", casa com o nome em qualquer pasta.
function glob(pattern, rel) {
  const re = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*|\*|\?/g, (m) => ({ '**': '.*', '*': '[^/]*', '?': '[^/]' })[m]);
  return new RegExp(`^${re}$`, 'i').test(pattern.includes('/') ? rel : rel.split('/').pop());
}
function once(session, root) {
  const key = `sdd-guard-${String(session).replace(/\W/g, '')}-${Buffer.from(root).toString('base64url').slice(-40)}`;
  try { fs.writeFileSync(path.join(os.tmpdir(), key), '', { flag: 'wx' }); return true; } catch { return false; }
}

function run(input) {
  const cwd = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const target = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  const file = target && path.resolve(input.cwd ?? cwd, target);
  const root = L.findRoot(file ? path.dirname(file) : cwd);
  if (!root) return;
  const config = L.loadConfig(root);

  if (event === 'session-start') {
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

  if (event === 'guard') {
    if (config.guard === 'off' || rel.startsWith('sdd/') || config.guardIgnore.some((g) => glob(g, rel))) return;
    // Testes ficam livres: reproduzir um bug vem antes de aprovar a correção.
    if (new RegExp(config.testPathRegex).test(rel)) return;
    const changes = L.listChanges(root).map((s) => L.summary(root, s));
    if (changes.some((s) => ['implement', 'verify', 'archive'].includes(s.phase))) return;
    const why = `SDD: ${rel} está sendo editado sem nenhuma mudança com tarefas aprovadas. ${changes.length ? `Em andamento: ${changes.map((s) => `${s.slug} (fase ${s.phase})`).join(', ')}.` : 'Nenhuma mudança ativa.'} Mudanças de comportamento passam por /sdd:specify ou /sdd:fix; ajustes triviais, sem efeito no comportamento, não precisam. O modo da guarda fica em sdd/config.json.`;
    if (config.guard === 'warn') return once(input.session_id, root) ? emit('PreToolUse', { additionalContext: why }) : undefined;
    return emit('PreToolUse', { permissionDecision: config.guard, permissionDecisionReason: why });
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
