#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from './lib.mjs';

const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const GUIDES = { fluxo: 'fluxo.md', specs: 'escrita-de-specs.md', prova: 'prova.md' };
const DOCS = ['proposal', 'bug', 'delta-spec', 'design', 'tasks', 'constitution'];
const HELP = `Uso: sdd.mjs <comando>
  init [--lang pt-BR|en] [--guard off|warn|ask|deny]
                                                    prepara o projeto atual
  new <mudança> --track quick|full|bugfix [--no-delta]
  status [mudança] [--json]                         fase, gates e próximo passo
  validate [mudança] [--until spec|design|tasks]    sem mudança: specs vivas e todas as mudanças
  approve <mudança> <spec|design|tasks|all>         registra a aprovação do usuário
  trace [mudança] [--json]                          cenários x testes (sem mudança: specs vivas)
  prove <mudança> [--only "<filtro>"]               roda os testes e registra a prova de cada cenário
  converge <mudança> --ref ABC-001.1 --gap ausente|parcial|contradiz (ou missing|partial|contradicts)
           --files "..." --verify "..." "<tarefa>"  cria a tarefa que fecha uma lacuna
  why [arquivo] [--json]                            requisitos vivos que o arquivo sustenta
  mark-verified <mudança> [--accept-gaps "motivo"]
  archive <mudança> [--dry-run] [--force]           mescla os deltas nas specs vivas
  next-id <PREFIXO>                                 próximo ID livre de requisito
  doc <fluxo|specs|prova|proposal|bug|delta-spec|design|tasks|constitution>
                                                    mostra um guia ou template
Opção global: --root <pasta do projeto>`;

const VALUED = new Set(['lang', 'guard', 'track', 'until', 'accept-gaps', 'root', 'only', 'ref', 'gap', 'files', 'verify']);
const BOOL = new Set(['json', 'dry-run', 'force', 'no-delta', 'help']);
function parse(argv) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { pos.push(argv[i]); continue; }
    const k = argv[i].slice(2);
    if (BOOL.has(k)) opt[k] = true;
    else if (VALUED.has(k)) {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new L.SddError(`--${k} precisa de um valor.`);
      opt[k] = argv[++i];
    } else throw new L.SddError(`Opção desconhecida: --${k}`);
  }
  return { pos, opt };
}
const out = (s) => console.log(s);
const showIssues = (list) => list.forEach((i) => out(`${i.level === 'error' ? 'ERRO ' : 'AVISO'} ${i.file}:${i.line}  ${i.msg}`));
const GATE = { ok: 'aprovado', stale: 'VENCIDO (mudou após a aprovação)', none: 'pendente' };
const PROOF = {
  proved: 'provado   ', manual: 'manual    ', failing: 'FALHANDO  ', missing: 'SEM TESTE ', skipped: 'PULADO    ', nored: 'SEM FALHA ',
};
function showProof(p, partial) {
  for (const r of p.rows) {
    if (partial && !(r.id in p.run.results)) continue;
    out(`${PROOF[r.state]} ${r.id}  ${r.title}${r.state === 'failing' && r.red ? `\n           ${r.red.message}` : ''}`);
  }
  if (p.regressions.length) out(`REGRESSÃO em requisitos fora desta mudança: ${p.regressions.join(', ')}`);
  if (p.rows.some((r) => r.state === 'nored' && (!partial || r.id in p.run.results))) out('SEM FALHA: o teste passou, mas nunca foi visto falhando. Ele pode não provar nada.');
}

