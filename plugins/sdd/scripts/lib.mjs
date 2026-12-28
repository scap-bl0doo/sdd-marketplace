// Núcleo determinístico do plugin SDD. Sem dependências; requer Node 18+.
// Tudo que decide se um gate passa vive aqui, e não no julgamento do modelo.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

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
  guardIgnore: ['*.md', '.github/**', '.vscode/**', '.claude/**', '.gitignore'],
  testPathRegex: '(^|/)(tests?|specs?|__tests__|e2e|cypress)/|[._-](test|spec)s?\\.|_test\\.|(^|/)test_|Tests?\\.\\w+$|\\.feature$',
};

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
  return c;
}
const P = {
  specs: (r) => path.join(r, 'sdd', 'specs'),
  spec: (r, c) => path.join(r, 'sdd', 'specs', c, 'spec.md'),
  changes: (r) => path.join(r, 'sdd', 'changes'),
  change: (r, s) => path.join(r, 'sdd', 'changes', s),
  archive: (r) => path.join(r, 'sdd', 'archive'),
};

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
    r.text = raw.slice(r.start, r.end).join('\n').trimEnd();
    r.hash = hash(r.text);
  }
  out.purpose = out.purpose.trim();
  return out;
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
        title: m[3].replace(/\[[^\]]+\]/g, '').replace(/\s+/g, ' ').trim(), verify: false, files: false,
      });
    } else if (/^\s*[-*] \[.?\]/.test(l)) bad.push({ line: i + 1, text: l.trim() });
    else if (tasks.length) {
      const t = tasks[tasks.length - 1];
      if (/^\s+[-*] +(Verificar|Verify):\s*\S/i.test(l)) t.verify = true;
      if (/^\s+[-*] +(Arquivos|Files):\s*\S/i.test(l)) t.files = true;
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
  return c.state.verified?.plan === planHash(c) ? 'archive' : 'verify';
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
  return {
    slug, track: c.state.track, phase: ph,
    gates: Object.fromEntries(c.track.gates.map((g) => [g, gateStatus(c, g)])),
    tasks: { done: t.filter((x) => x.done).length, total: t.length },
    nextTask: ph === 'implement' ? t.find((x) => !x.done && x.deps.every((d) => t.find((y) => y.id === d)?.done))?.id ?? null : null,
    next: c.state.track === 'bugfix' && ['spec', 'tasks'].includes(ph) ? `/sdd:fix ${slug}` : NEXT[specReady ? 'tasks' : ph](slug),
  };
}

