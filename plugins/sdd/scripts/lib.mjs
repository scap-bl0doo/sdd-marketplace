// Núcleo determinístico do plugin SDD. Sem dependências; requer Node 18+.
// Tudo que decide se um gate passa vive aqui, e não no julgamento do modelo.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

export class SddError extends Error {}

export const TRACKS = {
  quick: { intent: 'proposal.md', gates: ['spec', 'tasks'], label: 'rápida' },
  full: { intent: 'proposal.md', gates: ['spec', 'design', 'tasks'], label: 'completa' },
  bugfix: { intent: 'bug.md', gates: ['spec', 'tasks'], label: 'correção de bug' },
};
export const GUARDS = ['off', 'warn', 'ask', 'deny'];
export const DEFAULT_CONFIG = {
  schema: 1,
  language: 'pt-BR',
  guard: 'warn',
  memory: true,
  testCommand: null,
  testReport: 'sdd/.cache/junit.xml',
  guardIgnore: ['*.md', '.github/**', '.vscode/**', '.claude/**', '.gitignore'],
  testPathRegex: '(^|/)(tests?|specs?|__tests__|e2e|cypress)/|[._-](test|spec)s?\\.|_test\\.|(^|/)test_|Tests?\\.\\w+$|\\.feature$',
};

// Palavras fixas que o plugin grava ou sugere nos artefatos. A leitura aceita os dois idiomas.
const WORDS = {
  pt: { purpose: 'Propósito', requirements: 'Requisitos', code: 'Código', convergence: 'Convergência', reason: 'Motivo', files: 'Arquivos', verify: 'Verificar', gap: 'lacuna', gaps: ['ausente', 'parcial', 'contradiz'], suite: 'suíte' },
  en: { purpose: 'Purpose', requirements: 'Requirements', code: 'Code', convergence: 'Convergence', reason: 'Reason', files: 'Files', verify: 'Verify', gap: 'gap', gaps: ['missing', 'partial', 'contradicts'], suite: 'suite' },
};
// Só há textos em português e inglês: "en", "en-US"... usam inglês; qualquer outro idioma, português.
const langKey = (language) => (/^en(?![a-z])/i.test(language ?? '') ? 'en' : 'pt');
export const words = (root) => WORDS[langKey(loadConfig(root).language)];
export const templatePath = (templates, language, name) => path.join(templates, ...(langKey(language) === 'en' ? ['en'] : []), name);

const ID = '[A-Z][A-Z0-9]*-\\d{3,}';
const RE_REQ = new RegExp(`^### +(${ID}): +(\\S.*)$`);
const RE_SCN = new RegExp(`^#### +(${ID})\\.(\\d+): +(\\S.*)$`);
const RE_TASK = /^- \[( |x|X)\] +(T\d{3,})\b(.*)$/;
const RE_NORM = /(?<![\p{L}])(SHALL|MUST|DEVE|DEVEM|DEVER[ÁA]|DEVER[ÃA]O)(?![\p{L}])/u;
const RE_WHEN = /(?<![\p{L}])(WHEN|QUANDO)(?![\p{L}])/iu;
const RE_THEN = /(?<![\p{L}])(THEN|ENT[ÃA]O)(?![\p{L}])/iu;
const RE_OPEN = /\[(ESCLARECER|NEEDS CLARIFICATION)\b[^\]]*\]/i;
const RE_TEMPLATE = /\{\{[^}]*\}\}/;
const RE_VAGUE = /(?<![\p{L}])(r[áa]pid[oa]s?|rapidamente|amig[áa]ve(?:l|is)|intuitiv[oa]s?|robust[oa]s?|adequad[oa]s?|adequadamente|apropriad[oa]s?|eficientes?|escal[áa]ve(?:l|is)|quando poss[íi]vel|se necess[áa]rio|etc|fast|quickly|user-friendly|robust|gracefully|appropriate(?:ly)?|efficient(?:ly)?|scalable|as needed)(?![\p{L}])/iu;
const SECTIONS = {
  ADDED: /^## +(ADDED|ADICIONAD[OA]S?)\b/i,
  MODIFIED: /^## +(MODIFIED|MODIFICAD[OA]S?)\b/i,
  REMOVED: /^## +(REMOVED|REMOVID[OA]S?)\b/i,
  PURPOSE: /^## +(PURPOSE|PROP[ÓO]SITO)\b/i,
};
const RE_CONVERGE_HEAD = /^## (Convergência|Convergence)$/;
const RE_REQS_HEAD = /^## +(REQUIREMENTS|REQUISITOS)\b/i;

// ---------- arquivos ----------
export const read = (f) => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const exists = (f) => fs.existsSync(f);
const slash = (p) => p.split(path.sep).join('/');
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
const now = () => new Date().toISOString();
const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};
function write(f, text) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  // Preserva CRLF em arquivos que já o usam, para não sujar o diff no Windows.
  const crlf = exists(f) && fs.readFileSync(f, 'utf8').includes('\r\n');
  fs.writeFileSync(f, crlf ? text.replace(/\n/g, '\r\n') : text);
}
const writeJson = (f, o) => write(f, JSON.stringify(o, null, 2) + '\n');
function readJson(f) {
  try { return JSON.parse(read(f)); } catch (e) { throw new SddError(`JSON inválido em ${f}: ${e.message}`); }
}
const dirs = (d) => (exists(d) ? fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : []);

export function findRoot(start) {
  let d = path.resolve(start);
  for (;;) {
    if (exists(path.join(d, 'sdd', 'config.json'))) return d;
    const up = path.dirname(d);
    if (up === d) return null;
    d = up;
  }
}
export function loadConfig(root) {
  const c = { ...DEFAULT_CONFIG, ...readJson(path.join(root, 'sdd', 'config.json')) };
  if (!GUARDS.includes(c.guard)) throw new SddError(`guard inválido em sdd/config.json: "${c.guard}" (use ${GUARDS.join(', ')})`);
  try { new RegExp(c.testPathRegex); } catch { throw new SddError('testPathRegex inválida em sdd/config.json'); }
  if (c.testCommand !== null && (typeof c.testCommand !== 'string' || !c.testCommand.trim())) throw new SddError('testCommand em sdd/config.json deve ser um texto com o comando, ou null.');
  if (typeof c.testReport !== 'string' || !c.testReport) throw new SddError('testReport inválido em sdd/config.json');
  return c;
}
const P = {
  specs: (r) => path.join(r, 'sdd', 'specs'),
  spec: (r, c) => path.join(r, 'sdd', 'specs', c, 'spec.md'),
  changes: (r) => path.join(r, 'sdd', 'changes'),
  change: (r, s) => path.join(r, 'sdd', 'changes', s),
  archive: (r) => path.join(r, 'sdd', 'archive'),
};