function main() {
  const { pos: [cmd, a, b], opt } = parse(process.argv.slice(2));
  if (!cmd || cmd === 'help' || opt.help) return out(HELP);
  const start = path.resolve(opt.root ?? process.cwd());
  if (cmd === 'init') {
    L.init(start, TEMPLATES, { language: opt.lang, guard: opt.guard });
    return out(`Criado sdd/ em ${L.slash(start)}\nPróximo: preencher sdd/constitution.md`);
  }
  const root = L.findRoot(start);
  if (cmd === 'doc') {
    // Servir os guias pela CLI evita um pedido de permissão para ler fora do projeto.
    if (GUIDES[a]) return out(L.read(path.join(TEMPLATES, '..', 'reference', GUIDES[a])));
    if (!DOCS.includes(a)) throw new L.SddError(`Documento desconhecido: "${a ?? ''}". Use ${[...Object.keys(GUIDES), ...DOCS].join(', ')}.`);
    // Um modelo do projeto vale mais que o do plugin, em qualquer idioma.
    const own = root && path.join(root, 'sdd', 'templates', `${a}.md`);
    if (own && fs.existsSync(own)) return out(L.read(own));
    return out(L.read(L.templatePath(TEMPLATES, root ? L.loadConfig(root).language : null, `${a}.md`)));
  }
  if (!root) throw new L.SddError('Projeto sem SDD (sdd/config.json não encontrado). Rode /sdd:init.');
  const config = L.loadConfig(root);

  switch (cmd) {
    case 'new': {
      const dir = L.newChange(root, TEMPLATES, a, { track: opt.track, noDelta: !!opt['no-delta'] });
      return out(`Criada ${L.slash(path.relative(root, dir))} (trilha ${opt.track ?? 'quick'})`);
    }
    case 'status': {
      const list = (a ? [a] : L.listChanges(root)).map((s) => L.summary(root, s));
      if (opt.json) return out(JSON.stringify({ root: L.slash(root), language: config.language, guard: config.guard, changes: list }, null, 2));
      const specs = L.mainSpecs(root);
      out(`Projeto: ${L.slash(root)}  |  idioma: ${config.language}  |  guarda: ${config.guard}`);
      if (!a) out(`Specs vivas: ${specs.map((s) => `${s.cap} (${s.reqs.length})`).join(', ') || 'nenhuma'}`);
      if (!list.length) out('Nenhuma mudança ativa. Comece com /sdd:specify.');
      for (const s of list) {
        out(`\n${s.slug}  [trilha ${L.TRACKS[s.track].label}]  fase: ${s.phase}`);
        for (const [g, v] of Object.entries(s.gates)) out(`  ${g.padEnd(7)} ${GATE[v]}`);
        if (s.tasks.total) out(`  tarefas ${s.tasks.done}/${s.tasks.total}${s.nextTask ? `, próxima: ${s.nextTask}` : ''}`);
        if (s.proof?.total) out(`  prova ${!s.proof.configured ? 'indisponível: defina testCommand em sdd/config.json' : !s.proof.ran ? 'ainda não registrada' : `${s.proof.done}/${s.proof.total} cenários${s.proof.stale ? `, VENCIDA (código mudou${s.proof.changed.length ? `: ${s.proof.changed.join(', ')}` : ''})` : ''}${s.proof.failed ? `, ${L.failCount(s.proof.failed)}` : ''}`}`);
        out(`  próximo: ${s.next}`);
      }
      return;
    }
    case 'validate': {
      if (opt.until && !['spec', 'design', 'tasks'].includes(opt.until)) throw new L.SddError('--until deve ser spec, design ou tasks');
      let issues = [];
      if (a) {
        const c = L.loadChange(root, a);
        if (opt.until && !c.track.gates.includes(opt.until)) throw new L.SddError(`A trilha ${c.state.track} não tem a fase ${opt.until}.`);
        issues = L.validateChange(c, opt.until);
      } else {
        issues = L.validateSpecs(root);
        // Mudanças em andamento só são cobradas até a fase em que estão.
        for (const s of L.listChanges(root)) {
          const c = L.loadChange(root, s);
          const ph = L.phase(c);
          issues.push(...L.validateChange(c, c.track.gates.includes(ph) ? ph : 'tasks'));
        }
      }
      showIssues(issues);
      const e = issues.filter((i) => i.level === 'error').length;
      out(`${e} erro(s), ${issues.length - e} aviso(s)`);
      if (e) process.exitCode = 1;
      return;
    }
    case 'approve': {
      if (!b) throw new L.SddError('Informe o gate: spec, design, tasks ou all.');
      const done = L.approve(L.loadChange(root, a), b);
      return out(`Aprovado: ${done.join(', ')}\nPróximo: ${L.summary(root, a).next}`);
    }
    case 'trace': {
      const t = L.trace(root, config, a ? L.loadChange(root, a) : null);
      if (opt.json) return out(JSON.stringify(t, null, 2));
      const mark = { test: 'teste ', manual: 'manual', missing: 'FALTA ' };
      for (const r of t.rows) out(`${mark[r.status]} ${r.id}  ${r.title}${r.tasks.length ? `  [${r.tasks.join(', ')}]` : ''}${r.tests.length ? `\n         ${r.tests.join('\n         ')}` : ''}`);
      return out(`${t.rows.length - t.missing.length}/${t.rows.length} cenários rastreados. Isto mostra que o teste cita o cenário. Para provar que ele passa: prove <mudança>.`);
    }
    case 'prove': {
      const c = L.loadChange(root, a);
      const { run, partial } = L.prove(c, config, { only: opt.only });
      out(`${run.command}\n${run.pass} passaram, ${run.fail} falharam, ${run.skip} pulados${partial ? '  (rodada parcial: não vale como prova final)' : ''}\n`);
      const p = L.proof(c, config, run);
      showProof(p, partial);
      if (partial) { if (!Object.keys(run.results).length) out('Nenhum teste desta rodada cita um cenário no nome.'); return; }
      if (run.exit && !run.fail) out(`O comando terminou com código ${run.exit} sem apontar falha no relatório. Confira a saída dele.`);
      if (run.failed.length) out(`Testes falhando: ${run.failed.join('; ')}`);
      return;
    }
    case 'converge': {
      const c = L.loadChange(root, a);
      const task = L.converge(c, { ref: opt.ref, gap: opt.gap, files: opt.files, verify: opt.verify, title: b });
      return out(`${task} acrescentada. A aprovação foi mantida porque o requisito já estava aprovado.\nPróximo: ${L.summary(root, a).next}`);
    }
    case 'why': {
      if (!a) {
        const { map } = L.codeMap(root);
        const rows = [...map].sort(([x], [y]) => (x < y ? -1 : 1)).map(([file, ids]) => ({ file, reqs: [...ids].sort(), exists: /[*?]/.test(file) || fs.existsSync(path.join(root, file)) }));
        if (opt.json) return out(JSON.stringify(rows, null, 2));
        rows.forEach((r) => out(`${r.file}  ${r.reqs.join(', ')}${r.exists ? '' : `  (NÃO EXISTE MAIS: indique o novo caminho em "## ${L.words(root).code}" da spec)`}`));
        return rows.length ? undefined : out('Nenhum arquivo ligado a requisitos vivos ainda.');
      }
      const rel = L.slash(path.relative(root, path.resolve(a)));
      const rows = L.why(root, rel);
      if (opt.json) return out(JSON.stringify(rows, null, 2));
      if (!rows.length) return out(`Nenhum requisito vivo ligado a ${rel}. Isso não prova que não exista um.`);
      return rows.forEach((r) => out(`${r.id} ${r.title} (${r.cap})${r.change ? `  [em alteração: ${r.change}]` : ''}\n  ${r.rule}`));
    }
    case 'mark-verified': {
      const v = L.markVerified(L.loadChange(root, a), config, { acceptGaps: opt['accept-gaps'] });
      return out(`Verificada${v.gaps ? ` com lacunas aceitas: ${v.gaps.join(', ')}` : ''}.\nPróximo: /sdd:archive ${a}`);
    }
    case 'archive': {
      const r = L.archive(L.loadChange(root, a), { dryRun: !!opt['dry-run'], force: !!opt.force });
      out(opt['dry-run'] ? 'Simulação, nada foi gravado:' : 'Arquivada:');
      for (const p of r.plan) {
        out(`  ${p.cap}: +[${p.added}] ~[${p.modified}] -[${p.removed}]${p.remove ? '  (spec removida: ficou sem requisitos)' : ''}`);
      }
      if (!r.plan.length) out('  sem delta de spec');
      if (r.conflicts.length) out(`  conflitos sobrescritos por --force: ${r.conflicts.join(', ')}`);
      return out(`  destino: ${r.dest}`);
    }
    case 'next-id': return out(L.nextId(root, a));
    default: throw new L.SddError(`Comando desconhecido: ${cmd}\n${HELP}`);
  }
}
try { main(); } catch (e) {
  if (!(e instanceof L.SddError)) throw e;
  if (e.issues) showIssues(e.issues);
  console.error(e.message);
  process.exitCode = 1;
}