// ---------- validação ----------
function checkReqs(spec, rel, add, { delta }) {
  const seen = new Set();
  for (const o of spec.orphans) add('error', rel, o.line, `Título fora do padrão: "${o.text.trim()}". Use "### ABC-001: título" para requisitos e "#### ABC-001.1: título" para cenários.`);
  for (const r of spec.reqs) {
    if (delta && !['ADDED', 'MODIFIED', 'REMOVED'].includes(r.section)) { add('error', rel, r.line, `${r.id} está fora de uma seção ADDED, MODIFIED ou REMOVED.`); continue; }
    if (seen.has(r.id)) add('error', rel, r.line, `${r.id} aparece mais de uma vez neste arquivo.`);
    seen.add(r.id);
    if (r.section === 'REMOVED') {
      if (!/(Motivo|Reason)\W*:\W*\S/i.test(r.body.join('\n'))) add('error', rel, r.line, `${r.id}: remoção sem "Motivo:".`);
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
  const owner = new Map();
  for (const s of mainSpecs(root)) {
    const rel = slash(path.relative(root, s.file));
    checkReqs(s, rel, add, { delta: false });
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
    checkReqs(d, r, add, { delta: true });
    checkOpen(d.text, r, add);
    if (!d.reqs.length) add('error', r, 1, 'Delta sem requisitos.');
    if (!exists(P.spec(c.root, d.cap)) && !d.purpose) add('error', r, 1, `Capacidade nova "${d.cap}": inclua "## Propósito".`);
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
        if (!t.verify) add('error', f, t.line, `${t.id} sem linha "- Verificar:".`);
        if (!t.files) add('warn', f, t.line, `${t.id} sem linha "- Arquivos:".`);
      }
      const covered = new Set(tasks.flatMap((t) => t.refs));
      for (const r of deltaReqs) if (!covered.has(r.id)) add('error', f, 1, `${r.id} (${r.section}) não tem nenhuma tarefa.`);
      if (!deltaReqs.length && !covered.size && tasks.length) add('error', f, 1, 'Mudança sem delta: ao menos uma tarefa deve citar o requisito existente afetado.');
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
export function scanTests(root, config) {
  const re = new RegExp(config.testPathRegex);
  const hits = new Map();
  for (const f of new Set(projectFiles(root))) {
    if (f.startsWith('sdd/') || !re.test(f)) continue;
    const abs = path.join(root, f);
    let text;
    try { if (fs.statSync(abs).size > 2e6) continue; text = fs.readFileSync(abs, 'utf8'); } catch { continue; }
    text.split('\n').forEach((l, i) => {
      for (const m of l.matchAll(RE_REF)) {
        const id = `${m[1].toUpperCase()}-${m[2]}.${m[3]}`;
        if (!hits.has(id)) hits.set(id, []);
        if (hits.get(id).length < 5) hits.get(id).push(`${f}:${i + 1}`);
      }
    });
  }
  return hits;
}
export function trace(root, config, c = null) {
  let reqs;
  if (c) {
    const main = mainIndex(root);
    const delta = c.deltas.flatMap((d) => d.reqs).filter((r) => r.section !== 'REMOVED');
    const gone = new Set(c.deltas.flatMap((d) => d.reqs.map((r) => r.id)));
    const cited = [...new Set(c.tasks.tasks.flatMap((t) => t.refs))].filter((id) => !gone.has(id) && main.has(id)).map((id) => main.get(id));
    reqs = [...delta, ...cited];
  } else reqs = mainSpecs(root).flatMap((s) => s.reqs);
  const hits = scanTests(root, config);
  const rows = reqs.flatMap((r) => r.scenarios.map((s) => ({
    id: s.id, title: s.title, req: r.id, tests: hits.get(s.id) ?? [],
    tasks: c ? c.tasks.tasks.filter((t) => t.refs.includes(r.id)).map((t) => t.id) : [],
    status: hits.has(s.id) ? 'test' : s.manual ? 'manual' : 'missing',
  })));
  return { rows, missing: rows.filter((r) => r.status === 'missing').map((r) => r.id) };
}

// ---------- operações ----------
export function init(root, templates, { language, guard } = {}) {
  if (exists(path.join(root, 'sdd', 'config.json'))) throw new SddError('Este projeto já tem sdd/config.json.');
  if (guard && !GUARDS.includes(guard)) throw new SddError(`guard deve ser ${GUARDS.join(', ')}`);
  writeJson(path.join(root, 'sdd', 'config.json'), { ...DEFAULT_CONFIG, ...(language && { language }), ...(guard && { guard }) });
  const target = path.join(root, 'sdd', 'constitution.md');
  if (!exists(target)) write(target, read(path.join(templates, 'constitution.md')));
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
  const tpl = (n) => {
    const own = path.join(root, 'sdd', 'templates', n);
    return read(exists(own) ? own : path.join(templates, n));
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
  const { missing } = trace(c.root, config, c);
  if (missing.length && !acceptGaps) throw new SddError(`Cenários sem teste: ${missing.join(', ')}. Escreva os testes, marque o cenário como (manual), ou use --accept-gaps "motivo" com a concordância do usuário.`);
  c.state.verified = { at: now(), plan: planHash(c), ...(missing.length && { gaps: missing, reason: acceptGaps }) };
  saveState(c);
  return c.state.verified;
}
export function archive(c, { dryRun = false, force = false } = {}) {
  const ph = phase(c);
  if (ph !== 'archive') throw new SddError(`Só dá para arquivar depois de verificar. Fase atual: "${ph}".`);
  const errors = validateChange(c).filter((i) => i.level === 'error');
  if (errors.length) throw Object.assign(new SddError('A mudança tem erros de validação.'), { issues: errors });
  const main = mainIndex(c.root);
  const conflicts = Object.entries(c.state.base ?? {}).filter(([id, h]) => main.get(id)?.hash !== h).map(([id]) => id);
  if (conflicts.length && !force) throw new SddError(`Conflito: ${conflicts.join(', ')} mudou nas specs vivas depois da aprovação. Atualize o delta e aprove de novo.`);
  const dest = path.join(P.archive(c.root), `${today()}-${c.slug}`);
  if (exists(dest)) throw new SddError(`${slash(path.relative(c.root, dest))} já existe.`);

  // Calcula tudo antes de gravar, para nunca deixar as specs pela metade.
  const plan = [];
  for (const d of c.deltas) {
    const f = P.spec(c.root, d.cap);
    const body = (r) => r.text.split('\n');
    const lines = exists(f) ? read(f).split('\n') : [`# ${d.cap}`, '', '## Propósito', '', d.purpose, '', '## Requisitos', ''];
    const cur = parseSpec(lines.join('\n'));
    const by = (k) => d.reqs.filter((r) => r.section === k);
    const edits = [
      ...by('REMOVED').map((r) => ({ at: cur.reqs.find((x) => x.id === r.id), put: [] })),
      ...by('MODIFIED').map((r) => ({ at: cur.reqs.find((x) => x.id === r.id), put: [...body(r), ''] })),
    ].sort((a, b) => b.at.start - a.at.start);
    // ADDED entra depois do último requisito, ou logo após "## Requisitos".
    const last = cur.reqs.at(-1);
    if (!last && cur.reqsHead < 0) throw new SddError(`${slash(path.relative(c.root, f))} não tem a seção "## Requisitos".`);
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