// Glob mínimo: "**" cruza pastas, "*" não. Sem "/", casa com o nome em qualquer pasta.
export function glob(pattern, rel) {
  const re = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*|\*|\?/g, (m) => ({ '**': '.*', '*': '[^/]*', '?': '[^/]' })[m]);
  return new RegExp(`^${re}$`, 'i').test(pattern.includes('/') ? rel : rel.split('/').pop());
}

// ---------- parsing ----------
// Apaga comentários HTML e blocos de código preservando a numeração das linhas.
export function maskedLines(text) {
  const noComments = text.replace(/<!--[\s\S]*?(-->|$)/g, (m) => m.replace(/[^\n]/g, ''));
  let fence = null;
  return noComments.split('\n').map((l) => {
    const m = l.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !l.trim().slice(m[1].length).trim()) fence = null;
      return '';
    }
    if (m) { fence = m[1]; return ''; }
    return l;
  });
}
export function parseSpec(text) {
  const raw = text.split('\n');
  const lines = maskedLines(text);
  const out = { reqs: [], sections: new Set(), orphans: [], purpose: '', reqsHead: -1, raw };
  let section = null, req = null, scn = null;
  const close = (i) => { if (req) { req.end = i; req = null; scn = null; } };
  lines.forEach((l, i) => {
    let m;
    if (/^##? /.test(l)) {
      close(i);
      section = Object.keys(SECTIONS).find((k) => SECTIONS[k].test(l)) ?? null;
      if (section) out.sections.add(section);
      if (RE_REQS_HEAD.test(l)) { out.reqsHead = i; section = 'MAIN'; }
    } else if (/^### /.test(l)) {
      close(i);
      if ((m = l.match(RE_REQ))) {
        req = { id: m[1], title: m[2].trim(), section, line: i + 1, start: i, end: lines.length, body: [], scenarios: [] };
        out.reqs.push(req);
      } else if (section && section !== 'PURPOSE') out.orphans.push({ line: i + 1, text: l });
    } else if (/^#### /.test(l) && req) {
      if ((m = l.match(RE_SCN))) {
        scn = { id: `${m[1]}.${m[2]}`, parent: m[1], title: m[3].trim(), manual: /\(manual\)\s*$/i.test(m[3]), line: i + 1, body: [] };
        req.scenarios.push(scn);
      } else out.orphans.push({ line: i + 1, text: l });
    } else if (scn) scn.body.push(l);
    else if (req) req.body.push(l);
    else if (section === 'PURPOSE') out.purpose += l + '\n';
  });
  for (const r of out.reqs) {
    for (const s of r.scenarios) s.hash = hash([s.title, ...s.body.map((l) => l.trim()).filter(Boolean)].join('\n'));
    r.text = raw.slice(r.start, r.end).join('\n').trimEnd();
    r.hash = hash(r.text);
  }
  out.purpose = out.purpose.trim();
  return out;
}
// "- Arquivos: `src/a.js` (novo), src/b/" -> ['src/a.js', 'src/b/']
function parsePaths(s) {
  const ticks = [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  return (ticks.length ? ticks : s.replace(/\([^)]*\)/g, '').split(/[,;]|\s(?:e|and)\s/))
    .map((p) => p.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/:\d+(-\d+)?$/, '')).filter((p) => p && !/\s{2,}/.test(p));
}
export function parseTasks(text) {
  const tasks = [];
  const bad = [];
  maskedLines(text).forEach((l, i) => {
    const m = l.match(RE_TASK);
    if (m) {
      const tags = [...m[3].matchAll(/\[([^\]]+)\]/g)].map((x) => x[1].trim());
      tasks.push({
        id: m[2], done: m[1] !== ' ', line: i + 1, parallel: tags.includes('P'),
        refs: tags.flatMap((t) => t.split(/\s*,\s*/)).filter((t) => new RegExp(`^${ID}$`).test(t)),
        infra: tags.some((t) => /^INFRA$/i.test(t)),
        deps: [...m[3].matchAll(/\((?:depende|depends)[^)]*\)/gi)].flatMap((x) => x[0].match(/T\d{3,}/g) ?? []),
        title: m[3].replace(/\[[^\]]+\]/g, '').replace(/\s+/g, ' ').trim(), verify: false, files: false, paths: [],
      });
    } else if (/^\s*[-*] \[.?\]/.test(l)) bad.push({ line: i + 1, text: l.trim() });
    else if (tasks.length) {
      const t = tasks[tasks.length - 1];
      if (/^\s+[-*] +(Verificar|Verify):\s*\S/i.test(l)) t.verify = true;
      const f = l.match(/^\s+[-*] +(?:Arquivos|Files):\s*(\S.*)/i);
      if (f) { t.files = true; t.paths.push(...parsePaths(f[1])); }
    }
  });
  return { tasks, bad };
}

// ---------- estado ----------
export function mainSpecs(root) {
  return dirs(P.specs(root)).filter((c) => exists(P.spec(root, c)))
    .map((cap) => ({ cap, file: P.spec(root, cap), ...parseSpec(read(P.spec(root, cap))) }));
}
export function mainIndex(root) {
  const idx = new Map();
  for (const s of mainSpecs(root)) for (const r of s.reqs) idx.set(r.id, { ...r, cap: s.cap });
  return idx;
}
export const listChanges = (root) => dirs(P.changes(root)).filter((s) => exists(path.join(P.change(root, s), 'state.json')));

