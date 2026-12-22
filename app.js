import { criarStore, teste, limparUsuario } from './store.js';
const VERSAO = '1.8.4';
const main = document.querySelector('main'), header = document.querySelector('header'), nav = document.querySelector('nav');

/* ---------- utilidades ---------- */
const h = (tag, props, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) k in e ? e[k] = v : e.setAttribute(k, v);
  e.append(...filhos.flat().filter(x => x != null && x !== false));
  return e;
};
const R = v => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = s => { s = String(s).trim(); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = Number(s); return isFinite(n) && n > 0 ? n : 0; };
const cent = v => Math.round(v * 100) / 100;
const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const hoje = () => iso(new Date());
const dt = s => new Date(s + 'T12:00:00Z');
const mais = (s, n) => new Date(+dt(s) + n * 864e5).toISOString().slice(0, 10);
const maisMeses = (s, n) => { const d = dt(s), dia = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(Math.min(dia, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return d.toISOString().slice(0, 10); };
const segunda = s => mais(s, -((dt(s).getUTCDay() + 6) % 7));
const br = s => s.split('-').reverse().join('/');
const curto = s => br(s).slice(0, 5);
const DS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const TIPO = { peixe: 'Venda', mao: 'Mão de obra', servico: 'Serviço', despesa: 'Despesa', salario: 'Valor semanal' };
const FORMA = { dinheiro: 'Dinheiro', pix: 'Pix' };
const FIXOS = ['Osvaldo', 'João Malaquias', 'Luan'];
const venda = x => x.tipo === 'peixe';
const soma = (a, c = 'valor') => cent(a.reduce((s, x) => s + (Number(x[c]) || 0), 0));
const card = (...f) => h('section', { className: 'card' }, ...f);
const botao = (txt, fn, props) => h('button', { type: 'button', textContent: txt, onclick: fn, ...props });
const linha = (titulo, sub, ...dir) => h('div', { className: 'item' }, h('div', {}, h('div', { textContent: titulo }), sub && h('div', { className: 'mut', textContent: sub })), h('div', {}, ...dir));
const tabela = (cab, linhas) => h('div', { className: 'scroll' }, h('table', {}, h('tr', {}, cab.map(c => h('th', { textContent: c }))), linhas.map(l => h('tr', {}, l.map(c => h('td', { textContent: c }))))));
const campoTxt = (rotulo, props) => { const i = h('input', props); return [h('label', {}, rotulo, i), i]; };
const escolha = (rotulo, opcoes, valor) => { const s = h('select', {}, opcoes.map(([v, t]) => h('option', { value: v, textContent: t }))); if (valor != null) s.value = valor; return [h('label', {}, rotulo, s), s]; };

// pagamentos de um lançamento (pode ter sido pago em partes)
const pags = x => x.pags || (x.pagoEm ? [{ data: x.pagoEm, valor: x.valor }] : []);
const falta = x => cent(x.valor - soma(pags(x)));
const eventosPagos = lista => lista.flatMap(x => pags(x).map(p => ({ ...x, valor: p.valor, pagoEm: p.data, forma: p.forma || x.forma || '' })));
// salário da semana (segunda a domingo) vira 7 partes iguais, uma por dia, só para relatórios e gráficos
const rateio = l => l.flatMap(x => { if (x.tipo !== 'salario') return [x]; const i = segunda(x.data), p = cent(x.valor / 7); return DS.map((_, k) => ({ ...x, data: mais(i, k), valor: k === 6 ? cent(x.valor - p * 6) : p })); });
const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
function quaseIgual(a, b) { // no máximo uma letra de diferença
  if (a === b || Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const c = a.length > b.length ? 1 : 0, d = b.length > a.length ? 1 : 0, e = a.length === b.length ? 1 : 0;
  return a.slice(i + c + e) === b.slice(i + d + e);
}
function devedores(lista) {
  const m = new Map();
  for (const x of lista) if (venda(x) && falta(x) > 0) {
    const k = semAcento(x.desc);
    if (!m.has(k)) m.set(k, { nome: x.desc || 'Sem nome', compras: [] });
    m.get(k).compras.push(x);
  }
  return [...m.values()].map(p => ({ ...p, total: cent(p.compras.reduce((s, x) => s + falta(x), 0)), compras: p.compras.sort((a, b) => a.data.localeCompare(b.data)) })).sort((a, b) => b.total - a.total);
}
const R0 = v => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
const kgTxt = v => (Math.round(v * 10) / 10).toLocaleString('pt-BR') + ' kg';
function compradores(lista) {
  const m = new Map();
  for (const x of lista) if (venda(x) && semAcento(x.desc)) {
    const k = semAcento(x.desc);
    if (!m.has(k)) m.set(k, { nome: x.desc, valor: 0, n: 0, kg: 0, devendo: 0, tipos: new Map(), compras: [] });
    const g = m.get(k);
    g.valor = cent(g.valor + x.valor); g.n++; g.kg += x.kg || 0; g.devendo = cent(g.devendo + falta(x)); g.compras.push(x);
    g.tipos.set(x.peixe || 'Venda', (g.tipos.get(x.peixe || 'Venda') || 0) + (x.kg || 0));
  }
  return [...m.values()];
}
const barras = linhas => {
  const max = Math.max(...linhas.map(l => l.v), 1);
  return h('div', { className: 'barras' }, linhas.map(l => { const pr = h('div', { className: 'pr' + (l.top ? ' top' : '') }); pr.style.width = (l.v > 0 ? Math.max(l.v / max * 100, 2) : 0) + '%'; return h('div', { className: 'barra' }, h('span', { textContent: l.r }), h('div', { className: 'tr' }, pr), h('b', { textContent: l.t })); }));
};
const nomesConhecidos = () => [...new Map(D.lancamentos.filter(x => venda(x) && x.desc).map(x => [semAcento(x.desc), x.desc])).values()];

// quadradinhos dos peixes (desenhos próprios)
const desenhoPeixe = tipo => {
  const olho = '<circle cx="17" cy="29" r="2.6" fill="#111"/>';
  const corpo = {
    'Tilápia': '<path d="M8 32C18 12 40 14 49 28L60 19V45L49 36C40 50 18 52 8 32Z" fill="#9aa9ad"/><path d="M24 20L22 45M32 19L31 47M40 23L40 43" stroke="#5d6f75" stroke-width="3"/><path d="M22 18Q34 8 45 24" fill="#c76b5b"/>',
    'Tambaqui': '<path d="M7 31C16 7 42 9 50 27L61 17V47L50 37C42 57 15 56 7 31Z" fill="#6f7f3a"/><path d="M8 34C18 58 42 55 50 37C36 42 20 42 8 34Z" fill="#23271c"/>',
    'Surubim': '<path d="M3 33C10 21 36 22 50 29L61 21V43L50 36C36 44 12 45 3 33Z" fill="#a8a9a0"/><g fill="#33352f"><circle cx="25" cy="29" r="2.4"/><circle cx="33" cy="33" r="2.4"/><circle cx="41" cy="30" r="2.4"/><circle cx="31" cy="26" r="1.8"/><circle cx="45" cy="35" r="1.8"/></g><path d="M6 35Q8 48 22 51M9 37Q16 46 28 46" stroke="#55574f" stroke-width="1.6" fill="none"/>',
    'Panga': '<path d="M5 32C14 20 36 21 50 29L61 19V45L50 35C36 45 16 45 5 32Z" fill="#7f9db5"/><path d="M6 34C20 45 36 42 50 35C34 36 20 37 6 34Z" fill="#e3edf2"/><path d="M28 22L34 11L38 24" fill="#5b7c96"/><path d="M7 34Q9 45 18 48" stroke="#41576a" stroke-width="1.6" fill="none"/>',
    'Galinha': '<path d="M12 30C12 48 26 54 38 50S54 34 54 20L42 30C36 34 30 30 28 22C26 14 16 14 14 22Z" fill="#fff"  stroke="#b9925f" stroke-width="2"/><path d="M15 17q1-8 5-3q3-7 6 0q5-3 3 6Z" fill="#d23c2e"/><path d="M14 23L6 27L14 30Z" fill="#f2a22c"/><circle cx="19" cy="23" r="2.3" fill="#111"/><path d="M28 50v10M38 50v10" stroke="#f2a22c" stroke-width="3"/>',
    'Capote': '<path d="M14 30C10 52 36 58 50 48C60 40 58 26 44 24C34 24 28 30 24 28L22 14H15Z" fill="#3b404a"/><g fill="#fff"><circle cx="28" cy="38" r="1.7"/><circle cx="36" cy="33" r="1.7"/><circle cx="45" cy="34" r="1.7"/><circle cx="33" cy="45" r="1.7"/><circle cx="42" cy="43" r="1.7"/><circle cx="50" cy="40" r="1.7"/></g><circle cx="18" cy="15" r="7" fill="#dfe7ee"/><path d="M15 9l4-6l4 8Z" fill="#c9822f"/><path d="M12 16L5 19L13 21Z" fill="#c9822f"/><path d="M16 20q-1 6 4 5Z" fill="#d23c2e"/><circle cx="18" cy="14" r="2" fill="#111"/><path d="M29 53v8M39 53v8" stroke="#c9822f" stroke-width="3"/>',
    'Bode': '<path d="M22 18C16 2 4 6 6 16C10 10 16 12 19 22ZM42 18C48 2 60 6 58 16C54 10 48 12 45 22Z" fill="#6b5a48"/><path d="M18 26L4 30L17 36ZM46 26L60 30L47 36Z" fill="#a9825c"/><path d="M18 20C24 14 40 14 46 20L42 44Q32 54 22 44Z" fill="#c9a077"/><path d="M27 49L32 63L37 49Z" fill="#efe4d3"/><ellipse cx="32" cy="44" rx="9" ry="7" fill="#efe4d3"/><g fill="#111"><circle cx="25" cy="28" r="2.6"/><circle cx="39" cy="28" r="2.6"/><circle cx="29" cy="44" r="1.4"/><circle cx="35" cy="44" r="1.4"/></g>',
    'Boi': '<path d="M18 20C6 20 2 12 6 5C8 12 14 13 23 14ZM46 20C58 20 62 12 58 5C56 12 50 13 41 14Z" fill="#e8dcc4"/><path d="M17 24L3 28L16 34ZM47 24L61 28L48 34Z" fill="#6e3f26"/><path d="M16 15Q32 8 48 15L45 42Q32 54 19 42Z" fill="#8a5130"/><ellipse cx="32" cy="48" rx="16" ry="11" fill="#e9b8a0"/><g fill="#111"><circle cx="24" cy="28" r="2.8"/><circle cx="40" cy="28" r="2.8"/><ellipse cx="26" cy="48" rx="2.2" ry="3"/><ellipse cx="38" cy="48" rx="2.2" ry="3"/></g>',
    'Sortidos': '<path d="M6 20c7-9 18-8 23 0l7-5v14l-7-5c-5 8-16 9-23-4Z" fill="#c08457"/><path d="M28 40c7-9 18-8 23 0l7-5v14l-7-5c-5 8-16 9-23-4Z" fill="#9a6a45"/><circle cx="13" cy="19" r="2" fill="#111"/><circle cx="35" cy="39" r="2" fill="#111"/>'
  };
  const s = h('span', { className: 'desenho' });
  s.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true">' + (corpo[tipo] ? corpo[tipo] + (PADRAO.slice(0, 4).includes(tipo) ? olho : '') : '<circle cx="32" cy="32" r="26" fill="#8a5a3b"/><path d="M32 20v24M20 32h24" stroke="#fff" stroke-width="5" stroke-linecap="round"/>') + '</svg>';
  return s;
};
const fotoPeixe = src => { const s = h('span', { className: 'desenho foto-t' }), i = document.createElement('img'); i.src = src; i.alt = ''; s.append(i); return s; };
const PADRAO = ['Tilápia', 'Tambaqui', 'Surubim', 'Panga', 'Outro'];
const EM_BREVE = ['Galinha', 'Capote', 'Bode', 'Boi'];
const icone = nome => PADRAO.find(p => semAcento(p) === semAcento(nome)) || (nome === 'Sortidos' ? 'Sortidos' : 'Outro');

// gráfico de linhas
function grafico(rotulos, series) {
  const W = 320, H = 170, L = 46, T = 10, B = 24, NS = 'http://www.w3.org/2000/svg';
  // escala com valores redondos: zero, máximo e faixas intermediárias
  const vals = series.flatMap(s => s.v), alto = Math.max(0, ...vals), baixo = Math.min(0, ...vals);
  const bruto = (Math.max(alto, -baixo) || 300) / 3, base = 10 ** Math.floor(Math.log10(bruto)), passo = base * [1, 2, 2.5, 3, 4, 5, 10].find(m => m * base >= bruto);
  const max = Math.ceil(alto / passo) * passo || (baixo < 0 ? 0 : passo * 3), min = Math.floor(baixo / passo) * passo;
  const x = i => L + (rotulos.length < 2 ? 0 : i * (W - L - 12) / (rotulos.length - 1)), y = v => T + (max - v) * (H - T - B) / (max - min);
  const el = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': series.map(s => s.n).join(' e ') });
  const curtoR = v => Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mil' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  for (let k = Math.round(min / passo); k <= Math.round(max / passo); k++) { const v = k * passo; svg.append(el('line', { x1: L, x2: W - 8, y1: y(v), y2: y(v), stroke: 'var(--line)', 'stroke-width': v ? 1 : 2 }), el('text', { x: L - 5, y: y(v) + 3, 'text-anchor': 'end', 'font-size': 9, fill: 'var(--mut)' }, curtoR(v))); }
  rotulos.forEach((r, i) => svg.append(el('text', { x: x(i), y: H - 8, 'text-anchor': i === 0 ? 'start' : i === rotulos.length - 1 ? 'end' : 'middle', 'font-size': rotulos.length > 8 ? 8 : 9, fill: 'var(--mut)' }, r.split(' a ')[0])));
  for (const s of series) {
    svg.append(el('polyline', { points: s.v.map((v, i) => x(i) + ',' + y(v)).join(' '), fill: 'none', stroke: s.cor, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    s.v.forEach((v, i) => svg.append(el('circle', { cx: x(i), cy: y(v), r: 3.5, fill: s.corPonto ? s.corPonto(v) : s.cor })));
  }
  // balão marrom sobre o ponto tocado
  const balao = el('g', { class: 'balao', 'pointer-events': 'none' });
  let aberto = null;
  const mostrar = i => {
    balao.replaceChildren();
    if (aberto === i) return void (aberto = null);
    aberto = i;
    const ex = series[0].extra?.(i), larg = 150, alt = 22 + series.length * 14 + (ex ? 14 : 0), topo = Math.min(...series.map(s => y(s.v[i])));
    const bx = Math.max(2, Math.min(W - larg - 2, x(i) - larg / 2)), by = topo - alt - 9 >= 1 ? topo - alt - 9 : Math.min(topo + 10, H - alt - 1);
    balao.append(el('line', { x1: x(i), x2: x(i), y1: T, y2: H - B, stroke: 'var(--acc)', 'stroke-dasharray': '3 3' }));
    for (const s of series) balao.append(el('circle', { cx: x(i), cy: y(s.v[i]), r: 6, fill: 'none', stroke: 'var(--acc)', 'stroke-width': 2 }));
    balao.append(el('rect', { x: bx, y: by, width: larg, height: alt, rx: 8, fill: '#4a2c18', stroke: '#c99a72', 'stroke-width': 1.5 }), el('text', { x: bx + 9, y: by + 14, 'font-size': 10, 'font-weight': 700, fill: '#fff6e6' }, rotulos[i]));
    series.forEach((s, k) => { const ly = by + 28 + k * 14, v = s.v[i], ruim = s.n === 'Despesa' || v < 0; balao.append(el('circle', { cx: bx + 12, cy: ly - 3.5, r: 3.5, fill: ruim ? '#ff8a75' : '#6fdc8c' }), el('text', { x: bx + 20, y: ly, 'font-size': 10, fill: '#fff6e6' }, (s.n === 'Lucro' && v < 0 ? 'Prejuízo' : s.n) + ' ' + R(Math.abs(v)))); });
    if (ex) balao.append(el('text', { x: bx + 9, y: by + 28 + series.length * 14, 'font-size': 10, fill: '#e8d3bc' }, ex));
  };
  const vao = rotulos.length < 2 ? W : (W - L - 12) / (rotulos.length - 1);
  rotulos.forEach((r, i) => { const a = el('rect', { class: 'toque', x: x(i) - vao / 2, y: 0, width: vao, height: H, fill: 'transparent' }); a.addEventListener('click', () => mostrar(i)); svg.append(a); });
  svg.append(balao);
  return [svg, h('div', { className: 'mut', textContent: 'Toque num ponto para ver os valores.' })];
}

/* ---------- preferências do aparelho ---------- */
let pref = { tema: 'auto', texto: '100', tela: false };
try { pref = { ...pref, ...JSON.parse(localStorage.getItem('sitio-pref')) }; } catch {}
let trava = null;
async function aplicarPref() {
  const r = document.documentElement;
  pref.tema === 'auto' ? r.removeAttribute('data-theme') : r.dataset.theme = pref.tema;
  r.style.fontSize = pref.texto + '%';
  try { localStorage.setItem('sitio-pref', JSON.stringify(pref)); } catch {}
  try {
    if (pref.tela && document.visibilityState === 'visible' && (!trava || trava.released)) trava = await navigator.wakeLock?.request('screen');
    if (!pref.tela && trava) { await trava.release(); trava = null; }
  } catch {}
}
document.addEventListener('visibilitychange', aplicarPref);
aplicarPref();

/* ---------- estado ---------- */
let store, eu = null, aba, ini = segunda(hoje()), dia = hoje(), modo = 'venda', periodo = 'semana', ref = hoje(), novaVersao = null;
let D = {}, prontos = new Set(), parar = [], erroDados = false;
const campo = () => eu.perfil === 'campo';

let ocupado = 0;
async function tentar(fn, ok) {
  if (Date.now() - ocupado < 15000) return false;
  ocupado = Date.now();
  try { await fn(); if (ok) alerta(ok); return true; }
  catch (e) { alerta(e.message === 'limite' ? 'Limite de 3 cadastros de Gestão atingido.' : e.message === 'rede' ? 'Requer internet para fechar o dia.' : 'Não deu certo. Confira a internet e tente de novo.'); return false; }
  finally { ocupado = 0; }
}
addEventListener('online', () => eu && desenhar());
addEventListener('offline', () => eu && desenhar());
let tAlerta;
function alerta(t) {
  let a = document.getElementById('alerta');
  if (!a) { a = h('div', { id: 'alerta', className: 'card aviso', role: 'status' }); a.style.cssText = 'position:fixed;left:16px;right:16px;bottom:90px;z-index:5'; document.body.append(a); }
  a.textContent = t; a.hidden = false; clearTimeout(tAlerta); tAlerta = setTimeout(() => a.hidden = true, 3500);
}

/* ---------- regras do negócio ---------- */
// Gestão só enxerga dias fechados (cópia em "dias"). Campo trabalha nos lançamentos.
const itens = () => campo() ? D.lancamentos : D.dias.flatMap(d => d.itens || []);
const entre = (a, i, f, c = 'data') => a.filter(x => x[c] && x[c] >= i && x[c] <= f);
const estado = d => D.estados.find(x => x.id === d)?.status || 'novo';
// O acerto usa só dinheiro que entrou ou saiu (pagoEm). Fiado fica de fora até ser pago.
function acerto(i) {
  const pagos = entre(eventosPagos(itens()), i, mais(i, 6), 'pagoEm'), vs = pagos.filter(venda), v = soma(vs), g = soma(pagos.filter(x => !venda(x)));
  return { v, g, r: cent(v - g), ent: cent(soma(vs.filter(x => x.forma !== 'pix')) - g), din: soma(vs.filter(x => x.forma === 'dinheiro')), pix: soma(vs.filter(x => x.forma === 'pix')), sf: soma(vs.filter(x => !FORMA[x.forma])) };
}
function cardAcerto() {
  const { v, g, r, ent, din, pix, sf } = acerto(ini), todos = itens(), ev = eventosPagos(todos), fim = mais(ini, 6);
  const quem = ent > 0 ? 'Campo entrega para Gestão' : ent < 0 ? 'Gestão cobre a diferença' : 'Ninguém entrega nada';
  const c = card(h('h2', { textContent: 'Acerto · ' + curto(ini) + ' a ' + curto(fim) }),
    linha('Vendas recebidas', null, h('b', { className: 'in', textContent: R(v) })),
    linha('Em dinheiro', null, h('b', { textContent: R(din) })), linha('No Pix', null, h('b', { textContent: R(pix) })), sf ? linha('Sem forma informada', null, h('b', { textContent: R(sf) })) : null,
    linha('Gastos pagos', null, h('b', { className: 'out', textContent: R(g) })),
    linha('Lucro da semana', null, h('b', { className: r < 0 ? 'out' : 'in', textContent: R(r) })),
    h('div', { className: 'mut', textContent: 'Valor a ser acertado em dinheiro' }), h('div', { className: 'big ' + (ent < 0 ? 'out' : 'in'), textContent: R(ent) }),
    tabela(['Dia', 'Recebido', 'Pago'], DS.map((n, k) => { const d = mais(ini, k), p = ev.filter(x => x.pagoEm === d); return [n + ' ' + curto(d), R(soma(p.filter(venda))), R(soma(p.filter(x => !venda(x))))]; })),
    linha('Sortidos vendidos na semana', null, h('b', { textContent: R(soma(entre(todos, ini, fim).filter(x => x.peixe === 'Sortidos'))) })),
    linha('Fiado a receber (fora do acerto)', null, h('b', { textContent: R(cent(devedores(todos).reduce((s, p) => s + p.total, 0))) })));
  const abertos = campo() ? D.estados.filter(e => e.status === 'aberto' && e.id >= ini && e.id <= fim) : D.dias.filter(d => d.emCorrecao && d.id >= ini && d.id <= fim);
  if (abertos.length) c.append(h('div', { className: 'out', textContent: (campo() ? 'Falta fechar: ' : 'Em correção: ') + abertos.map(x => curto(x.id)).join(', ') }));
  const feito = D.acertos.find(x => x.id === ini), sentido = v => v > 0 ? 'Campo repassa para Gestão' : v < 0 ? 'Gestão cobre' : 'Sem repasse';
  if (feito) {
    c.classList.add('aviso');
    c.append(h('div', { className: 'selo', textContent: '✓ Acerto feito em ' + br(feito.data) + ' · ' + R(Math.abs(feito.valor)) }));
    if (cent(ent - feito.valor)) c.append(h('div', { className: 'out', textContent: 'Os valores mudaram depois do acerto. Diferença: ' + R(Math.abs(cent(ent - feito.valor))) + (ent > feito.valor ? ' a entregar para Gestão.' : ' a devolver para Campo.') }));
  }
  if (!campo()) {
    let ok = false;
    const b = botao(feito ? 'Desfazer acerto' : 'Marcar acerto feito', () => {
      if (!ok) { ok = true; b.textContent = feito ? 'Confirmar: desfazer' : abertos.length ? 'Há dia em correção. Marcar mesmo assim?' : 'Confirmar ' + R(ent); return; }
      tentar(() => feito ? store.apagar('acertos', ini) : store.gravar('acertos', ini, { data: hoje(), valor: ent, lucro: r, vendas: v, gastos: g, dinheiro: din, pix, por: eu.nome }), feito ? 'Acerto desfeito.' : 'Acerto registrado.');
    }, { className: feito ? '' : 'p' });
    c.append(b);
  }
  const msg = ['*Sítio Palmeirinha*', 'Acerto de ' + curto(ini) + ' a ' + curto(fim), 'Vendas recebidas: ' + R(v), '  Em dinheiro: ' + R(din), '  No Pix: ' + R(pix), sf ? '  Sem forma informada: ' + R(sf) : '', 'Gastos pagos: ' + R(g), 'Lucro da semana: ' + R(r), 'Valor a ser acertado em dinheiro: ' + R(ent), 'Fiado a receber: ' + R(cent(devedores(todos).reduce((s, p) => s + p.total, 0))), feito ? 'Acerto feito em ' + br(feito.data) : '', abertos.length ? 'Atenção: há dia ainda aberto ou em correção.' : ''].filter(Boolean).join('\n');
  c.append(h('a', { className: 'botao', href: 'https://wa.me/?text=' + encodeURIComponent(msg), target: '_blank', rel: 'noopener', textContent: 'Mandar pelo WhatsApp' }));
  return c;
}
function cardHistorico() {
  const l = [...D.acertos].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 26);
  return card(h('h2', { textContent: 'Acertos feitos' }), l.length ? l.map(x => linha(curto(x.id) + ' a ' + curto(mais(x.id, 6)), (x.valor < 0 ? 'Gestão cobriu' : 'Campo entregou') + ' · em ' + br(x.data), h('b', { textContent: R(Math.abs(x.valor)) }))) : h('div', { className: 'mut', textContent: 'Nenhum acerto marcado ainda.' }));
}
const semanaNav = () => h('div', { className: 'nav' }, botao('‹', () => muda(-7), { ariaLabel: 'Semana anterior' }), h('strong', { textContent: curto(ini) + ' a ' + curto(mais(ini, 6)) }), botao('›', () => muda(7), { ariaLabel: 'Próxima semana' }));
function muda(n) { ini = mais(ini, n); dia = hoje() >= ini && hoje() <= mais(ini, 6) ? hoje() : ini; desenhar(); }

// refaz a cópia do dia que a Gestão enxerga
const copiar = (d, lista, net) => store[net ? 'gravarNet' : 'gravar']('dias', d, { itens: lista.filter(x => x.data === d).map(({ id, ...x }) => ({ ...x, id })), fechadoEm: new Date().toISOString(), reaberto: !!D.dias.find(x => x.id === d)?.reaberto, emCorrecao: false });

async function receber(compras, valor, forma) {
  let resto = cent(valor), lista = D.lancamentos;
  const dias = new Set();
  for (const x of compras) {
    const v = cent(Math.min(resto, falta(x)));
    if (v <= 0) continue;
    resto = cent(resto - v);
    const { id, ...d } = x, novo = { ...d, pags: [...pags(x), { data: hoje(), valor: v, forma: forma || null }] };
    novo.pagoEm = falta(novo) <= 0 ? hoje() : null;
    await store.gravar('lancamentos', id, novo);
    lista = lista.map(l => l.id === id ? { ...novo, id } : l);
    if (estado(x.data) === 'fechado') dias.add(x.data);
  }
  for (const d of dias) await copiar(d, lista);
}
let editLanc = null;
function formEditar(x) {
  const txt = v => String(v ?? '').replace('.', ','), peixe = venda(x) && x.peixe !== 'Sortidos', partes = [h('h2', { textContent: 'Corrigir ' + (x.peixe || TIPO[x.tipo]) })];
  let kg, preco, valor, tipo, cob;
  if (peixe) { let a, b; [a, kg] = campoTxt('Quilos', { id: 'ekg', inputMode: 'decimal', value: txt(x.kg) }); [b, preco] = campoTxt('Preço por kg (R$)', { id: 'epr', inputMode: 'decimal', value: txt(x.preco) }); partes.push(h('div', { className: 'row' }, a, b)); cob = campoCobrado('ecob', txt(Number(x.valor).toFixed(2))); partes.push(...cob.nos); cob.calculado(cent(x.kg * x.preco));
    for (const c of [kg, preco]) c.addEventListener('input', () => cob.preencher(cent(num(kg.value) * num(preco.value)))); }
  else { if (!venda(x)) { let l; [l, tipo] = escolha('Tipo', [['mao', 'Mão de obra'], ['servico', 'Serviço'], ['despesa', 'Despesa'], ['salario', 'Valor semanal']], x.tipo); partes.push(l); } let l; [l, valor] = campoTxt('Valor (R$)', { id: 'eva', inputMode: 'decimal', value: txt(x.valor) }); partes.push(l); }
  const [ld, desc] = campoTxt(venda(x) ? 'Nome de quem comprou' : 'Quem fez ou o que foi', { id: 'ede', maxLength: 80, value: x.desc || '' });
  const antes = falta(x) > 0 ? '0' : '1', [ls, pago] = escolha('Pagamento', [['1', venda(x) ? 'PG (pago)' : 'Pago'], ['0', venda(x) ? 'Fiado' : 'Pendente']], antes);
  const [lfm, fm] = escolha('Como pagou', [...(x.forma || pags(x).at(-1)?.forma ? [] : [['', 'Não informado']]), ['dinheiro', 'Dinheiro'], ['pix', 'Pix']], x.forma || pags(x).at(-1)?.forma || '');
  lfm.hidden = !venda(x) || antes === '0'; pago.onchange = () => { lfm.hidden = !venda(x) || pago.value === '0'; };
  const f = h('form', { id: 'fedit', className: 'aviso' }, ...partes, ld, ls, lfm, h('button', { className: 'p', textContent: 'Salvar correção' }), botao('Cancelar', () => { editLanc = null; desenhar(true); }));
  f.onsubmit = e => {
    e.preventDefault();
    const { id, ...d } = x, novo = { ...d, desc: desc.value.trim().replace(/\s+/g, ' ') };
    if (peixe) { novo.kg = num(kg.value); novo.preco = num(preco.value); novo.valor = novo.kg && novo.preco ? cent(num(cob.campo.value)) : 0; if (novo.preco !== x.preco) novo.promo = false; }
    else novo.valor = cent(num(valor.value));
    if (tipo) novo.tipo = tipo.value;
    if (!novo.valor) return alerta('Preencha os valores.');
    if (venda(x) && pago.value === '0' && !novo.desc) return alerta('No fiado, escreva o nome de quem comprou.');
    if (pago.value !== antes) { delete novo.pags; novo.pagoEm = pago.value === '1' ? x.data : null; }
    else if (novo.pags) { if (soma(novo.pags) > novo.valor) return alerta('Já foi recebido ' + R(soma(novo.pags)) + '. O valor não pode ser menor.'); novo.pagoEm = falta(novo) <= 0 ? novo.pags.at(-1).data : null; }
    if (venda(x)) novo.forma = pago.value === '0' ? null : (novo.pags ? (x.forma || null) : (fm.value || null));
    editLanc = null;
    tentar(() => store.gravar('lancamentos', id, novo), 'Corrigido.').then(() => desenhar(true));
  };
  return f;
}
function itemLanc(x, editavel) {
  if (editavel && editLanc === x.id && estado(x.data) === 'aberto') return formEditar(x);
  const dir = [h('b', { className: venda(x) ? 'in' : 'out', textContent: (venda(x) ? '+ ' : '− ') + R(x.valor) })];
  if (editavel) {
    dir.push(h('br'));
    if (falta(x) > 0) { const ok = 'Marcado. Entra no acerto desta semana.'; if (venda(x)) dir.push(botao('PG dinheiro', () => tentar(() => receber([x], falta(x), 'dinheiro'), ok)), botao('PG Pix', () => tentar(() => receber([x], falta(x), 'pix'), ok))); else dir.push(botao('Paguei', () => tentar(() => receber([x], falta(x)), ok))); }
    if (estado(x.data) === 'aberto') dir.push(botao('Editar', () => { editLanc = x.id; desenhar(true); }));
    if (estado(x.data) === 'aberto') { let ok = false; dir.push(botao('Excluir', e => { if (!ok) { ok = true; e.target.textContent = 'Confirmar'; } else tentar(() => store.apagar('lancamentos', x.id)); })); }
  }
  return linha(x.peixe ? x.peixe : TIPO[x.tipo], [curto(x.data), x.desc, x.kg ? x.kg.toLocaleString('pt-BR') + ' kg × ' + R(x.preco) : '', x.promo ? 'promoção' : '', venda(x) && falta(x) <= 0 ? FORMA[x.forma || pags(x).at(-1)?.forma] : '', falta(x) > 0 ? (venda(x) ? 'fiado' : 'pendente') + (pags(x).length ? ', falta ' + R(falta(x)) : '') : (x.pagoEm !== x.data ? 'pago em ' + curto(x.pagoEm) : '')].filter(Boolean).join(' · '), ...dir);
}

/* ---------- telas do Campo ---------- */
function telaDia() {
  const st = estado(dia), out = [semanaNav()];
  out.push(h('div', { className: 'dias' }, DS.map((n, k) => { const d = mais(ini, k), s = estado(d); return botao(n + ' ' + (s === 'fechado' ? '✓' : s === 'aberto' ? '●' : ''), () => { dia = d; desenhar(); }, { ariaPressed: String(d === dia) }); })));
  const nomeSt = { novo: 'Dia não aberto', aberto: 'Dia aberto', fechado: 'Dia fechado e enviado' }[st];
  const acao = st === 'aberto'
    ? botao('Fechar dia', () => tentar(async () => { await copiar(dia, D.lancamentos, true); await store.gravarNet('estados', dia, { status: 'fechado' }); }, 'Dia fechado ✅'), { className: 'p' })
    : botao(st === 'novo' ? 'Abrir dia' : 'Reabrir dia para corrigir', () => tentar(async () => {
      const c = D.dias.find(x => x.id === dia);
      if (c) { const { id, ...d } = c; await store.gravar('dias', id, { ...d, emCorrecao: true, reaberto: true }); }
      await store.gravar('estados', dia, { status: 'aberto' });
    }), { className: 'p', disabled: dia > hoje() });
  out.push(card(h('h2', { textContent: br(dia) }), h('div', { className: 'mut', textContent: nomeSt }), acao));
  if (st === 'aberto') out.push(h('div', { className: 'row' }, botao('Vendas', () => { modo = 'venda'; desenhar(); }, { ariaPressed: String(modo === 'venda') }), botao('Serviços e despesas', () => { modo = 'gasto'; desenhar(); }, { ariaPressed: String(modo === 'gasto') })), modo === 'venda' ? formVenda() : formGasto());
  if (st === 'aberto' && modo === 'venda') out.push(cardPeixes());
  const doDia = D.lancamentos.filter(x => x.data === dia);
  out.push(card(h('h2', { textContent: 'Lançamentos do dia' }), linha('Sortidos do dia', null, h('b', { textContent: R(soma(doDia.filter(x => x.peixe === 'Sortidos'))) })), doDia.length ? doDia.map(x => itemLanc(x, true)) : h('div', { className: 'mut', textContent: 'Nenhum lançamento.' })));
  const pend = D.lancamentos.filter(x => !venda(x) && !x.pagoEm && x.data !== dia);
  if (pend.length) out.push(card(h('h2', { textContent: 'Gastos pendentes de outros dias' }), pend.map(x => itemLanc(x, true))));
  if (eu.apagaDia && st !== 'novo') out.push(cardApagarDia());
  return out;
}
let apagandoDia = null;
function cardApagarDia() {
  if (apagandoDia !== dia) return card(botao('Apagar este dia', () => { apagandoDia = dia; desenhar(true); }));
  const doDia = D.lancamentos.filter(x => x.data === dia), [ls, senha] = campoTxt('Sua senha, para confirmar', { id: 'ads', type: 'password' });
  const f = h('form', { id: 'fapdia', className: 'aviso' }, h('h2', { textContent: 'Apagar ' + br(dia) }),
    doDia.length ? [h('div', { className: 'out', textContent: doDia.length + (doDia.length === 1 ? ' lançamento' : ' lançamentos') + ' (vendas ' + R(soma(doDia.filter(venda))) + ', gastos ' + R(soma(doDia.filter(x => !venda(x)))) + ') serão apagados. Não tem como desfazer.' }), ls] : h('div', { textContent: 'Dia sem lançamentos.' }),
    h('button', { className: 'p', textContent: 'Apagar dia' }), botao('Cancelar', () => { apagandoDia = null; desenhar(true); }));
  f.onsubmit = async e => {
    e.preventDefault();
    if (doDia.length) { try { await store.conferirSenha(senha.value); } catch { return alerta('Senha incorreta ou sem internet.'); } }
    const d = dia;
    await tentar(async () => { for (const x of doDia) await store.apagar('lancamentos', x.id); await store.apagar('dias', d); await store.apagar('estados', d); }, 'Dia apagado.');
    apagandoDia = null; desenhar(true);
  };
  return f;
}
const situacao = () => escolha('Situação', [['1', 'Pago'], ['0', 'Pendente (fiado)']]);
async function lancar(form, dados) {
  form.querySelector('button.p').disabled = true;
  const d = dia;
  if (!await tentar(() => store.gravar('lancamentos', null, { ...dados, data: d, autor: eu.id }), 'Feito ✅')) form.querySelector('button.p').disabled = false;
}
let sortido = false;
// total calculado + valor que foi de fato cobrado (com atalhos para arredondar)
function campoCobrado(id, inicial) {
  const [rotulo, campo] = campoTxt('Valor cobrado (R$)', { id, inputMode: 'decimal', value: inicial || '' }), atalhos = h('div', { className: 'chips' });
  const txt = v => v ? v.toFixed(2).replace('.', ',') : '';
  const calculado = total => atalhos.replaceChildren(...[...new Set([total, Math.floor(total), Math.ceil(total)])].filter(v => v > 0 && total % 1).map(v => botao(R(v), () => campo.value = txt(v))));
  return { nos: [rotulo, atalhos], campo, calculado, preencher: total => { campo.value = txt(total); calculado(total); } };
}
function formVenda() {
  const troca = h('div', { className: 'row' }, botao('Peixe', () => { sortido = false; desenhar(true); }, { ariaPressed: String(!sortido) }), botao('Sortidos', () => { sortido = true; desenhar(true); }, { ariaPressed: String(sortido) }));
  if (!sortido && !D.peixes.length) return card(troca, h('div', { textContent: 'Adicione o primeiro peixe em "Adicionar cultura e preços".' }));
  const [lp, peixe] = escolha('Peixe', D.peixes.map(p => [p.id, p.nome])), [lt, tab] = escolha('Preço', [['normal', 'Normal'], ['promo', 'Promocional']]);
  const [lk, kg] = campoTxt('Quilos', { id: 'kg', inputMode: 'decimal' }), [lv, valor] = campoTxt('Valor (R$)', { id: 'vs', inputMode: 'decimal' });
  const [ls, pago] = escolha('Pagamento', [['1', 'PG (pago)'], ['0', 'Fiado']]), [lf, forma] = escolha('Como pagou', [['dinheiro', 'Dinheiro'], ['pix', 'Pix']]);
  const [lc, comp] = campoTxt('Nome de quem comprou', { id: 'comp', maxLength: 80, autocomplete: 'off' });
  const total = h('div', { className: 'big' }), sug = h('div', { className: 'chips' }), pergunta = h('div', { className: 'pergunta' });
  let outraPessoa = '';
  const cob = campoCobrado('cob');
  const atual = () => { const p = D.peixes.find(x => x.id === peixe.value); return { p, promo: tab.value === 'promo' && !!p.promo, preco: tab.value === 'promo' && p.promo ? p.promo : p.normal }; };
  const usar = n => { comp.value = n; sug.replaceChildren(); pergunta.replaceChildren(); };
  const sugerir = () => { const t = semAcento(comp.value); sug.replaceChildren(...(t.length < 2 ? [] : nomesConhecidos().filter(n => semAcento(n).includes(t) && semAcento(n) !== t).slice(0, 6).map(n => botao(n, () => usar(n))))); pergunta.replaceChildren(); };
  const f = h('form', { id: 'fvenda' }, troca, sortido ? lv : [h('div', { className: 'row' }, lp, lt), lk, total, ...cob.nos], h('div', { className: 'row' }, ls, lf), lc, sug, pergunta, h('button', { className: 'p', textContent: 'Lançar venda' }));
  f.oninput = e => {
    // o valor cobrado só é refeito quando muda o peixe, a tabela ou o peso
    if (!sortido && (!e || [peixe, tab, kg].includes(e.target))) { const a = atual(), t = cent(num(kg.value) * a.preco); total.textContent = R(a.preco) + '/kg · Total ' + R(t); cob.preencher(t); }
    if (e?.target === comp) sugerir();
    lf.hidden = pago.value === '0';
  };
  f.onsubmit = e => {
    e.preventDefault();
    const nome = comp.value.trim().replace(/\s+/g, ' '), n = semAcento(nome), fiado = pago.value === '0';
    let base;
    if (sortido) { const v = cent(num(valor.value)); if (!v) return alerta('Preencha o valor.'); base = { peixe: 'Sortidos', kg: 0, valor: v }; }
    else { const a = atual(), q = num(kg.value); if (!q) return alerta('Preencha os quilos.'); const v = cent(num(cob.campo.value)); if (!v) return alerta('Preencha o valor cobrado.'); base = { peixe: a.p.nome, preco: a.preco, promo: a.promo, kg: q, valor: v }; }
    if (fiado && !nome) return alerta('No fiado, escreva o nome de quem comprou.');
    const conhecidos = nomesConhecidos(), igual = conhecidos.find(x => semAcento(x) === n);
    const enviar = final => lancar(f, { tipo: 'peixe', ...base, desc: final, pagoEm: fiado ? null : dia, forma: fiado ? null : forma.value });
    if (fiado && !igual && outraPessoa !== n) {
      const mesmos = conhecidos.filter(x => semAcento(x).startsWith(n + ' '));
      if (mesmos.length) return pergunta.replaceChildren(h('div', { textContent: 'Qual ' + nome + '? Toque no nome ou complete com o sobrenome.' }), ...mesmos.map(x => botao(x, () => usar(x))));
      const parecido = conhecidos.find(x => quaseIgual(semAcento(x), n));
      if (parecido) return pergunta.replaceChildren(h('div', { textContent: 'É a mesma pessoa que "' + parecido + '"?' }), botao('Sim, é ' + parecido, () => usar(parecido)), botao('Não, é outra pessoa', () => { outraPessoa = n; pergunta.replaceChildren(); alerta('Certo. Toque em Lançar venda.'); }));
    }
    enviar(igual || nome);
  };
  f.oninput();
  return f;
}
function formGasto() {
  const [lt, tipo] = escolha('Tipo', [['mao', 'Mão de obra'], ['servico', 'Serviço'], ['despesa', 'Despesa'], ['salario', 'Valor semanal']]);
  const [lv, valor] = campoTxt('Valor (R$)', { id: 'valor', inputMode: 'decimal' }), [ld, desc] = campoTxt('Quem fez ou o que foi', { id: 'desc', maxLength: 80 }), [ls, pago] = situacao();
  const [lq, quem] = escolha('Quem', FIXOS.map(n => [n, n])), dica = h('div', { className: 'mut', textContent: 'Valor semanal de cada um (segunda a domingo). Entra inteiro no acerto e é dividido pelos 7 dias nos relatórios.' });
  const f = h('form', { id: 'fgasto' }, lt, lq, lv, ld, dica, ls, h('button', { className: 'p', textContent: 'Lançar gasto' }));
  const ajusta = () => { const sal = tipo.value === 'salario'; lq.hidden = !sal; dica.hidden = !sal; ld.hidden = sal; };
  tipo.onchange = ajusta; ajusta();
  f.onsubmit = e => { e.preventDefault(); const v = cent(num(valor.value)); if (!v) return alerta('Preencha o valor.'); lancar(f, { tipo: tipo.value, valor: v, desc: tipo.value === 'salario' ? quem.value : desc.value.trim(), pagoEm: pago.value === '1' ? dia : null }); };
  return f;
}
let sel = null, cadAberto = false; // quadradinho escolhido: { tipo, id }
function cardPeixes() {
  const outros = D.peixes.filter(p => icone(p.nome) === 'Outro');
  const tile = (tipo, rotulo, reg) => { const b = botao('', () => { sel = { tipo, id: reg?.id || null }; cadAberto = true; desenhar(true); }, { className: 'tile', ariaPressed: String(!!sel && sel.tipo === tipo && sel.id === (reg?.id || null)) }); b.append(fotoOk(reg?.foto) ? fotoPeixe(reg.foto) : desenhoPeixe(tipo), h('span', { textContent: rotulo }), h('small', { textContent: reg ? R(reg.normal) + '/kg' : 'adicionar' })); return b; };
  const grade = h('div', { className: 'tiles' }, PADRAO.slice(0, 4).map(n => tile(n, n, D.peixes.find(p => semAcento(p.nome) === semAcento(n)))), outros.map(p => tile('Outro', p.nome, p)),
    EM_BREVE.map(n => { const b = botao('', () => alerta(n + ': em breve.'), { className: 'tile' }); b.append(desenhoPeixe(n), h('span', { textContent: n }), h('small', { textContent: 'em breve' })); return b; }),
    tile('Outro', 'Outro'));
  let f = null;
  if (sel) {
    const reg = D.peixes.find(p => p.id === sel.id), txt = v => v ? String(v).replace('.', ',') : '';
    const [ln, nome] = campoTxt('Nome', { id: 'pn', maxLength: 40, value: reg?.nome || (sel.tipo === 'Outro' ? '' : sel.tipo) });
    const [la, normal] = campoTxt('Preço normal (R$/kg)', { id: 'pa', inputMode: 'decimal', value: txt(reg?.normal) }), [lb, promo] = campoTxt('Promocional (R$/kg)', { id: 'pb', inputMode: 'decimal', placeholder: 'opcional', value: txt(reg?.promo) });
    ln.hidden = sel.tipo !== 'Outro';
    let fotoNova, pv = fotoOk(reg?.foto) ? fotoPeixe(reg.foto) : desenhoPeixe(sel.tipo);
    const arq = h('input', { type: 'file', accept: 'image/*', hidden: true }), tira = botao('Remover foto', () => { fotoNova = ''; troca(desenhoPeixe(sel.tipo)); tira.hidden = true; });
    tira.hidden = !fotoOk(reg?.foto);
    const troca = n => { pv.replaceWith(n); pv = n; };
    arq.onchange = async () => { const fl = arq.files[0]; if (!fl) return; try { fotoNova = await reduzirFoto(fl, 240); troca(fotoPeixe(fotoNova)); tira.hidden = false; } catch { alerta('Não consegui usar essa foto. Tente outra.'); } arq.value = ''; };
    const fotoBox = h('div', { className: 'foto' }, pv, h('div', {}, botao('Tirar ou escolher foto', () => arq.click()), tira), arq);
    f = h('form', { id: 'fpeixe' }, h('h2', { textContent: reg?.nome || sel.tipo }), fotoBox, ln, h('div', { className: 'row' }, la, lb), h('button', { className: 'p', textContent: 'Salvar' }), reg ? botao('Retirar da lista', () => { sel = null; tentar(() => store.apagar('peixes', reg.id), 'Retirado.'); }) : null);
    f.onsubmit = e => { e.preventDefault(); if (!nome.value.trim() || !num(normal.value)) return alerta('Preencha o nome e o preço normal.'); if (semAcento(nome.value) === 'sortidos') return alerta('Sortidos já tem botão próprio na venda.'); const id = sel.id; sel = null; tentar(() => store.gravar('peixes', id, { nome: nome.value.trim(), normal: num(normal.value), promo: num(promo.value), foto: fotoNova === undefined ? (fotoOk(reg?.foto) ? reg.foto : '') : fotoNova }), 'Peixe salvo.'); };
  }
  const d = h('details', { className: 'card', id: 'cad', open: cadAberto || !D.peixes.length }, h('summary', { textContent: 'Adicionar cultura e preços' }), grade, f);
  d.ontoggle = () => cadAberto = d.open;
  return d;
}

/* ---------- fiado ---------- */
let buscaF = '', buscaG = '';
function cardDevedor(p) {
  const partes = [h('h2', { textContent: p.nome }), h('div', { className: 'big out', textContent: R(p.total) }), p.compras.map(x => linha(x.peixe || 'Venda', curto(x.data) + (falta(x) < x.valor ? ' · de ' + R(x.valor) : ''), R(falta(x))))];
  if (campo()) {
    const [lv, valor] = campoTxt('Pagou só uma parte (R$)', { inputMode: 'decimal' });
    const [lfm, fm] = escolha('Recebeu em', [['dinheiro', 'Dinheiro'], ['pix', 'Pix']]);
    const pagar = v => tentar(() => receber(p.compras, v, fm.value), 'Recebido. Entra no acerto desta semana.');
    const f = h('form', {}, lv, h('button', { textContent: 'Receber esse valor' }));
    f.onsubmit = e => { e.preventDefault(); const v = cent(num(valor.value)); if (!v || v > p.total) return alerta('Digite um valor até ' + R(p.total) + '.'); pagar(v); };
    partes.push(lfm, botao('PG (pagou tudo)', () => pagar(p.total), { className: 'p' }), f);
  }
  return card(...partes);
}
function telaFiado() {
  const lista = devedores(itens()), total = cent(lista.reduce((s, p) => s + p.total, 0));
  const [lb, busca] = campoTxt('Buscar pelo nome', { id: 'bf', type: 'search', value: buscaF, autocomplete: 'off' }), area = h('div', { className: 'col' });
  const pintar = () => { const q = semAcento(buscaF), L = lista.filter(p => semAcento(p.nome).includes(q)); area.replaceChildren(...(L.length ? L.map(cardDevedor) : [card(h('div', { className: 'mut', textContent: lista.length ? 'Ninguém com esse nome.' : 'Ninguém está devendo.' }))])); };
  busca.oninput = () => { buscaF = busca.value; pintar(); };
  pintar();
  return [card(h('div', { className: 'mut', textContent: 'Fiado a receber' }), h('div', { className: 'big', textContent: R(total) })), lista.length ? card(lb) : null, area];
}

/* ---------- telas da Gestão ---------- */
function cardComparar(todos) {
  const f = i => { const a = entre(todos, i, mais(i, 6)), v = soma(a.filter(venda)), g = soma(a.filter(x => !venda(x))); return { v, g, l: cent(v - g) }; };
  const a = f(ini), b = f(mais(ini, -7));
  const linhaC = (nome, x, y, altaBoa) => {
    const d = cent(x - y), pct = y ? ' (' + Math.round(Math.abs(d) / Math.abs(y) * 100) + '%)' : '', bom = d === 0 ? '' : (d > 0) === altaBoa ? ' in' : ' out';
    return linha(nome, 'semana anterior ' + R(y), h('div', {}, h('b', { textContent: R(x) }), h('div', { className: 'mut' + bom, textContent: d === 0 ? 'igual' : (d > 0 ? '↑ ' : '↓ ') + R(Math.abs(d)) + pct })));
  };
  return card(h('h2', { textContent: 'Comparado com a semana anterior' }), linhaC('Vendas', a.v, b.v, true), linhaC('Gastos', a.g, b.g, false), linhaC('Lucro', a.l, b.l, true));
}
function cardBusca(todos) {
  const [lb, busca] = campoTxt('Buscar comprador pelo nome', { id: 'bg', type: 'search', value: buscaG, autocomplete: 'off' }), area = h('div', { className: 'col' }), todosC = compradores(todos);
  const pintar = () => {
    const q = semAcento(buscaG);
    if (q.length < 2) return area.replaceChildren(h('div', { className: 'mut', textContent: 'Digite o nome para ver tudo que a pessoa comprou.' }));
    const L = todosC.filter(c => semAcento(c.nome).includes(q)).sort((a, b) => b.valor - a.valor).slice(0, 5);
    area.replaceChildren(...(L.length ? L.map(c => h('div', { className: 'col' }, linha(c.nome, c.n + ' compras · ' + kgTxt(c.kg) + ' · pago ' + R(cent(c.valor - c.devendo)), h('b', { textContent: R(c.valor) })), c.devendo > 0 ? h('div', { className: 'out', textContent: 'Deve ' + R(c.devendo) }) : null, h('div', { className: 'mut', textContent: 'Últimas compras' }), c.compras.sort((a, b) => b.data.localeCompare(a.data)).slice(0, 5).map(x => itemLanc(x, false)))) : [h('div', { className: 'mut', textContent: 'Ninguém com esse nome.' })]));
  };
  busca.oninput = () => { buscaG = busca.value; pintar(); };
  pintar();
  return card(h('h2', { textContent: 'Buscar comprador' }), lb, area);
}
const ultimoBackup = () => { try { return localStorage.getItem('sitio-backup') || ''; } catch { return ''; } };
function exportarBackup() {
  const blob = new Blob([JSON.stringify({ versao: VERSAO, ...D }, null, 1)], { type: 'application/json' }), a = h('a', { href: URL.createObjectURL(blob), download: 'sitio-backup-' + hoje() + '.json' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  try { localStorage.setItem('sitio-backup', hoje()); } catch {}
  desenhar(true);
}
function telaPainel() {
  const todos = itens(), m = rateio(todos).filter(x => x.data.startsWith(hoje().slice(0, 7))), e = soma(m.filter(venda)), s = soma(m.filter(x => !venda(x)));
  const fiado = devedores(todos), semana = entre(todos, ini, mais(ini, 6)).sort((a, b) => b.data.localeCompare(a.data));
  const reab = D.dias.filter(d => d.reaberto && d.id >= ini && d.id <= mais(ini, 6));
  const lembrete = dt(hoje()).getUTCDay() === 0 && ultimoBackup() !== hoje() ? card(h('div', { textContent: 'Domingo: guarde o backup da semana.' }), botao('Exportar backup agora', exportarBackup, { className: 'p' })) : null;
  if (lembrete) lembrete.classList.add('aviso');
  return [lembrete, semanaNav(), cardAcerto(), cardComparar(todos), cardHistorico(),
    card(h('h2', { textContent: 'Este mês' }), linha('Vendas (com fiado)', null, R(e)), linha('Gastos (com pendentes)', null, R(s)), linha('Lucro', null, h('b', { className: e < s ? 'out' : 'in', textContent: R(e - s) }))),
    fiado.length ? card(h('h2', { textContent: 'Fiado a receber' }), fiado.map(p => linha(p.nome, null, h('b', { textContent: R(p.total) })))) : null,
    cardBusca(todos),
    card(h('h2', { textContent: 'Dias fechados da semana' }), reab.length ? h('div', { className: 'mut', textContent: 'Reabertos e corrigidos: ' + reab.map(d => curto(d.id) + (d.emCorrecao ? ' (em correção)' : '')).join(', ') }) : null,
      semana.length ? semana.map(x => itemLanc(x, false)) : h('div', { className: 'mut', textContent: 'Nada enviado nesta semana.' }))];
}
function faixa() {
  const y = +ref.slice(0, 4), m = +ref.slice(5, 7);
  if (periodo === 'semana') { const i = segunda(ref); return { i, f: mais(i, 6), t: curto(i) + ' a ' + curto(mais(i, 6)), passo: n => mais(ref, 7 * n), baldes: DS.map((d, k) => [d, mais(i, k), mais(i, k)]) }; }
  const [m0, qtd] = periodo === 'mes' ? [m, 1] : periodo === 'semestre' ? [m <= 6 ? 1 : 7, 6] : [1, 12];
  const i = y + '-' + String(m0).padStart(2, '0') + '-01', f = mais(maisMeses(i, qtd), -1);
  const baldes = [];
  if (qtd === 1) for (let d = i, n = 1; d <= f; n++) { let ate = mais(segunda(d), 6); if (ate > f) ate = f; baldes.push([curto(d) + ' a ' + curto(ate), d, ate]); d = mais(ate, 1); }
  else for (let k = 0; k < qtd; k++) { const d = maisMeses(i, k); baldes.push([MES[+d.slice(5, 7) - 1], d, mais(maisMeses(d, 1), -1)]); }
  const t = periodo === 'mes' ? MES[m - 1] + ' ' + y : periodo === 'semestre' ? (m0 === 1 ? '1º' : '2º') + ' semestre ' + y : String(y);
  return { i, f, t, passo: n => maisMeses(i, qtd * n), baldes };
}
function graficos(F, v, g) {
  const rot = F.baldes.map(b => b[0]), e = F.baldes.map(([, i, f]) => soma(entre(v, i, f))), s = F.baldes.map(([, i, f]) => soma(entre(g, i, f))), l = e.map((x, k) => cent(x - s[k]));
  const legenda = (...p) => h('div', { className: 'legenda' }, p.map(([t, cor]) => { const i = h('i'); i.style.background = cor; return h('span', {}, i, t); }));
  return [card(h('h2', { textContent: 'Receita e despesa' }), legenda(['Receita', 'var(--in)'], ['Despesa', 'var(--out)']), grafico(rot, [{ n: 'Receita', v: e, cor: 'var(--in)' }, { n: 'Despesa', v: s, cor: 'var(--out)' }])),
    card(h('h2', { textContent: 'Lucro' }), legenda(['Lucro', 'var(--in)'], ['Prejuízo', 'var(--out)']), grafico(rot, [{ n: 'Lucro', v: l, cor: 'var(--acc)', corPonto: x => x < 0 ? 'var(--out)' : 'var(--in)' }]))];
}
function telaRelatorios() {
  const F = faixa(), a = entre(rateio(itens()), F.i, F.f), v = a.filter(venda), g = a.filter(x => !venda(x)), lucro = cent(soma(v) - soma(g));
  const por = (arr, chave) => Object.entries(arr.reduce((o, x) => ((o[chave(x)] ||= []).push(x), o), {}));
  return [h('div', { className: 'row' }, [['semana', 'Semanal'], ['mes', 'Mensal'], ['semestre', 'Semestral'], ['ano', 'Anual']].map(([k, t]) => botao(t, () => { periodo = k; ref = hoje(); desenhar(); }, { ariaPressed: String(periodo === k) }))),
    h('div', { className: 'nav' }, botao('‹', () => { ref = F.passo(-1); desenhar(); }, { ariaLabel: 'Anterior' }), h('strong', { textContent: F.t }), botao('›', () => { ref = F.passo(1); desenhar(); }, { ariaLabel: 'Próximo' })),
    card(h('div', { className: 'mut', textContent: 'Lucro do período' }), h('div', { className: 'big ' + (lucro < 0 ? 'out' : 'in'), textContent: R(lucro) }), linha('Vendas', null, R(soma(v))), linha('Gastos', null, R(soma(g))), linha('Quilos vendidos', null, soma(v, 'kg').toLocaleString('pt-BR') + ' kg'), linha('Sortidos', null, R(soma(v.filter(x => x.peixe === 'Sortidos')))), linha('Fiado ainda não recebido', null, R(cent(v.reduce((s, x) => s + falta(x), 0))))),
    ...graficos(F, v, g),
    card(h('h2', { textContent: 'Evolução' }), tabela(['Período', 'Vendas', 'Gastos', 'Lucro'], F.baldes.map(([n, i, f]) => { const e = soma(entre(v, i, f)), s = soma(entre(g, i, f)); return [n, R(e), R(s), R(e - s)]; }))),
    card(h('h2', { textContent: 'Por produto' }), v.length ? tabela(['Produto', 'Kg', 'Vendas', 'Kg em promo'], por(v, x => x.peixe).map(([n, l]) => [n, soma(l, 'kg').toLocaleString('pt-BR'), R(soma(l)), soma(l.filter(x => x.promo), 'kg').toLocaleString('pt-BR')])) : h('div', { className: 'mut', textContent: 'Sem vendas no período.' })),
    card(h('h2', { textContent: 'Por tipo de gasto' }), g.length ? por(g, x => TIPO[x.tipo]).map(([n, l]) => linha(n, null, R(soma(l)))) : h('div', { className: 'mut', textContent: 'Sem gastos no período.' }))];
}

/* ---------- estatísticas (só Gestão) ---------- */
let anoEst = +hoje().slice(0, 4), escProd = 'total'; const abertosEst = new Set(['compradores']);
const nomeMes = m => MES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4);
const bloco = (id, titulo, resumo, ...conteudo) => {
  const d = h('details', { className: 'card bloco', open: abertosEst.has(id) }, h('summary', {}, h('span', { textContent: titulo }), h('small', { textContent: resumo })), ...conteudo);
  d.addEventListener('toggle', () => d.open ? abertosEst.add(id) : abertosEst.delete(id));
  return d;
};
function telaEstatisticas() {
  const vs = itens().filter(venda), ano = String(anoEst);
  const navAno = h('div', { className: 'nav' }, botao('‹', () => { anoEst--; desenhar(true); }, { ariaLabel: 'Ano anterior' }), h('strong', { textContent: String(anoEst) }), botao('›', () => { if (anoEst < +hoje().slice(0, 4)) { anoEst++; desenhar(true); } }, { ariaLabel: 'Próximo ano', disabled: anoEst >= +hoje().slice(0, 4) }));
  if (!vs.length) return [navAno, card(h('div', { className: 'mut', textContent: 'Ainda não há vendas fechadas para mostrar.' }))];
  const top5 = l => compradores(l).sort((a, b) => b.valor - a.valor).slice(0, 5);
  const listaTop = l => l.length ? l.map((c, i) => linha((i + 1) + '. ' + c.nome, c.n + ' compras · ' + kgTxt(c.kg), h('b', { textContent: R(c.valor) }))) : [h('div', { className: 'mut', textContent: 'Sem compradores com nome.' })];
  const doAno = top5(vs.filter(x => x.data.startsWith(ano))), total = top5(vs);
  // meses e semanas
  const porMes = new Map(), nMes = new Map(), porSem = new Map();
  for (const x of vs) { const m = x.data.slice(0, 7), s = segunda(x.data); porMes.set(m, cent((porMes.get(m) || 0) + x.valor)); nMes.set(m, (nMes.get(m) || 0) + 1); porSem.set(s, cent((porSem.get(s) || 0) + x.valor)); }
  const meses = [...porMes.entries()].sort(), melhorMes = meses.reduce((a, b) => b[1] > a[1] ? b : a), semanas = [...porSem.entries()].sort((a, b) => b[1] - a[1]), melhorSem = semanas[0];
  // produtos
  const base = escProd === 'ano' ? vs.filter(x => x.data.startsWith(ano)) : vs, prod = new Map();
  for (const x of base) { const k = x.peixe || 'Venda', g = prod.get(k) || { v: 0, kg: 0 }; g.v = cent(g.v + x.valor); g.kg += x.kg || 0; prod.set(k, g); }
  const prods = [...prod.entries()].sort((a, b) => b[1].v - a[1].v);
  // dia da semana
  const dias = new Map(); for (const x of vs) { const d = dias.get(x.data) || { v: 0, kg: 0 }; d.v += x.valor; d.kg += x.kg || 0; dias.set(x.data, d); }
  const sem = DS.map(() => ({ v: 0, kg: 0, n: 0 })); for (const [d, g] of dias) { const k = (dt(d).getUTCDay() + 6) % 7; sem[k].v += g.v; sem[k].kg += g.kg; sem[k].n++; }
  const mediaV = sem.map(s => s.n ? s.v / s.n : 0), mediaK = sem.map(s => s.n ? s.kg / s.n : 0), topV = mediaV.indexOf(Math.max(...mediaV)), topK = mediaK.indexOf(Math.max(...mediaK));
  // devedores
  const comp = new Map(compradores(vs).map(c => [semAcento(c.nome), c])), dev = devedores(itens());
  const tiposTxt = p => { const c = comp.get(semAcento(p.nome)); return c ? [...c.tipos.entries()].filter(([, k]) => k > 0).map(([n, k]) => n + ' ' + kgTxt(k)).join(' · ') || 'sem peso lançado' : ''; };
  // valor médio por venda, por mês
  const ult = meses.slice(-12), medio = ult.map(([m, v]) => cent(v / nMes.get(m)));
  return [navAno,
    bloco('compradores', 'Maiores compradores', 'Top 5 do ano e do total', h('h2', { textContent: 'Em ' + ano }), ...listaTop(doAno), h('h2', { textContent: 'No total' }), ...listaTop(total)),
    bloco('melhor', 'Melhor mês e melhor semana', 'Mês: ' + nomeMes(melhorMes[0]) + ' · ' + R0(melhorMes[1]) + '  ·  Semana: ' + curto(melhorSem[0]) + ' · ' + R0(melhorSem[1]),
      h('h2', { textContent: 'Meses' }), barras(meses.slice(-24).map(([m, v]) => ({ r: nomeMes(m), v, t: R0(v), top: m === melhorMes[0] }))),
      h('h2', { textContent: 'Melhores semanas' }), barras(semanas.slice(0, 8).map(([s, v]) => ({ r: br(s).slice(0, 6) + s.slice(2, 4), v, t: R0(v), top: s === melhorSem[0] })))),
    bloco('produto', 'Produto que mais vende', prods.length ? prods[0][0] + ' · ' + R0(prods[0][1].v) : 'Sem vendas', h('div', { className: 'row' }, botao('Total', () => { escProd = 'total'; desenhar(true); }, { ariaPressed: String(escProd === 'total') }), botao('Em ' + ano, () => { escProd = 'ano'; desenhar(true); }, { ariaPressed: String(escProd === 'ano') })),
      prods.length ? [barras(prods.map(([n, g], i) => ({ r: n, v: g.v, t: R0(g.v), top: i === 0 }))), h('div', { className: 'mut', textContent: prods.map(([n, g]) => n + ' ' + kgTxt(g.kg)).join(' · ') })] : h('div', { className: 'mut', textContent: 'Sem vendas neste ano.' })),
    bloco('dia', 'Dia da semana', 'Mais vende: ' + DS[topV] + ' (' + R0(mediaV[topV]) + ')', h('div', { className: 'mut', textContent: 'Média dos dias em que houve venda.' }), h('h2', { textContent: 'Valor médio' }), barras(DS.map((n, k) => ({ r: n, v: mediaV[k], t: R0(mediaV[k]), top: k === topV }))), h('h2', { textContent: 'Quilos médios' }), barras(DS.map((n, k) => ({ r: n, v: mediaK[k], t: kgTxt(mediaK[k]), top: k === topK })))),
    bloco('devedores', 'Devedores', dev.length ? dev.length + (dev.length === 1 ? ' pessoa · ' : ' pessoas · ') + R(cent(dev.reduce((s, p) => s + p.total, 0))) : 'Ninguém devendo', ...(dev.length ? dev.map(p => linha(p.nome, tiposTxt(p), h('b', { className: 'out', textContent: R(p.total) }))) : [h('div', { className: 'mut', textContent: 'Ninguém está devendo.' })])),
    bloco('medio', 'Valor médio de uma venda', 'Último mês: ' + R(medio.at(-1)), h('div', { className: 'mut', textContent: 'Um ponto por mês, últimos 12 meses.' }), ...grafico(ult.map(([m]) => nomeMes(m)), [{ n: 'Valor médio', v: medio, cor: 'var(--acc)', extra: i => nMes.get(ult[i][0]) + ' vendas' }]))];
}

/* ---------- telas comuns ---------- */
let mesCal = hoje().slice(0, 7), diaCal = null, editando = null, rasc = { titulo: '', data: '', ate: '', cor: 0, manual: false };
const DSD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const CORES = [['Verde', '#2c7a3f'], ['Azul', '#2f6fb0'], ['Laranja', '#c4661a'], ['Vermelho', '#b3362a'], ['Roxo', '#7b4ea3'], ['Rosa', '#c2457f'], ['Turquesa', '#1f8a8a'], ['Dourado', '#8f6f12']];
const corEv = e => Number.isInteger(e.cor) && CORES[e.cor] ? e.cor : ({ promocao: 2, alevinos: 1, pronto: 0 }[e.tipo] ?? 7);
const fimEv = e => e.ate && e.ate > e.data ? e.ate : e.data;
const evNoDia = d => D.eventos.filter(e => e.data <= d && fimEv(e) >= d).sort((a, b) => a.data.localeCompare(b.data) || a.titulo.localeCompare(b.titulo));
const proximos = () => { const a = hoje(), b = mais(a, 6); return D.eventos.filter(e => e.data <= b && fimEv(e) >= a).sort((x, y) => x.data.localeCompare(y.data)); };
const cor = (el, e) => { el.style.setProperty('--c', CORES[corEv(e)][1]); return el; };
const quando = e => { const fim = fimEv(e); return fim > e.data ? curto(e.data) + ' até ' + curto(fim) : curto(e.data); };
const rotuloDia = d => d === hoje() ? 'Hoje' : d === mais(hoje(), 1) ? 'Amanhã' : DSD[dt(d).getUTCDay()] + ' ' + curto(d);
const cardProximos = () => { const l = proximos(); return h('section', { className: 'card agenda-prox' }, h('h2', { textContent: 'Próximos 7 dias' }),
  l.length ? l.map(e => h('div', { className: 'item' }, h('div', {}, h('span', { className: 'pt' }, ...[]), e.titulo), h('div', { className: 'mut', textContent: e.data <= hoje() ? (fimEv(e) > e.data ? 'até ' + curto(fimEv(e)) : 'Hoje') : rotuloDia(e.data) + (fimEv(e) > e.data ? ' – ' + curto(fimEv(e)) : '') }))).map((it, k) => { cor(it.firstChild.firstChild, l[k]); return it; }) : h('div', { className: 'mut', textContent: 'Nada marcado nos próximos 7 dias.' })); };
function telaCalendario() {
  const i = mesCal + '-01', vazios = dt(i).getUTCDay(), dias = +mais(maisMeses(i, 1), -1).slice(8);
  const nomes = [...new Set(D.eventos.map(e => e.titulo))].sort((a, b) => a.localeCompare(b));
  const grade = h('div', { className: 'dias' }, DSD.map(d => h('div', { className: 'mut', textContent: d })), Array.from({ length: vazios }, () => h('div')),
    Array.from({ length: dias }, (_, k) => {
      const d = mais(i, k), ev = evNoDia(d);
      const chips = h('span', { className: 'chips' }, ev.slice(0, 3).map(e => { const c = h('i', { textContent: e.titulo }); return cor(c, e); }), ev.length > 3 ? h('small', { textContent: '+' + (ev.length - 3) }) : null);
      return h('button', { type: 'button', className: 'dia' + (d === hoje() ? ' hoje' : ''), ariaPressed: String(diaCal === d), ariaLabel: (k + 1) + (ev.length ? ', ' + ev.map(e => e.titulo).join(', ') : ''), onclick: () => { diaCal = diaCal === d ? null : d; if (!editando && diaCal) { rasc.data = diaCal; if (rasc.ate && rasc.ate < rasc.data) rasc.ate = ''; } desenhar(); } }, h('b', { textContent: k + 1 }), chips);
    }));
  const usadas = [...new Set(D.eventos.filter(e => e.data.startsWith(mesCal) || fimEv(e).startsWith(mesCal)).map(corEv))];
  const legenda = h('div', { className: 'leg' }, usadas.map(c => { const n = [...new Set(D.eventos.filter(e => corEv(e) === c).map(e => e.titulo))]; const s = h('span', {}, h('i'), n.slice(0, 2).join(', ') + (n.length > 2 ? '…' : '')); s.firstChild.style.setProperty('--c', CORES[c][1]); return s; }));
  const lista = diaCal ? evNoDia(diaCal) : D.eventos.filter(e => e.data.startsWith(mesCal) || fimEv(e).startsWith(mesCal)).sort((a, b) => a.data.localeCompare(b.data));
  if (!rasc.data) rasc.data = diaCal || hoje();
  const [ld, data] = campoTxt('Dia', { id: 'ed', type: 'date', value: rasc.data, required: true });
  const [la, ate] = campoTxt('Até o dia (se durar mais de um dia)', { id: 'ea', type: 'date', value: rasc.ate });
  const [ln, titulo] = campoTxt('Nome do evento', { id: 'et', maxLength: 60, value: rasc.titulo, autocomplete: 'off' });
  titulo.setAttribute('list', 'nomes-ev');
  const cores = h('div', { className: 'cores', role: 'group', ariaLabel: 'Cor' }), pintar = () => [...cores.children].forEach((b, k) => b.setAttribute('aria-pressed', String(rasc.cor === k)));
  CORES.forEach(([n, c], k) => { const b = botao('', () => { rasc.cor = k; rasc.manual = true; pintar(); }, { ariaLabel: n, title: n }); b.style.setProperty('--c', c); cores.append(b); }); pintar();
  data.oninput = () => { rasc.data = data.value; }; ate.oninput = () => { rasc.ate = ate.value; };
  titulo.oninput = () => { rasc.titulo = titulo.value; if (!rasc.manual) { const k = D.eventos.find(e => quaseIgual(e.titulo, titulo.value)); if (k) { rasc.cor = corEv(k); pintar(); } } };
  const sair = () => { editando = null; rasc = { titulo: '', data: diaCal || '', ate: '', cor: 0, manual: false }; desenhar(); };
  const f = h('form', { id: 'fev', className: 'agenda-form' }, h('h2', { textContent: editando ? 'Corrigir evento' : 'Adicionar' }), ln, h('datalist', { id: 'nomes-ev' }, nomes.map(n => h('option', { value: n }))), ld, la, h('div', {}, h('div', { className: 'mut', textContent: 'Cor' }), cores), h('button', { className: 'p', textContent: editando ? 'Salvar a correção' : 'Salvar no calendário' }), editando ? botao('Cancelar', sair) : null);
  f.onsubmit = e => {
    e.preventDefault();
    if (!titulo.value.trim()) return alerta('Escreva o nome do evento.');
    if (!data.value) return alerta('Escolha o dia.');
    if (ate.value && ate.value < data.value) return alerta('O "até o dia" não pode ser antes do dia.');
    const ev = { data: data.value, ate: ate.value && ate.value > data.value ? ate.value : data.value, titulo: titulo.value.trim(), cor: rasc.cor, autor: editando ? (editando.autor || eu.id) : eu.id };
    const id = editando ? editando.id : null;
    tentar(async () => { await store.gravar('eventos', id, ev); editando = null; rasc = { titulo: '', data: diaCal || '', ate: '', cor: 0, manual: false }; }, 'Salvo.');
  };
  const item = ev => { let ok = false; return h('div', { className: 'item' }, h('div', {}, h('div', {}, cor(h('span', { className: 'pt' }), ev), ev.titulo), h('div', { className: 'mut', textContent: quando(ev) })),
    h('div', {}, botao('Corrigir', () => { editando = ev; rasc = { titulo: ev.titulo, data: ev.data, ate: ev.ate && ev.ate > ev.data ? ev.ate : '', cor: corEv(ev), manual: true }; desenhar(); scrollTo(0, document.body.scrollHeight); }), botao('Excluir', e => { if (!ok) { ok = true; e.target.textContent = 'Confirmar'; } else tentar(() => store.apagar('eventos', ev.id)); }))); };
  return [h('div', { className: 'agenda' }, cardProximos(),
    h('div', { className: 'agenda-esq' }, h('div', { className: 'nav' }, botao('‹', () => { mesCal = maisMeses(i, -1).slice(0, 7); diaCal = null; desenhar(); }, { ariaLabel: 'Mês anterior' }), h('strong', { textContent: MES[+mesCal.slice(5) - 1] + ' ' + mesCal.slice(0, 4) }), botao('›', () => { mesCal = maisMeses(i, 1).slice(0, 7); diaCal = null; desenhar(); }, { ariaLabel: 'Próximo mês' })), card(grade, legenda)),
    h('section', { className: 'card agenda-lista' }, h('h2', { textContent: diaCal ? br(diaCal) : 'Neste mês' }), ...(lista.length ? lista.map(item) : [h('div', { className: 'mut', textContent: 'Nada marcado.' })])),
    f)];
}
/* ---------- tela inicial, números e cavalos (1.6) ---------- */
function telaInicio() {
  const itens = campo() ? [['dia', 'Hoje', '☀️'], ['fiado', 'Fiado', '📒'], ['acerto', 'Acerto', '🤝'], ['cal', 'Agenda', '📅'], ['cav', 'Cavalos', '🐴'], ['aj', 'Ajustes', '⚙️']]
    : [['painel', 'Painel', '📊'], ['num', 'Números', '📈'], ['cal', 'Agenda', '📅'], ['cav', 'Cavalos', '🐴'], ['aj', 'Ajustes', '⚙️']];
  return [h('div', { className: 'inicio' }, itens.map(([k, t, ic]) => h('button', { type: 'button', onclick: () => { aba = k; desenhar(true); scrollTo(0, 0); } }, h('span', { className: 'ic', textContent: ic }), t)))];
}
let numAba = 'rel';
function telaNumeros() {
  return [h('div', { className: 'row' }, botao('Relatórios', () => { numAba = 'rel'; desenhar(true); }, { ariaPressed: String(numAba === 'rel') }), botao('Estatísticas', () => { numAba = 'est'; desenhar(true); }, { ariaPressed: String(numAba === 'est') })),
    ...(numAba === 'rel' ? telaRelatorios() : telaEstatisticas())];
}
let cavSel = null;
const PELAGENS = ['Alazão', 'Baio', 'Castanho', 'Tordilho', 'Preto', 'Pampa', 'Rosilho', 'Lobuno', 'Palomino'];
function idadeTxt(n) {
  if (!n) return '';
  const a = dt(n), b = dt(hoje()); let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth(); if (b.getUTCDate() < a.getUTCDate()) m--;
  if (b < a) return '';
  if (m < 1) { const d = Math.round((b - a) / 864e5); return d === 0 ? 'nasceu hoje' : d + (d === 1 ? ' dia' : ' dias'); }
  const an = Math.floor(m / 12), me = m % 12;
  return [an && an + (an === 1 ? ' ano' : ' anos'), me && me + (me === 1 ? ' mês' : ' meses')].filter(Boolean).join(' e ');
}
function arvore(c) {
  const no = (cl, rot, t) => h('div', { className: 'no ' + cl }, h('small', { textContent: rot }), h('b', { textContent: t || '—' }));
  return h('div', { className: 'arv' }, no('a0', 'Cavalo', c.nome), no('a1', 'Pai', c.pai), no('a2', 'Mãe', c.mae), no('a3', 'Avô paterno', c.avoPai), no('a4', 'Avó paterna', c.avaPai), no('a5', 'Avô materno', c.avoMae), no('a6', 'Avó materna', c.avaMae));
}
async function reduzirFoto(file, max = 900) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  let w, h, src;
  if (bmp) { w = bmp.width; h = bmp.height; src = bmp; }
  else { src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); w = src.naturalWidth; h = src.naturalHeight; }
  const k = Math.min(1, max / Math.max(w, h)), cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
  let q = .75, out = cv.toDataURL('image/jpeg', q);
  while (out.length > 300000 && q > .4) { q -= .1; out = cv.toDataURL('image/jpeg', q); }
  return out;
}
const fotoOk = f => typeof f === 'string' && f.startsWith('data:image/');
const linkOk = l => typeof l === 'string' && /^https:\/\/\S+$/i.test(l.trim());
function avatar(c, grande) {
  const el = h('div', { className: 'av' + (grande ? ' g' : '') });
  if (fotoOk(c.foto)) { const i = document.createElement('img'); i.src = c.foto; i.alt = c.nome || ''; el.append(i); } else el.textContent = (c.nome || '?').trim().charAt(0).toUpperCase();
  return el;
}
function ampliar(src) {
  const z = h('div', { className: 'zoom', onclick: () => z.remove() }); const i = document.createElement('img'); i.src = src; z.append(i); document.body.append(z);
}
function telaCavalos() {
  const lista = [...D.cavalos].sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
  const c = cavSel === 'novo' ? {} : lista.find(x => x.id === cavSel);
  if (cavSel && !c) cavSel = null;
  if (!cavSel) return [h('section', { className: 'card' }, h('h2', { textContent: 'Cavalos' }), botao('Novo cavalo', () => { cavSel = 'novo'; desenhar(true); scrollTo(0, 0); }, { className: 'p' }),
    ...(lista.length ? lista.map(x => h('div', { className: 'item' }, h('div', { className: 'cv' }, avatar(x), h('div', {}, h('div', { textContent: x.nome }), h('div', { className: 'mut', textContent: [x.sexo, x.pelagem, idadeTxt(x.nasc)].filter(Boolean).join(' · ') }))), h('div', {}, botao('Abrir', () => { cavSel = x.id; desenhar(true); scrollTo(0, 0); })))) : [h('div', { className: 'mut', textContent: 'Nenhum cavalo cadastrado ainda.' })]))];
  const nomes = [...new Set(lista.flatMap(x => [x.nome, x.pai, x.mae, x.avoPai, x.avaPai, x.avoMae, x.avaMae]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const sug = (rot, v) => { const [l, i] = campoTxt(rot, { maxLength: 60, value: v || '', autocomplete: 'off' }); i.setAttribute('list', 'nomes-cav'); return [l, i]; };
  const [ln, nome] = campoTxt('Nome', { maxLength: 60, value: c.nome || '', autocomplete: 'off' });
  const [ls, sexo] = escolha('Sexo', [['', 'Escolha'], ['Macho', 'Macho'], ['Fêmea', 'Fêmea']], c.sexo || '');
  const outra = c.pelagem && !PELAGENS.includes(c.pelagem);
  const [lp, pel] = escolha('Pelagem', [['', 'Escolha'], ...PELAGENS.map(p => [p, p]), ['__outra', 'Outra']], outra ? '__outra' : (c.pelagem || ''));
  const [lo, pelOutra] = campoTxt('Qual pelagem?', { maxLength: 30, value: outra ? c.pelagem : '' }); lo.hidden = !outra;
  pel.onchange = () => { lo.hidden = pel.value !== '__outra'; };
  const [ld, nasc] = campoTxt('Data de nascimento', { type: 'date', value: c.nasc || '' });
  const [lpa, pai] = sug('Pai', c.pai), [lma, mae] = sug('Mãe', c.mae), [l1, avoPai] = sug('Avô (pai do pai)', c.avoPai), [l2, avaPai] = sug('Avó (mãe do pai)', c.avaPai), [l3, avoMae] = sug('Avô (pai da mãe)', c.avoMae), [l4, avaMae] = sug('Avó (mãe da mãe)', c.avaMae);
  const obs = h('textarea', { rows: 4, maxLength: 600, value: c.obs || '' });
  let fotoNova;
  const prev = avatar(c, true), arq = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const tira = botao('Remover foto', () => { fotoNova = ''; prevNovo({ nome: nome.value }); tira.hidden = true; }); tira.hidden = !fotoOk(c.foto);
  let prevAtual = prev; const prevNovo = x => { const n = avatar(x, true); prevAtual.replaceWith(n); prevAtual = n; return n; };
  arq.onchange = async () => { const fl = arq.files[0]; if (!fl) return; try { fotoNova = await reduzirFoto(fl); prevNovo({ nome: nome.value, foto: fotoNova }); tira.hidden = false; } catch { alerta('Não consegui usar essa foto. Tente outra.'); } arq.value = ''; };
  const [ll, linkF] = campoTxt('Link das fotos (Google Drive ou Fotos)', { type: 'url', maxLength: 300, value: c.link || '', placeholder: 'https://...' });
  const fotoBox = h('div', { className: 'foto' }, prev, h('div', {}, botao('Tirar ou escolher foto', () => arq.click()), tira), arq);
  const f = h('form', { id: 'fcav' }, h('h2', { textContent: c.id ? 'Ficha do cavalo' : 'Novo cavalo' }), fotoBox, ln, h('div', { className: 'row' }, ls, lp), lo, ld, c.id && c.nasc ? h('div', { className: 'mut', textContent: 'Idade: ' + idadeTxt(c.nasc) }) : null,
    h('datalist', { id: 'nomes-cav' }, nomes.map(n => h('option', { value: n }))), h('h2', { textContent: 'Família' }), lpa, lma, l1, l2, l3, l4, ll, h('label', {}, 'Observações', obs),
    h('button', { className: 'p', textContent: 'Salvar' }), botao('Voltar', () => { cavSel = null; desenhar(true); scrollTo(0, 0); }));
  let ok = false;
  if (c.id) f.append(botao('Excluir cavalo', e => { if (!ok) { ok = true; e.target.textContent = 'Toque de novo para confirmar'; } else tentar(async () => { await store.apagar('cavalos', c.id); cavSel = null; }).then(ok => { if (ok) { desenhar(true); scrollTo(0, 0); } }); }));
  f.onsubmit = e => {
    e.preventDefault();
    if (!nome.value.trim()) return alerta('Escreva o nome do cavalo.');
    if (linkF.value.trim() && !linkOk(linkF.value)) return alerta('O link precisa começar com https://');
    const t = i => i.value.trim();
    const obj = { nome: t(nome), sexo: sexo.value, pelagem: pel.value === '__outra' ? t(pelOutra) : pel.value, nasc: nasc.value, pai: t(pai), mae: t(mae), avoPai: t(avoPai), avaPai: t(avaPai), avoMae: t(avoMae), avaMae: t(avaMae), obs: obs.value.trim(), foto: fotoNova === undefined ? (fotoOk(c.foto) ? c.foto : '') : fotoNova, link: t(linkF), autor: c.autor || eu.id };
    tentar(async () => { await store.gravar('cavalos', c.id || null, obj); cavSel = null; }, 'Salvo.').then(ok => { if (ok) { desenhar(true); scrollTo(0, 0); } });
  };
  return [...(c.id ? [card(h('h2', { textContent: c.nome + (c.nasc ? ' · ' + idadeTxt(c.nasc) : '') }), (() => { const g = h('div', { className: 'foto-g' }, avatar(c, true)); if (fotoOk(c.foto)) { g.onclick = () => ampliar(c.foto); g.style.cursor = 'zoom-in'; } return g; })(), arvore(c), linkOk(c.link) ? h('a', { className: 'btn-link', href: c.link.trim(), target: '_blank', rel: 'noopener noreferrer', textContent: 'Ver mais fotos' }) : null)] : []), f];
}

function telaAjustes() {
  const opc = (titulo, chave, lista) => h('div', {}, h('div', { className: 'mut', textContent: titulo }), h('div', { className: 'row' }, lista.map(([v, t]) => botao(t, () => { pref[chave] = v; aplicarPref(); desenhar(); }, { ariaPressed: String(pref[chave] === v) }))));
  const out = [card(h('h2', { textContent: 'Aparência' }), opc('Tema', 'tema', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]), opc('Tamanho do texto', 'texto', [['100', 'Normal'], ['115', 'Grande'], ['132', 'Muito grande']]), opc('Manter a tela ligada', 'tela', [[false, 'Não'], [true, 'Sim']]))];
  out.push(card(h('h2', { textContent: eu.nome }), h('div', { className: 'mut', textContent: 'Usuário ' + eu.usuario + ' · ' + (campo() ? 'Campo' : 'Gestão') }), botao('Sair da conta', () => store.sair())));
  { const [l1, s0] = campoTxt('Senha atual', { id: 'sp0', type: 'password', autocomplete: 'current-password' }), [l2, s1] = campoTxt('Senha nova (6 ou mais)', { id: 'sp1', type: 'password', autocomplete: 'new-password' }), [l3, s2] = campoTxt('Repita a senha nova', { id: 'sp2', type: 'password', autocomplete: 'new-password' });
    const fs = h('form', { id: 'fsenha' }, h('h2', { textContent: 'Trocar minha senha' }), l1, l2, l3, h('button', { className: 'p', textContent: 'Trocar senha' }));
    fs.onsubmit = async e => { e.preventDefault(); if (s1.value.length < 6) return alerta('A senha nova precisa de 6 caracteres ou mais.'); if (s1.value !== s2.value) return alerta('As senhas novas não são iguais.');
      try { await store.trocarSenha(s0.value, s1.value); fs.reset(); alerta('Senha trocada ✅'); } catch { alerta('Senha atual incorreta, ou sem internet.'); } };
    out.push(fs); }
  out.push(card(h('h2', { textContent: 'Dados' }), ultimoBackup() ? h('div', { className: 'mut', textContent: 'Último backup: ' + br(ultimoBackup()) }) : null, botao('Exportar backup', exportarBackup)));
  if (D.usuarios) out.push(cardUsuarios(), cardApagaDia());
  out.push(card(h('h2', { textContent: 'Versão ' + VERSAO }), botao('Procurar atualização', async () => { const r = await navigator.serviceWorker?.getRegistration(); await r?.update().catch(() => {}); if (!r?.waiting && !r?.installing) alerta('Você já está na versão mais recente.'); })));
  return out;
}
let apagando = null;
async function apagarDados(id, antigos) {
  const sai = x => x.autor === id || (antigos && !x.autor);
  const lanc = await store.listar('lancamentos'), datas = new Set();
  for (const x of lanc) if (sai(x)) { datas.add(x.data); await store.apagar('lancamentos', x.id); }
  for (const d of await store.listar('dias')) {
    const fica = (d.itens || []).filter(x => !sai(x));
    if (fica.length === (d.itens || []).length) continue;
    datas.delete(d.id);
    if (fica.length) { const { id: k, ...r } = d; await store.gravar('dias', k, { ...r, itens: fica }); }
    else { await store.apagar('dias', d.id); if (!lanc.some(x => x.data === d.id && !sai(x))) await store.apagar('estados', d.id); }
  }
  for (const d of datas) if (!lanc.some(x => x.data === d && !sai(x))) await store.apagar('estados', d);
  for (const e of await store.listar('eventos')) if (sai(e)) await store.apagar('eventos', e.id);
}
function cardApagar(u) {
  const chave = (id, texto) => { const i = h('input', { type: 'checkbox', id }); return [h('label', { className: 'chave' }, i, h('span', { textContent: texto })), i]; };
  const [l1, tudo] = chave('ad', 'Apagar também o que essa pessoa lançou'), [l2, antigos] = chave('aa', 'Apagar também os lançamentos antigos, sem autor (testes anteriores a esta versão)');
  const [ls, senha] = campoTxt('Sua senha, para confirmar', { id: 'as', type: 'password' }), extra = h('div', { hidden: true, className: 'extra' }, l2, h('div', { className: 'out', textContent: 'Não tem como desfazer. Vendas, gastos, fiado e eventos apagados não voltam.' }), ls);
  tudo.onchange = () => extra.hidden = !tudo.checked;
  const f = h('form', { id: 'fapagar', className: 'aviso' }, h('h2', { textContent: 'Apagar ' + u.nome }), l1, extra, h('button', { className: 'p', textContent: 'Apagar conta' }), botao('Cancelar', () => { apagando = null; desenhar(true); }));
  f.onsubmit = async e => {
    e.preventDefault();
    if (tudo.checked) { try { await store.conferirSenha(senha.value); } catch { return alerta('Senha incorreta ou sem internet.'); } }
    f.querySelector('button').disabled = true;
    const ok = await tentar(async () => { if (tudo.checked) await apagarDados(u.id, antigos.checked); await store.remover(u); }, 'Conta apagada.');
    if (ok) apagando = null;
    desenhar(true);
  };
  return f;
}
function cardApagaDia() {
  const l = D.usuarios.filter(x => x.perfil === 'campo' && x.ativo);
  return card(h('h2', { textContent: 'Quem pode apagar dia' }), l.length ? l.map(x => linha(x.nome, x.usuario, botao(x.apagaDia ? 'Pode' : 'Não pode', () => tentar(() => store.permitirApagarDia(x, !x.apagaDia), x.apagaDia ? 'Removido.' : 'Liberado. Feche e abra o app dessa conta.'), { ariaPressed: String(!!x.apagaDia) }))) : h('div', { className: 'mut', textContent: 'Nenhuma conta de Campo.' }));
}
function cardUsuarios() {
  const [ln, nome] = campoTxt('Nome', { id: 'un', maxLength: 40 }), [lu, user] = campoTxt('Usuário', { id: 'uu', autocapitalize: 'off', maxLength: 30 }), [ls, senha] = campoTxt('Senha (6 ou mais)', { id: 'us', minLength: 6 }), [lp, perfil] = escolha('Perfil', [['campo', 'Campo'], ['gestao', 'Gestão']]);
  const f = h('form', { id: 'fuser' }, ln, lu, ls, lp, h('button', { className: 'p', textContent: 'Cadastrar pessoa' }));
  f.onsubmit = async e => {
    e.preventDefault(); const u = limparUsuario(user.value);
    if (!nome.value.trim() || !u || senha.value.length < 6) return alerta('Preencha nome, usuário e senha com 6 ou mais caracteres.');
    if (D.usuarios.some(x => x.usuario === u)) return alerta('Esse usuário já existe.');
    f.querySelector('button').disabled = true;
    await tentar(() => store.criar(u, senha.value, nome.value.trim(), perfil.value), 'Cadastro criado. Envie usuário e senha.'); desenhar(true);
  };
  return card(h('h2', { textContent: 'Cadastros' }), h('div', { className: 'mut', textContent: 'Gestão: ' + D.usuarios.filter(x => x.perfil === 'gestao' && x.ativo).length + ' de 3' }),
    D.usuarios.map(x => linha(x.nome, x.usuario + ' · ' + (x.perfil === 'campo' ? 'Campo' : 'Gestão') + (x.ativo ? '' : ' · desativado'), x.id === eu.id ? 'você' : botao(x.ativo ? 'Desativar' : 'Reativar', () => { apagando = null; tentar(() => store.ativar(x, !x.ativo)); }), x.id !== eu.id && !x.ativo ? botao('Apagar', () => { apagando = x.id; desenhar(true); }) : null)),
    D.usuarios.filter(x => x.id === apagando && !x.ativo).map(cardApagar), f);
}

/* ---------- moldura ---------- */
function desenhar(forcar) {
  if (!eu) return;
  if (!forcar && (document.activeElement?.matches?.('input,select,textarea'))) return; // não apaga o que está sendo digitado
  const abas = campo() ? [['ini', 'Início'], ['dia', 'Hoje'], ['fiado', 'Fiado'], ['acerto', 'Acerto'], ['cal', 'Agenda']] : [['ini', 'Início'], ['painel', 'Painel'], ['num', 'Números'], ['cal', 'Agenda'], ['cav', 'Cavalos']];
  const permitidas = campo() ? ['ini', 'dia', 'fiado', 'acerto', 'cal', 'cav', 'aj'] : ['ini', 'painel', 'num', 'cal', 'cav', 'aj'];
  if (!permitidas.includes(aba)) aba = 'ini';
  header.replaceChildren(h('h1', {}, h('img', { src: 'icone-a-192.png', alt: '' }), 'Sítio Palmeirinha'), h('div', { className: 'mut', textContent: eu.nome + ' · ' + (campo() ? 'Campo' : 'Gestão') + (teste ? ' · MODO TESTE' : '') }));
  nav.hidden = false;
  nav.firstElementChild.replaceChildren(...abas.map(([k, t]) => botao(t, () => { aba = k; desenhar(true); scrollTo(0, 0); }, { ariaPressed: String(aba === k || (k === 'ini' && !abas.some(a => a[0] === aba))) })));
  const precisa = campo() ? ['lancamentos', 'estados', 'dias', 'peixes', 'eventos', 'acertos', 'cavalos'] : ['dias', 'peixes', 'eventos', 'acertos', 'cavalos'];
  if (!precisa.every(c => prontos.has(c))) return main.replaceChildren(h('p', { textContent: erroDados ? 'Não foi possível carregar. Confira a internet e abra o app de novo.' : 'Carregando…' }));
  const tela = { dia: telaDia, fiado: telaFiado, acerto: () => [semanaNav(), cardAcerto(), cardHistorico()], ini: telaInicio, painel: telaPainel, num: telaNumeros, cav: telaCavalos, cal: telaCalendario, aj: telaAjustes }[aba]();
  document.body.classList.toggle('gestao', !campo());
  const avisos = [];
  if (campo()) {
    const esquecidos = D.estados.filter(e => e.status === 'aberto' && e.id < hoje()).map(e => e.id).sort();
    if (esquecidos.length) avisos.push(h('section', { className: 'card alerta' }, h('h2', { textContent: '⚠ Dia sem fechar' }), h('div', { textContent: 'A Gestão ainda não recebeu: ' + esquecidos.map(curto).join(', ') }), botao('Ir para ' + curto(esquecidos[0]), () => { dia = esquecidos[0]; ini = segunda(dia); aba = 'dia'; desenhar(true); scrollTo(0, 0); })));
  }
  if (novaVersao) avisos.push(h('section', { className: 'card aviso' }, h('div', { textContent: 'Nova versão disponível.' }), botao('Atualizar', () => novaVersao.postMessage('atualizar'), { className: 'p' })));
  if (!navigator.onLine) avisos.push(h('section', { className: 'card aviso' }, h('div', { textContent: campo() ? 'Sem internet. O que você lançar fica salvo no aparelho e envia quando voltar. Requer internet para fechar o dia.' : 'Sem internet. Mostrando os últimos dados salvos.' })));
  const hojeEv = evNoDia(hoje()); if (aba === 'ini' && hojeEv.length) avisos.push(h('section', { className: 'card aviso' }, h('div', { textContent: 'Hoje na agenda: ' + hojeEv.map(e => e.titulo).join(', ') })));
  main.replaceChildren(...avisos, ...tela.filter(Boolean));
}
// depois de salvar, o foco sai do campo e a tela se atualiza
document.addEventListener('submit', () => document.activeElement?.blur(), true);

function assinar() {
  parar.forEach(p => p()); parar = []; D = { lancamentos: [], estados: [], dias: [], peixes: [], eventos: [], acertos: [], cavalos: [] }; prontos = new Set(); erroDados = false;
  const cols = campo() ? ['lancamentos', 'estados', 'dias', 'peixes', 'eventos', 'acertos', 'cavalos'] : ['dias', 'peixes', 'eventos', 'acertos', 'cavalos'];
  store.config().then(c => { if (c && c.dono === eu.id) cols.push('usuarios'); cols.forEach(c => parar.push(store.observar(c, l => { D[c] = l; prontos.add(c); desenhar(); }, () => { if (c === 'acertos' || c === 'cavalos') { prontos.add(c); alerta('Falta publicar as regras novas no Firebase.'); } else erroDados = true; desenhar(); }))); });
}
async function telaEntrada() {
  nav.hidden = true; header.replaceChildren(h('h1', {}, h('img', { src: 'icone-a-192.png', alt: '' }), 'Sítio Palmeirinha'), teste ? h('div', { className: 'mut', textContent: 'Modo teste: os dados ficam só neste aparelho.' }) : '');
  let tem;
  try { tem = await store.temCadastro(); } catch { return main.replaceChildren(h('p', { textContent: 'Sem conexão. Confira a internet e abra de novo.' })); }
  const [ln, nome] = campoTxt('Seu nome', { id: 'n', maxLength: 40 }), [lu, user] = campoTxt('Usuário', { id: 'u', autocapitalize: 'off', autocomplete: 'username' }), [ls, senha] = campoTxt('Senha', { id: 's', type: 'password', autocomplete: tem ? 'current-password' : 'new-password' });
  const msg = h('div', { className: 'out', role: 'status' });
  const f = h('form', { id: 'fin' }, h('h2', { textContent: tem ? 'Entrar' : 'Criar o primeiro cadastro (Gestão)' }), tem ? null : ln, lu, ls, h('button', { className: 'p', textContent: tem ? 'Entrar' : 'Criar e entrar' }), msg);
  f.onsubmit = async e => {
    e.preventDefault(); const u = limparUsuario(user.value);
    if (!u || senha.value.length < 6 || (!tem && !nome.value.trim())) return msg.textContent = 'Preencha tudo. A senha precisa de 6 caracteres ou mais.';
    msg.textContent = '';
    try { tem ? await store.login(u, senha.value) : await store.primeiro(u, senha.value, nome.value.trim()); }
    catch { msg.textContent = tem ? 'Usuário ou senha incorretos, ou sem internet.' : 'Não foi possível criar. Confira a internet e a configuração.'; }
  };
  main.replaceChildren(f);
}

if ('serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => {
    const achou = w => { if (w && navigator.serviceWorker.controller) { novaVersao = w; desenhar(); } };
    achou(r.waiting);
    r.addEventListener('updatefound', () => r.installing.addEventListener('statechange', e => e.target.state === 'installed' && achou(e.target)));
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha) location.reload(); });
}
try {
  store = await criarStore();
  store.aoMudarUsuario(u => { eu = u; aba = null; cavSel = null; if (u) { assinar(); desenhar(true); } else { document.body.classList.remove('gestao'); parar.forEach(p => p()); parar = []; telaEntrada(); } });
} catch { main.textContent = 'Sem conexão. Confira a internet e abra o app de novo.'; }