export function loadChange(root, slug) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '')) throw new SddError(`Nome de mudança inválido: "${slug}" (use kebab-case, ex.: login-por-email)`);
  const dir = P.change(root, slug);
  if (!exists(path.join(dir, 'state.json'))) {
    const all = listChanges(root);
    throw new SddError(`Mudança "${slug}" não existe. Ativas: ${all.join(', ') || 'nenhuma'}`);
  }
  const state = readJson(path.join(dir, 'state.json'));
  const track = TRACKS[state.track];
  if (!track) throw new SddError(`Trilha inválida em ${slug}/state.json: ${state.track}`);
  const get = (n) => (exists(path.join(dir, n)) ? read(path.join(dir, n)) : null);
  const deltas = dirs(path.join(dir, 'specs')).filter((c) => exists(path.join(dir, 'specs', c, 'spec.md')))
    .map((cap) => { const file = path.join(dir, 'specs', cap, 'spec.md'); const text = read(file); return { cap, file, text, ...parseSpec(text) }; });
  const c = { root, slug, dir, state, track, deltas, intent: get(track.intent), design: get('design.md'), tasksText: get('tasks.md') };
  c.tasks = c.tasksText === null ? { tasks: [], bad: [] } : parseTasks(c.tasksText);
  c.hashes = {
    spec: hash([c.intent ?? '', ...deltas.map((d) => `${d.cap}\n${d.text}`)].join('\0')),
    design: hash(c.design ?? ''),
    // Marcar uma tarefa como feita não invalida a aprovação do plano.
    tasks: hash((c.tasksText ?? '').replace(/^- \[[xX]\]/gm, '- [ ]')),
  };
  return c;
}
const saveState = (c) => writeJson(path.join(c.dir, 'state.json'), c.state);

// 'none' | 'ok' | 'stale'. Um gate vence se o artefato ou qualquer gate anterior mudou.
export function gateStatus(c, gate) {
  const a = c.state.approvals?.[gate];
  if (!a) return 'none';
  if (a.hash !== c.hashes[gate]) return 'stale';
  const i = c.track.gates.indexOf(gate);
  if (i > 0) {
    const prev = c.track.gates[i - 1];
    if (gateStatus(c, prev) !== 'ok' || a.upstream !== chain(c, prev)) return 'stale';
  }
  return 'ok';
}
const chain = (c, gate) => hash(c.track.gates.slice(0, c.track.gates.indexOf(gate) + 1).map((g) => c.hashes[g]).join('|'));
const planHash = (c) => chain(c, 'tasks');

export function phase(c) {
  for (const g of c.track.gates) if (gateStatus(c, g) !== 'ok') return g;
  if (c.tasks.tasks.some((t) => !t.done)) return 'implement';
  if (c.state.verified?.plan !== planHash(c)) return 'verify';
  const config = loadConfig(c.root);
  // Rodar prove de novo pode revelar falha sem o código mudar: dependência, dado externo, teste instável.
  if (failingRun(c, config)) return 'verify';
  // A impressão do código é cara, então só é calculada quando o resto já confere.
  return c.state.verified.code === fingerprint(c.root, config) ? 'archive' : 'verify';
}
const NEXT = {
  spec: (s) => `/sdd:specify ${s}`, design: (s) => `/sdd:design ${s}`, tasks: (s) => `/sdd:tasks ${s}`,
  implement: (s) => `/sdd:implement ${s}`, verify: (s) => `/sdd:verify ${s}`, archive: (s) => `/sdd:archive ${s}`,
};
export function summary(root, slug) {
  const c = loadChange(root, slug);
  const ph = phase(c);
  const t = c.tasks.tasks;
  // Na trilha quick, spec pronta segue para as tarefas: a aprovação é única, no fim.
  const specReady = c.state.track === 'quick' && ph === 'spec' && !validateChange(c, 'spec').some((i) => i.level === 'error');
  const pr = ['implement', 'verify'].includes(ph) ? proof(c, loadConfig(root)) : null;
  return {
    slug, track: c.state.track, phase: ph,
    proof: pr && { configured: pr.configured, ran: !!pr.run, stale: pr.stale, changed: pr.changed, failed: pr.run?.fail ?? 0, done: pr.rows.filter((r) => ['proved', 'manual'].includes(r.state)).length, total: pr.rows.length },
    gates: Object.fromEntries(c.track.gates.map((g) => [g, gateStatus(c, g)])),
    tasks: { done: t.filter((x) => x.done).length, total: t.length },
    nextTask: ph === 'implement' ? t.find((x) => !x.done && x.deps.every((d) => t.find((y) => y.id === d)?.done))?.id ?? null : null,
    next: c.state.track === 'bugfix' && ['spec', 'tasks'].includes(ph) ? `/sdd:fix ${slug}` : NEXT[specReady ? 'tasks' : ph](slug),
  };
}

// ---------- validação ----------
function checkReqs(spec, rel, add, { delta, w }) {
  const seen = new Set();
  for (const o of spec.orphans) add('error', rel, o.line, `Título fora do padrão: "${o.text.trim()}". Use "### ABC-001: título" para requisitos e "#### ABC-001.1: título" para cenários.`);
  for (const r of spec.reqs) {
    if (delta && !['ADDED', 'MODIFIED', 'REMOVED'].includes(r.section)) { add('error', rel, r.line, `${r.id} está fora de uma seção ADDED, MODIFIED ou REMOVED.`); continue; }
    if (seen.has(r.id)) add('error', rel, r.line, `${r.id} aparece mais de uma vez neste arquivo.`);
    seen.add(r.id);
    if (r.section === 'REMOVED') {
      if (!/(Motivo|Reason)\W*:\W*\S/i.test(r.body.join('\n'))) add('error', rel, r.line, `${r.id}: remoção sem "${w.reason}:".`);
      continue;
    }
    const body = r.body.join('\n');
    if (!RE_NORM.test(body)) add('error', rel, r.line, `${r.id}: falta a frase normativa com DEVE (ou SHALL/MUST).`);
    const vague = body.match(RE_VAGUE);
    if (vague) add('warn', rel, r.line, `${r.id}: termo vago "${vague[0]}". Troque por um critério mensurável.`);
    if (!r.scenarios.length) add('error', rel, r.line, `${r.id}: nenhum cenário.`);
    const ids = new Set();
    for (const s of r.scenarios) {
      if (s.parent !== r.id) add('error', rel, s.line, `Cenário ${s.id} está dentro de ${r.id}.`);
      if (ids.has(s.id)) add('error', rel, s.line, `Cenário ${s.id} duplicado.`);
      ids.add(s.id);
      const b = s.body.join('\n');
      if (!RE_WHEN.test(b) || !RE_THEN.test(b)) add('error', rel, s.line, `Cenário ${s.id}: precisa de QUANDO e ENTÃO (WHEN/THEN).`);
      const v = b.match(RE_VAGUE);
      if (v) add('warn', rel, s.line, `Cenário ${s.id}: termo vago "${v[0]}".`);
    }
  }
}
function checkOpen(text, rel, add) {
  maskedLines(text).forEach((l, i) => {
    if (RE_OPEN.test(l)) add('error', rel, i + 1, 'Dúvida em aberto. Resolva com o usuário antes de aprovar.', 'open');
    if (RE_TEMPLATE.test(l)) add('error', rel, i + 1, `Campo do template não preenchido: ${l.match(RE_TEMPLATE)[0]}`, 'open');
  });
}
export function validateSpecs(root) {
  const issues = [];
  const add = (level, file, line, msg, kind) => issues.push({ level, file, line, msg, kind });
  const w = words(root);
  const owner = new Map();
  for (const s of mainSpecs(root)) {
    const rel = slash(path.relative(root, s.file));
    checkReqs(s, rel, add, { delta: false, w });
    checkOpen(s.raw.join('\n'), rel, add);
    if (s.reqsHead < 0) add('error', rel, 1, 'Falta a seção "## Requisitos" (ou "## Requirements").');
    for (const r of s.reqs) {
      if (owner.has(r.id) && owner.get(r.id) !== s.cap) add('error', rel, r.line, `${r.id} também existe em ${owner.get(r.id)}. IDs são únicos no projeto.`);
      owner.set(r.id, s.cap);
    }
  }
  return issues;
}
// upto: valida só até o gate informado (inclusive).
export function validateChange(c, upto = 'tasks') {
  const issues = [];
  const add = (level, file, line, msg, kind) => issues.push({ level, file, line, msg, kind });
  const rel = (f) => slash(path.relative(c.root, f));
  const w = words(c.root);
  const main = mainIndex(c.root);
  const gates = c.track.gates.slice(0, c.track.gates.indexOf(upto) + 1);
  const deltaReqs = c.deltas.flatMap((d) => d.reqs.map((r) => ({ ...r, cap: d.cap, file: rel(d.file) })));
  const file = (n) => rel(path.join(c.dir, n));

  if (c.intent === null) add('error', file(c.track.intent), 1, 'Arquivo ausente.');
  else checkOpen(c.intent, file(c.track.intent), add);
  if (!c.deltas.length && !c.state.noDelta) add('error', file('specs'), 1, 'Nenhum delta de spec. Crie specs/<capacidade>/spec.md, ou use "new --no-delta" se o comportamento especificado não muda.');
  const owner = new Map();
  for (const d of c.deltas) {
    const r = rel(d.file);
    checkReqs(d, r, add, { delta: true, w });
    checkOpen(d.text, r, add);
    if (!d.reqs.length) add('error', r, 1, 'Delta sem requisitos.');
    if (!exists(P.spec(c.root, d.cap)) && !d.purpose) add('error', r, 1, `Capacidade nova "${d.cap}": inclua "## ${w.purpose}".`);
    for (const q of d.reqs) {
      if (owner.has(q.id) && owner.get(q.id) !== d.cap) add('error', r, q.line, `${q.id} aparece em dois deltas.`);
      owner.set(q.id, d.cap);
      const m = main.get(q.id);
      if (q.section === 'ADDED' && m) add('error', r, q.line, `${q.id} já existe em ${m.cap}. Use MODIFIED ou outro ID.`);
      if (['MODIFIED', 'REMOVED'].includes(q.section)) {
        if (!m) add('error', r, q.line, `${q.id} não existe nas specs vivas. Use ADDED.`);
        else if (m.cap !== d.cap) add('error', r, q.line, `${q.id} pertence a "${m.cap}", não a "${d.cap}".`);
      }
    }
  }
  for (const other of listChanges(c.root).filter((s) => s !== c.slug)) {
    let o; try { o = loadChange(c.root, other); } catch { continue; }
    for (const q of o.deltas.flatMap((d) => d.reqs)) {
      const mine = deltaReqs.find((r) => r.id === q.id);
      if (mine) add(mine.section === 'ADDED' && q.section === 'ADDED' ? 'error' : 'warn', mine.file, mine.line, `${q.id} também é alterado pela mudança ativa "${other}".`);
    }
  }
  if (gates.includes('design')) {
    if (c.design === null) add('error', file('design.md'), 1, 'Arquivo ausente.');
    else checkOpen(c.design, file('design.md'), add);
  }
  if (gates.includes('tasks')) {
    const f = file('tasks.md');
    const { tasks, bad } = c.tasks;
    if (c.tasksText === null) add('error', f, 1, 'Arquivo ausente.');
    else {
      checkOpen(c.tasksText, f, add);
      if (!tasks.length) add('error', f, 1, 'Nenhuma tarefa no formato "- [ ] T001 [ABC-001] descrição".');
      for (const b of bad) add('error', f, b.line, `Item fora do padrão: "${b.text}". Use "- [ ] T001 [ABC-001] descrição".`);
      const ids = new Set();
      for (const t of tasks) {
        if (ids.has(t.id)) add('error', f, t.line, `${t.id} duplicada.`);
        for (const d of t.deps) if (!ids.has(d)) add('error', f, t.line, `${t.id} depende de ${d}, que não existe ou vem depois.`);
        ids.add(t.id);
        if (!t.refs.length && !t.infra) add('error', f, t.line, `${t.id} não cita requisito. Use [ABC-001], ou [INFRA] para trabalho de suporte.`);
        for (const x of t.refs) if (!deltaReqs.some((r) => r.id === x) && !main.has(x)) add('error', f, t.line, `${t.id} cita ${x}, que não existe.`);
        if (!t.verify) add('error', f, t.line, `${t.id} sem linha "- ${w.verify}:".`);
        if (!t.files) add('warn', f, t.line, `${t.id} sem linha "- ${w.files}:".`);
      }
      const covered = new Set(tasks.flatMap((t) => t.refs));
      for (const r of deltaReqs) if (!covered.has(r.id)) add('error', f, 1, `${r.id} (${r.section}) não tem nenhuma tarefa.`);
      if (!deltaReqs.length && !covered.size && tasks.length) add('error', f, 1, 'Mudança sem delta: ao menos uma tarefa deve citar o requisito existente afetado. Se a área ainda não tem spec, registre o comportamento atual com /sdd:capture e cite o ID capturado.');
    }
  }
  return issues;
}

// ---------- rastreabilidade ----------
const SKIP = new Set(['node_modules', 'vendor', '.git', 'dist', 'build', 'bin', 'obj', 'target', '.next', 'coverage', '.venv', 'venv', '__pycache__']);
function projectFiles(root) {
  try {
    return execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\0').filter(Boolean);
  } catch {
    const out = [];
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(path.join(d, e.name)); }
        else if (e.isFile()) out.push(slash(path.relative(root, path.join(d, e.name))));
      }
    };
    walk(root);
    return out;
  }
}
// AUTH-001.2 também casa com AUTH_001_2, para linguagens que não aceitam "-" e "." em nomes.
const RE_REF = /(?<![A-Za-z0-9])([A-Za-z][A-Za-z0-9]*)[-_](\d{3,})[._](\d+)(?!\d)/g;
const refsIn = (s) => [...new Set([...s.matchAll(RE_REF)].map((m) => `${m[1].toUpperCase()}-${m[2]}.${m[3]}`))];
export function scanTests(root, config) {
  const re = new RegExp(config.testPathRegex);
  const hits = new Map();
  for (const f of new Set(projectFiles(root))) {
    if (f.startsWith('sdd/') || !re.test(f)) continue;
    const abs = path.join(root, f);
    let text;
    try { if (fs.statSync(abs).size > 2e6) continue; text = fs.readFileSync(abs, 'utf8'); } catch { continue; }
    text.split('\n').forEach((l, i) => {
      for (const id of refsIn(l)) {
        if (!hits.has(id)) hits.set(id, []);
        if (hits.get(id).length < 5) hits.get(id).push(`${f}:${i + 1}`);
      }
    });
  }
  return hits;
}
// Requisitos que a mudança entrega ou toca: os do delta e os existentes citados nas tarefas.
function scope(c) {
  const main = mainIndex(c.root);
  const all = c.deltas.flatMap((d) => d.reqs);
  const own = new Set(all.map((r) => r.id));
  const cited = [...new Set(c.tasks.tasks.flatMap((t) => t.refs))].filter((id) => !own.has(id) && main.has(id)).map((id) => main.get(id));
  return { main, reqs: [...all.filter((r) => r.section !== 'REMOVED'), ...cited], ids: new Set([...own, ...cited.map((r) => r.id)]) };
}
export function trace(root, config, c = null) {
  const reqs = c ? scope(c).reqs : mainSpecs(root).flatMap((s) => s.reqs);
  const hits = scanTests(root, config);
  const rows = reqs.flatMap((r) => r.scenarios.map((s) => ({
    id: s.id, title: s.title, req: r.id, tests: hits.get(s.id) ?? [],
    tasks: c ? c.tasks.tasks.filter((t) => t.refs.includes(r.id)).map((t) => t.id) : [],
    status: hits.has(s.id) ? 'test' : s.manual ? 'manual' : 'missing',
  })));
  return { rows, missing: rows.filter((r) => r.status === 'missing').map((r) => r.id) };
}

// ---------- prova por cenário ----------
const decode = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|amp|quot|apos));/gi, (_, h, d, n) => (n ? { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(h ? parseInt(h, 16) : Number(d))));
// Lê JUnit XML, o formato que quase todo executor de testes sabe gerar.
export function parseJUnit(xml) {
  const text = xml.replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
  const attr = (s, n) => { const m = s.match(new RegExp(`(?:^|\\s)${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`)); return m ? decode(m[1] ?? m[2]) : ''; };
  const cases = [], suites = [];
  let cur = null;
  for (const m of text.matchAll(/<(\/?)(testsuite|testcase|failure|error|skipped)(?=[\s\/>])((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    const [, close, tag, raw] = m;
    const self = /\/\s*$/.test(raw);
    if (tag === 'testsuite') { if (close) suites.pop(); else if (!self) suites.push(attr(raw, 'name')); }
    else if (tag === 'testcase') {
      if (close) { cur = null; continue; }
      cur = { name: attr(raw, 'name'), full: [...suites, attr(raw, 'classname'), attr(raw, 'name')].join(' '), status: 'pass', message: '' };
      cases.push(cur);
      if (self) cur = null;
    } else if (cur && !close) {
      if (tag === 'skipped') { if (cur.status === 'pass') cur.status = 'skip'; }
      else {
        cur.status = 'fail';
        const body = self ? '' : decode(text.slice(m.index + m[0].length).split('<', 1)[0]);
        cur.message ||= (attr(raw, 'message') || body).trim().split('\n')[0].slice(0, 200);
      }
    }
  }
  return cases;
}
// Impressão digital do código: muda quando qualquer arquivo relevante muda, inclusive fora do Git.
function codeFiles(root, config) {
  const skip = [...config.guardIgnore, config.testReport];
  return [...new Set(projectFiles(root))].filter((f) => !f.startsWith('sdd/') && !skip.some((g) => glob(g, f))).sort();
}
export function fingerprint(root, config) {
  const h = crypto.createHash('sha256');
  for (const f of codeFiles(root, config)) {
    let b;
    try { b = fs.readFileSync(path.join(root, f)); } catch { continue; }
    // Ignora CRLF x LF, para a prova valer em outra máquina.
    h.update(`${f}\0`).update(crypto.createHash('sha256').update(b.includes(13) ? Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1') : b).digest());
  }
  return h.digest('hex').slice(0, 16);
}
function changedSince(root, config, at) {
  const t = Date.parse(at);
  return codeFiles(root, config).filter((f) => { try { return fs.statSync(path.join(root, f)).mtimeMs > t; } catch { return false; } }).slice(0, 5);
}
const evidenceFile = (c) => path.join(c.dir, 'evidence.json');
const loadEvidence = (c) => (exists(evidenceFile(c)) ? readJson(evidenceFile(c)) : { schema: 1, red: {}, run: null });
// Última rodada completa, se algum teste falhou nela, cite ele um cenário ou não.
const failingRun = (c, config) => { const { run } = loadEvidence(c); return config.testCommand && run?.fail ? run : null; };
export const failCount = (n) => `${n} ${n === 1 ? 'teste falhando' : 'testes falhando'}`;
function failingError(c, config, run) {
  const p = proof(c, config, run);
  const own = p.rows.filter((r) => r.state === 'failing').map((r) => r.id);
  const more = run.fail - run.failed.length;
  return new SddError([
    `A última prova tem ${failCount(run.fail)}. Isto não pode ser aceito como lacuna.`,
    ...(own.length ? [`  Cenários com teste falhando: ${own.join(', ')}`] : []),
    ...(p.regressions.length ? [`  Cenários de outras specs, com teste falhando: ${p.regressions.join(', ')}`] : []),
    `  Testes: ${run.failed.join('; ')}${more > 0 ? ` e mais ${more}` : ''}`,
    `Corrija e rode de novo: prove ${c.slug}`,
  ].join('\n'));
}

export function prove(c, config, { only } = {}) {
  if (!config.testCommand) throw new SddError('Defina testCommand em sdd/config.json. Veja exemplos por linguagem com: doc prova');
  const pattern = config.testReport.replace(/\\/g, '/');
  const reports = () => {
    // Não usa a lista do Git: o relatório costuma estar no .gitignore.
    const parts = pattern.split('/');
    const n = parts.findIndex((x) => /[*?]/.test(x));
    if (n < 0) return exists(path.join(c.root, pattern)) ? [path.join(c.root, pattern)] : [];
    const base = path.join(c.root, ...parts.slice(0, n));
    const found = [];
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (!['node_modules', '.git'].includes(e.name)) walk(f); } else if (glob(pattern, slash(path.relative(c.root, f)))) found.push(f); } };
    if (exists(base)) walk(base);
    return found;
  };
  const stamp = (f) => { const s = fs.statSync(f); return `${s.mtimeMs}:${s.size}`; };
  const cache = path.join(c.root, 'sdd', '.cache');
  if (!exists(path.join(cache, '.gitignore'))) write(path.join(cache, '.gitignore'), '*\n');
  const before = new Map(reports().map((f) => [f, stamp(f)]));
  const command = only ? `${config.testCommand} ${only}` : config.testCommand;
  const r = spawnSync(command, { cwd: c.root, shell: true, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 30 * 60e3 });
  const tail = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-15).join('\n');
  if (r.error) throw new SddError(`Falha ao rodar "${command}": ${r.error.message}\n${tail}`);
  // Só vale relatório escrito agora: um arquivo antigo daria um verde falso.
  const fresh = reports().filter((f) => before.get(f) !== stamp(f));
  if (!fresh.length) throw new SddError(`"${command}" terminou (código ${r.status}) sem gerar relatório novo em ${config.testReport}.\n${tail}`);
  const cases = fresh.flatMap((f) => parseJUnit(read(f)));
  if (!cases.length) throw new SddError(`Nenhum teste foi executado por "${command}". É normal se o projeto ainda não tem testes.\n${tail}`);

  const seen = new Map();
  for (const t of cases) for (const id of refsIn(t.full)) seen.set(id, [...(seen.get(id) ?? []), t]);
  const results = {};
  for (const [id, ts] of seen) results[id] = ['fail', 'pass', 'skip'].find((s) => ts.some((t) => t.status === s));
  const ev = loadEvidence(c);
  const at = now();
  for (const s of scope(c).reqs.flatMap((q) => q.scenarios)) {
    if (results[s.id] === 'fail') ev.red[s.id] = { at, scenario: s.hash, message: seen.get(s.id).find((t) => t.status === 'fail').message };
  }
  const count = (s) => cases.filter((t) => t.status === s).length;
  const run = {
    at, command, code: fingerprint(c.root, config), exit: r.status, pass: count('pass'), fail: count('fail'), skip: count('skip'),
    failed: cases.filter((t) => t.status === 'fail').map((t) => t.name).slice(0, 20), results,
  };
  // Rodada parcial registra o vermelho, mas só a suíte inteira serve de prova final.
  if (!only) ev.run = run;
  writeJson(evidenceFile(c), ev);
  return { run, partial: !!only };
}
// Situação da prova de cada cenário. 'run' permite avaliar uma rodada parcial recém-feita.
export function proof(c, config, run = undefined) {
  const ev = loadEvidence(c);
  run ??= ev.run;
  const { main, reqs, ids } = scope(c);
  const rows = reqs.flatMap((r) => r.scenarios.map((s) => {
    const live = main.get(r.id)?.scenarios.find((x) => x.id === s.id);
    const isNew = ['ADDED', 'MODIFIED'].includes(r.section) && live?.hash !== s.hash;
    const red = ev.red[s.id]?.scenario === s.hash ? ev.red[s.id] : null;
    const res = run?.results[s.id];
    const state = res === 'fail' ? 'failing' : res === 'pass' ? (isNew && !red && !s.manual ? 'nored' : 'proved') : s.manual ? 'manual' : res === 'skip' ? 'skipped' : 'missing';
    return { id: s.id, req: r.id, title: s.title, state, red };
  }));
  const stale = !!ev.run && ev.run.code !== fingerprint(c.root, config);
  return {
    configured: !!config.testCommand, run, rows, stale, changed: stale ? changedSince(c.root, config, ev.run.at) : [],
    regressions: Object.keys(run?.results ?? {}).filter((id) => run.results[id] === 'fail' && !ids.has(id.split('.')[0]) && main.has(id.split('.')[0])),
    // Bug em requisito que já existia: ao menos um cenário precisa ter sido visto falhando.
    unreproduced: c.state.track === 'bugfix' && !!rows.length && !rows.some((r) => r.red),
  };
}

// ---------- convergência ----------
// Acrescenta uma tarefa que fecha lacuna de requisito já aprovado. Por não ampliar o escopo,
// mantém a aprovação, e o acréscimo fica registrado em state.json.
export function converge(c, { ref, gap, title, files, verify }) {
  if (gateStatus(c, 'tasks') !== 'ok') throw new SddError('As tarefas precisam estar aprovadas para receber convergência.');
  const w = words(c.root);
  const kind = Object.values(WORDS).map((x) => x.gaps.indexOf(gap)).find((i) => i >= 0);
  if (kind === undefined) throw new SddError(`--gap deve ser ${w.gaps.join(', ')}. O que a spec não pediu é decisão do usuário, não convergência.`);
  const one = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
  if (![title, files, verify].every(one)) throw new SddError('Informe a descrição, --files e --verify.');
  if (/[[\]]/.test(title)) throw new SddError('A descrição não pode ter colchetes: use --ref para o requisito.');
  const { reqs, ids } = scope(c);
  const [id, n] = (ref ?? '').split('.');
  if (!ids.has(id) || (n && !reqs.find((r) => r.id === id)?.scenarios.some((s) => s.id === ref))) throw new SddError(`${ref ?? '(sem --ref)'} não faz parte desta mudança. Escopo novo precisa entrar no delta e ser aprovado.`);
  const task = `T${String(Math.max(0, ...c.tasks.tasks.map((t) => Number(t.id.slice(1)))) + 1).padStart(3, '0')}`;
  const body = c.tasksText.trimEnd();
  const text = `${body}\n${maskedLines(body).some((l) => RE_CONVERGE_HEAD.test(l)) ? '' : `\n## ${w.convergence}\n\n`}- [ ] ${task} [${id}] ${n ? `${ref}: ` : ''}${one(title)} (${w.gap}: ${w.gaps[kind]})\n  - ${w.files}: ${one(files)}\n  - ${w.verify}: ${one(verify)}\n`;
  write(path.join(c.dir, 'tasks.md'), text);
  const next = loadChange(c.root, c.slug);
  const a = c.state.approvals.tasks;
  next.state.approvals.tasks = { ...a, hash: next.hashes.tasks, converged: [...(a.converged ?? []), { at: now(), task, ref, gap: w.gaps[kind] }] };
  next.state.verified = null;
  saveState(next);
  return task;
}

// ---------- memória do código ----------
// Que requisitos vivos cada arquivo sustenta. Fontes: "Arquivos:" das tarefas (ativas e arquivadas)
// e a seção "## Código" das specs vivas, para comportamento capturado de código existente.
export function codeMap(root) {
  const map = new Map();
  const add = (p, ids) => { if (!map.has(p)) map.set(p, new Set()); ids.forEach((i) => map.get(p).add(i)); };
  for (const base of [P.archive(root), P.changes(root)]) {
    for (const d of dirs(base)) {
      const f = path.join(base, d, 'tasks.md');
      if (exists(f)) for (const t of parseTasks(read(f)).tasks) if (t.refs.length) t.paths.forEach((p) => add(p, t.refs));
    }
  }
  const main = mainIndex(root);
  for (const s of mainSpecs(root)) {
    let on = false;
    for (const l of maskedLines(s.raw.join('\n'))) {
      if (/^## /.test(l)) on = /^## +(C[ÓO]DIGO|CODE)\b/i.test(l);
      const m = on && l.match(/^\s*[-*] +(.+?): +(.+)$/);
      if (m) parsePaths(m[1]).forEach((p) => add(p, m[2].match(new RegExp(ID, 'g')) ?? []));
    }
  }
  for (const [p, ids] of map) { for (const i of ids) if (!main.has(i)) ids.delete(i); if (!ids.size) map.delete(p); }
  return { map, main };
}
export function why(root, rel) {
  const { map, main } = codeMap(root);
  const ids = new Set();
  const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
  for (const [p, v] of map) if (same(p, rel) || (p.endsWith('/') && same(rel.slice(0, p.length), p)) || (/[*?]/.test(p) && glob(p, rel))) v.forEach((i) => ids.add(i));
  // IDs citados no próprio arquivo, como fazem os testes, também contam.
  try {
    const f = path.join(root, rel);
    if (fs.statSync(f).size < 2e6) for (const i of [...refsIn(read(f)).map((x) => x.split('.')[0]), ...(read(f).match(new RegExp(`(?<![A-Za-z0-9])${ID}`, 'g')) ?? [])]) if (main.has(i)) ids.add(i);
  } catch { /* arquivo novo */ }
  const busy = new Map();
  for (const s of listChanges(root)) { try { for (const r of loadChange(root, s).deltas.flatMap((d) => d.reqs)) busy.set(r.id, s); } catch { /* mudança inválida não impede a consulta */ } }
  return [...ids].sort().map((id) => {
    const r = main.get(id);
    const rule = r.body.join('\n').trim().split(/\n\s*\n/)[0].replace(/\s+/g, ' ');
    return { id, title: r.title, cap: r.cap, rule: rule.length > 240 ? `${rule.slice(0, 239)}…` : rule, change: busy.get(id) ?? null };
  });
}

// ---------- operações ----------
export function init(root, templates, { language, guard } = {}) {
  if (exists(path.join(root, 'sdd', 'config.json'))) throw new SddError('Este projeto já tem sdd/config.json.');
  if (guard && !GUARDS.includes(guard)) throw new SddError(`guard deve ser ${GUARDS.join(', ')}`);
  writeJson(path.join(root, 'sdd', 'config.json'), { ...DEFAULT_CONFIG, ...(language && { language }), ...(guard && { guard }) });
  const target = path.join(root, 'sdd', 'constitution.md');
  if (!exists(target)) write(target, read(templatePath(templates, language ?? DEFAULT_CONFIG.language, 'constitution.md')));
  for (const d of ['specs', 'changes', 'archive']) {
    fs.mkdirSync(path.join(root, 'sdd', d), { recursive: true });
    write(path.join(root, 'sdd', d, '.gitkeep'), '');
  }
}
export function newChange(root, templates, slug, { track = 'quick', noDelta = false } = {}) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '')) throw new SddError(`Nome inválido: "${slug ?? ''}" (use kebab-case, ex.: login-por-email)`);
  const t = TRACKS[track];
  if (!t) throw new SddError(`Trilha inválida: ${track} (use ${Object.keys(TRACKS).join(', ')})`);
  const dir = P.change(root, slug);
  if (exists(dir)) throw new SddError(`sdd/changes/${slug} já existe.`);
  const { language } = loadConfig(root);
  const tpl = (n) => {
    const own = path.join(root, 'sdd', 'templates', n);
    return read(exists(own) ? own : templatePath(templates, language, n));
  };
  write(path.join(dir, t.intent), tpl(t.intent));
  writeJson(path.join(dir, 'state.json'), { schema: 1, track, noDelta, created: now(), approvals: {}, base: {}, verified: null });
  return dir;
}
export function approve(c, gate) {
  const all = gate === 'all';
  if (all && c.state.track === 'full') throw new SddError('A trilha completa exige aprovar cada fase separadamente: spec, design e tasks.');
  if (!all && !c.track.gates.includes(gate)) throw new SddError(`Gate inválido para a trilha ${c.state.track}: ${gate}. Use ${c.track.gates.join(', ')}${c.state.track === 'full' ? '' : ' ou all'}.`);
  const list = all ? c.track.gates : [gate];
  const errors = validateChange(c, list.at(-1)).filter((i) => i.level === 'error');
  if (errors.length) throw Object.assign(new SddError(`Não dá para aprovar: ${errors.length} erro(s) de validação.`), { issues: errors });
  for (const g of list) {
    const i = c.track.gates.indexOf(g);
    const prev = c.track.gates[i - 1];
    if (prev && gateStatus(c, prev) !== 'ok') throw new SddError(`Aprove "${prev}" antes de "${g}".`);
    c.state.approvals[g] = { at: now(), hash: c.hashes[g], ...(prev && { upstream: chain(c, prev) }) };
    if (g === 'spec') {
      const main = mainIndex(c.root);
      c.state.base = Object.fromEntries(c.deltas.flatMap((d) => d.reqs).filter((r) => main.has(r.id)).map((r) => [r.id, main.get(r.id).hash]));
    }
  }
  c.state.verified = null;
  saveState(c);
  return list;
}
export function markVerified(c, config, { acceptGaps } = {}) {
  const ph = phase(c);
  if (!['verify', 'archive'].includes(ph)) throw new SddError(`A mudança ainda está na fase "${ph}".`);
  const p = proof(c, config);
  const pick = (s) => p.rows.filter((r) => r.state === s).map((r) => r.id);
  const gaps = [];
  if (!p.configured) {
    const all = p.rows.filter((r) => r.state !== 'manual').map((r) => r.id);
    if (all.length) gaps.push(['sem prova, porque testCommand não está definido em sdd/config.json (veja: doc prova)', all]);
  } else {
    if (!p.run) throw new SddError(`Nenhuma prova registrada. Rode: prove ${c.slug}`);
    if (p.stale) throw new SddError(`O código mudou depois da última prova${p.changed.length ? ` (${p.changed.join(', ')})` : ''}. Rode de novo: prove ${c.slug}`);
    if (p.run.fail) throw failingError(c, config, p.run);
    gaps.push(['sem teste executado', pick('missing')], ['com teste pulado', pick('skipped')], ['que passaram sem nunca ter falhado', pick('nored')]);
    if (p.unreproduced) gaps.push(['do bug, que nenhum teste reproduziu', [...new Set(p.rows.map((r) => r.req))]]);
    if (p.run.exit) gaps.push([`: o comando de teste terminou com código ${p.run.exit} sem apontar falha`, [words(c.root).suite]]);
  }
  const open = gaps.filter(([, ids]) => ids.length);
  if (open.length && !acceptGaps) throw new SddError(`Falta prova.\n${open.map(([t, ids]) => `  Cenários ${t}: ${ids.join(', ')}`).join('\n')}\nResolva, marque o cenário como (manual), ou use --accept-gaps "motivo" com a concordância do usuário.`);
  c.state.verified = { at: now(), plan: planHash(c), code: fingerprint(c.root, config), ...(open.length && { gaps: [...new Set(open.flatMap(([, ids]) => ids))], reason: acceptGaps }) };
  saveState(c);
  return c.state.verified;
}
export function archive(c, { dryRun = false, force = false } = {}) {
  const ph = phase(c);
  const config = loadConfig(c.root);
  const failing = ph === 'verify' && failingRun(c, config);
  if (failing) throw failingError(c, config, failing);
  if (ph !== 'archive') throw new SddError(`Só dá para arquivar depois de verificar. Fase atual: "${ph}".`);
  const errors = validateChange(c).filter((i) => i.level === 'error');
  if (errors.length) throw Object.assign(new SddError('A mudança tem erros de validação.'), { issues: errors });
  const main = mainIndex(c.root);
  const conflicts = Object.entries(c.state.base ?? {}).filter(([id, h]) => main.get(id)?.hash !== h).map(([id]) => id);
  if (conflicts.length && !force) throw new SddError(`Conflito: ${conflicts.join(', ')} mudou nas specs vivas depois da aprovação. Atualize o delta e aprove de novo.`);
  const dest = path.join(P.archive(c.root), `${today()}-${c.slug}`);
  if (exists(dest)) throw new SddError(`${slash(path.relative(c.root, dest))} já existe.`);

  // Calcula tudo antes de gravar, para nunca deixar as specs pela metade.
  const w = words(c.root);
  const plan = [];
  for (const d of c.deltas) {
    const f = P.spec(c.root, d.cap);
    const body = (r) => r.text.split('\n');
    const lines = exists(f) ? read(f).split('\n') : [`# ${d.cap}`, '', `## ${w.purpose}`, '', d.purpose, '', `## ${w.requirements}`, ''];
    const cur = parseSpec(lines.join('\n'));
    const by = (k) => d.reqs.filter((r) => r.section === k);
    const edits = [
      ...by('REMOVED').map((r) => ({ at: cur.reqs.find((x) => x.id === r.id), put: [] })),
      ...by('MODIFIED').map((r) => ({ at: cur.reqs.find((x) => x.id === r.id), put: [...body(r), ''] })),
    ].sort((a, b) => b.at.start - a.at.start);
    // ADDED entra depois do último requisito, ou logo após "## Requisitos".
    const last = cur.reqs.at(-1);
    if (!last && cur.reqsHead < 0) throw new SddError(`${slash(path.relative(c.root, f))} não tem a seção "## ${w.requirements}".`);
    const insertAt = last ? last.end : cur.reqsHead + 1;
    const added = by('ADDED').flatMap((r) => [...body(r), '']);
    if (added.length) lines.splice(insertAt, 0, '', ...added);
    for (const e of edits) lines.splice(e.at.start, e.at.end - e.at.start, ...e.put);
    const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
    const left = parseSpec(text).reqs.length;
    plan.push({ cap: d.cap, file: f, text, remove: left === 0, added: by('ADDED').map((r) => r.id), modified: by('MODIFIED').map((r) => r.id), removed: by('REMOVED').map((r) => r.id) });
  }
  if (!dryRun) {
    for (const p of plan) {
      if (p.remove) fs.rmSync(p.file, { force: true }); else write(p.file, p.text);
    }
    fs.mkdirSync(P.archive(c.root), { recursive: true });
    fs.renameSync(c.dir, dest);
  }
  return { dest: slash(path.relative(c.root, dest)), plan, conflicts };
}
// Próximo ID livre, olhando specs, mudanças ativas e arquivo: IDs nunca são reutilizados.
export function nextId(root, prefix) {
  if (!/^[A-Z][A-Z0-9]*$/.test(prefix ?? '')) throw new SddError('Prefixo inválido: use maiúsculas, ex.: AUTH');
  let max = 0;
  const re = new RegExp(`(?<![A-Z0-9])${prefix}-(\\d{3,})`, 'g');
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'templates') walk(f); }
      else if (e.name.endsWith('.md')) for (const m of read(f).matchAll(re)) max = Math.max(max, Number(m[1]));
    }
  };
  walk(path.join(root, 'sdd'));
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}
export { P as paths, slash };
