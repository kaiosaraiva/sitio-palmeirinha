import { criarStore, teste, limparUsuario } from './store.js';
const VERSAO = '1.0.0';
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
const TIPO = { peixe: 'Venda de peixe', mao: 'Mão de obra', servico: 'Serviço', despesa: 'Despesa' };
const venda = x => x.tipo === 'peixe';
const soma = (a, c = 'valor') => cent(a.reduce((s, x) => s + (Number(x[c]) || 0), 0));
const card = (...f) => h('section', { className: 'card' }, ...f);
const botao = (txt, fn, props) => h('button', { type: 'button', textContent: txt, onclick: fn, ...props });
const linha = (titulo, sub, ...dir) => h('div', { className: 'item' }, h('div', {}, h('div', { textContent: titulo }), sub && h('div', { className: 'mut', textContent: sub })), h('div', {}, ...dir));
const tabela = (cab, linhas) => h('div', { className: 'scroll' }, h('table', {}, h('tr', {}, cab.map(c => h('th', { textContent: c }))), linhas.map(l => h('tr', {}, l.map(c => h('td', { textContent: c }))))));
const campoTxt = (rotulo, props) => { const i = h('input', props); return [h('label', {}, rotulo, i), i]; };
const escolha = (rotulo, opcoes, valor) => { const s = h('select', {}, opcoes.map(([v, t]) => h('option', { value: v, textContent: t }))); if (valor != null) s.value = valor; return [h('label', {}, rotulo, s), s]; };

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

async function tentar(fn, ok) {
  try { await fn(); if (ok) alerta(ok); return true; }
  catch (e) { alerta(e.message === 'limite' ? 'Limite de 3 cadastros de Gestão atingido.' : 'Não deu certo. Confira a internet e tente de novo.'); return false; }
}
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
  const pagos = entre(itens(), i, mais(i, 6), 'pagoEm'), v = soma(pagos.filter(venda)), g = soma(pagos.filter(x => !venda(x)));
  return { v, g, r: cent(v - g) };
}
function cardAcerto() {
  const { v, g, r } = acerto(ini), todos = itens(), fim = mais(ini, 6);
  const quem = r > 0 ? 'Campo repassa para Gestão' : r < 0 ? 'Gestão cobre o prejuízo' : 'Ninguém repassa nada';
  const c = card(h('h2', { textContent: 'Acerto · ' + curto(ini) + ' a ' + curto(fim) }),
    linha('Vendas recebidas', null, h('b', { className: 'in', textContent: R(v) })),
    linha('Gastos pagos', null, h('b', { className: 'out', textContent: R(g) })),
    h('div', { className: 'mut', textContent: quem }), h('div', { className: 'big ' + (r < 0 ? 'out' : 'in'), textContent: R(Math.abs(r)) }),
    tabela(['Dia', 'Recebido', 'Pago'], DS.map((n, k) => { const d = mais(ini, k), p = todos.filter(x => x.pagoEm === d); return [n + ' ' + curto(d), R(soma(p.filter(venda))), R(soma(p.filter(x => !venda(x))))]; })),
    linha('Fiado a receber (fora do acerto)', null, h('b', { textContent: R(soma(todos.filter(x => venda(x) && !x.pagoEm))) })));
  const abertos = campo() ? D.estados.filter(e => e.status === 'aberto' && e.id >= ini && e.id <= fim) : D.dias.filter(d => d.emCorrecao && d.id >= ini && d.id <= fim);
  if (abertos.length) c.append(h('div', { className: 'out', textContent: (campo() ? 'Falta fechar: ' : 'Em correção: ') + abertos.map(x => curto(x.id)).join(', ') }));
  return c;
}
const semanaNav = () => h('div', { className: 'nav' }, botao('‹', () => muda(-7), { ariaLabel: 'Semana anterior' }), h('strong', { textContent: curto(ini) + ' a ' + curto(mais(ini, 6)) }), botao('›', () => muda(7), { ariaLabel: 'Próxima semana' }));
function muda(n) { ini = mais(ini, n); dia = hoje() >= ini && hoje() <= mais(ini, 6) ? hoje() : ini; desenhar(); }

// refaz a cópia do dia que a Gestão enxerga
const copiar = (d, lista) => store.gravar('dias', d, { itens: lista.filter(x => x.data === d).map(({ id, ...x }) => ({ ...x, id })), fechadoEm: new Date().toISOString(), reaberto: !!D.dias.find(x => x.id === d)?.reaberto, emCorrecao: false });

function itemLanc(x, editavel) {
  const dir = [h('b', { className: venda(x) ? 'in' : 'out', textContent: (venda(x) ? '+ ' : '− ') + R(x.valor) })];
  if (editavel) {
    dir.push(h('br'));
    if (!x.pagoEm) dir.push(botao(venda(x) ? 'Recebi' : 'Paguei', () => tentar(async () => {
      const { id, ...d } = x, novo = { ...d, pagoEm: hoje() };
      await store.gravar('lancamentos', id, novo);
      if (estado(x.data) === 'fechado') await copiar(x.data, D.lancamentos.map(l => l.id === id ? { ...novo, id } : l));
    }, 'Marcado. Entra no acerto desta semana.')));
    if (estado(x.data) === 'aberto') { let ok = false; dir.push(botao('Excluir', e => { if (!ok) { ok = true; e.target.textContent = 'Confirmar'; } else tentar(() => store.apagar('lancamentos', x.id)); })); }
  }
  return linha(x.peixe ? x.peixe : TIPO[x.tipo], [curto(x.data), x.desc, x.kg ? x.kg.toLocaleString('pt-BR') + ' kg × ' + R(x.preco) : '', x.promo ? 'promoção' : '', x.pagoEm ? (x.pagoEm !== x.data ? 'pago em ' + curto(x.pagoEm) : '') : 'pendente'].filter(Boolean).join(' · '), ...dir);
}

/* ---------- telas do Campo ---------- */
function telaDia() {
  const st = estado(dia), out = [semanaNav()];
  out.push(h('div', { className: 'dias' }, DS.map((n, k) => { const d = mais(ini, k), s = estado(d); return botao(n + ' ' + (s === 'fechado' ? '✓' : s === 'aberto' ? '●' : ''), () => { dia = d; desenhar(); }, { ariaPressed: String(d === dia) }); })));
  const nomeSt = { novo: 'Dia não aberto', aberto: 'Dia aberto', fechado: 'Dia fechado e enviado' }[st];
  const acao = st === 'aberto'
    ? botao('Fechar dia', () => tentar(async () => { await copiar(dia, D.lancamentos); await store.gravar('estados', dia, { status: 'fechado' }); }, 'Dia fechado. A Gestão já pode ver.'), { className: 'p' })
    : botao(st === 'novo' ? 'Abrir dia' : 'Reabrir dia para corrigir', () => tentar(async () => {
      const c = D.dias.find(x => x.id === dia);
      if (c) { const { id, ...d } = c; await store.gravar('dias', id, { ...d, emCorrecao: true, reaberto: true }); }
      await store.gravar('estados', dia, { status: 'aberto' });
    }), { className: 'p', disabled: dia > hoje() });
  out.push(card(h('h2', { textContent: br(dia) }), h('div', { className: 'mut', textContent: nomeSt }), acao));
  if (st === 'aberto') out.push(h('div', { className: 'row' }, botao('Venda de peixe', () => { modo = 'venda'; desenhar(); }, { ariaPressed: String(modo === 'venda') }), botao('Serviços e despesas', () => { modo = 'gasto'; desenhar(); }, { ariaPressed: String(modo === 'gasto') })), modo === 'venda' ? formVenda() : formGasto());
  if (st === 'aberto' && modo === 'venda') out.push(cardPeixes());
  const doDia = D.lancamentos.filter(x => x.data === dia);
  out.push(card(h('h2', { textContent: 'Lançamentos do dia' }), doDia.length ? doDia.map(x => itemLanc(x, true)) : h('div', { className: 'mut', textContent: 'Nenhum lançamento.' })));
  const pend = D.lancamentos.filter(x => !x.pagoEm && x.data !== dia);
  if (pend.length) out.push(card(h('h2', { textContent: 'Pendentes de outros dias' }), pend.map(x => itemLanc(x, true))));
  return out;
}
const situacao = () => escolha('Situação', [['1', 'Pago'], ['0', 'Pendente (fiado)']]);
async function lancar(form, dados) {
  form.querySelector('button.p').disabled = true;
  const d = dia;
  if (!await tentar(() => store.gravar('lancamentos', null, { ...dados, data: d }), 'Lançado. Vai para a Gestão quando fechar o dia.')) form.querySelector('button.p').disabled = false;
}
function formVenda() {
  if (!D.peixes.length) return card(h('div', { textContent: 'Cadastre o primeiro peixe abaixo para lançar vendas.' }));
  const [lp, peixe] = escolha('Peixe', D.peixes.map(p => [p.id, p.nome])), [lt, tab] = escolha('Preço', [['normal', 'Normal'], ['promo', 'Promocional']]);
  const [lk, kg] = campoTxt('Quilos', { id: 'kg', inputMode: 'decimal' }), [lc, comp] = campoTxt('Comprador', { id: 'comp', maxLength: 80 }), [ls, pago] = situacao();
  const total = h('div', { className: 'big' });
  const atual = () => { const p = D.peixes.find(x => x.id === peixe.value); return { p, promo: tab.value === 'promo' && !!p.promo, preco: tab.value === 'promo' && p.promo ? p.promo : p.normal }; };
  const f = h('form', { id: 'fvenda' }, h('div', { className: 'row' }, lp, lt), lk, lc, ls, total, h('button', { className: 'p', textContent: 'Lançar venda' }));
  f.oninput = () => { const a = atual(); total.textContent = R(a.preco) + '/kg · ' + R(num(kg.value) * a.preco); };
  f.onsubmit = e => { e.preventDefault(); const a = atual(), q = num(kg.value); if (!q) return alerta('Preencha os quilos.'); lancar(f, { tipo: 'peixe', peixe: a.p.nome, preco: a.preco, promo: a.promo, kg: q, valor: cent(q * a.preco), desc: comp.value.trim(), pagoEm: pago.value === '1' ? dia : null }); };
  f.oninput();
  return f;
}
function formGasto() {
  const [lt, tipo] = escolha('Tipo', [['mao', 'Mão de obra'], ['servico', 'Serviço'], ['despesa', 'Despesa']]);
  const [lv, valor] = campoTxt('Valor (R$)', { id: 'valor', inputMode: 'decimal' }), [ld, desc] = campoTxt('Quem fez ou o que foi', { id: 'desc', maxLength: 80 }), [ls, pago] = situacao();
  const f = h('form', { id: 'fgasto' }, lt, lv, ld, ls, h('button', { className: 'p', textContent: 'Lançar gasto' }));
  f.onsubmit = e => { e.preventDefault(); const v = cent(num(valor.value)); if (!v) return alerta('Preencha o valor.'); lancar(f, { tipo: tipo.value, valor: v, desc: desc.value.trim(), pagoEm: pago.value === '1' ? dia : null }); };
  return f;
}
let editPeixe = null;
function cardPeixes() {
  const [ln, nome] = campoTxt('Nome do peixe', { id: 'pn', maxLength: 40 }), [la, normal] = campoTxt('Preço normal (R$/kg)', { id: 'pa', inputMode: 'decimal' }), [lb, promo] = campoTxt('Promocional (R$/kg)', { id: 'pb', inputMode: 'decimal', placeholder: 'opcional' });
  const f = h('form', { id: 'fpeixe' }, ln, h('div', { className: 'row' }, la, lb), h('button', { textContent: 'Salvar peixe' }));
  f.onsubmit = e => { e.preventDefault(); if (!nome.value.trim() || !num(normal.value)) return alerta('Preencha nome e preço normal.'); const id = editPeixe; editPeixe = null; tentar(() => store.gravar('peixes', id, { nome: nome.value.trim(), normal: num(normal.value), promo: num(promo.value) }), 'Peixe salvo.'); };
  return h('details', { className: 'card', id: 'cad', open: !D.peixes.length }, h('summary', { textContent: 'Tipos de peixe e preços' }),
    D.peixes.map(p => linha(p.nome, 'Normal ' + R(p.normal) + (p.promo ? ' · Promo ' + R(p.promo) : ''), botao('Alterar', () => { editPeixe = p.id; nome.value = p.nome; normal.value = String(p.normal).replace('.', ','); promo.value = p.promo ? String(p.promo).replace('.', ',') : ''; nome.focus(); }))), f);
}

/* ---------- telas da Gestão ---------- */
function telaPainel() {
  const todos = itens(), m = todos.filter(x => x.data.startsWith(hoje().slice(0, 7))), e = soma(m.filter(venda)), s = soma(m.filter(x => !venda(x)));
  const fiado = todos.filter(x => venda(x) && !x.pagoEm), semana = entre(todos, ini, mais(ini, 6)).sort((a, b) => b.data.localeCompare(a.data));
  const reab = D.dias.filter(d => d.reaberto && d.id >= ini && d.id <= mais(ini, 6));
  return [semanaNav(), cardAcerto(),
    card(h('h2', { textContent: 'Este mês' }), linha('Vendas (com fiado)', null, R(e)), linha('Gastos (com pendentes)', null, R(s)), linha('Lucro', null, h('b', { className: e < s ? 'out' : 'in', textContent: R(e - s) }))),
    fiado.length ? card(h('h2', { textContent: 'Fiado a receber' }), fiado.map(x => itemLanc(x, false))) : null,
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
function telaRelatorios() {
  const F = faixa(), a = entre(itens(), F.i, F.f), v = a.filter(venda), g = a.filter(x => !venda(x)), lucro = cent(soma(v) - soma(g));
  const por = (arr, chave) => Object.entries(arr.reduce((o, x) => ((o[chave(x)] ||= []).push(x), o), {}));
  return [h('div', { className: 'row' }, [['semana', 'Semanal'], ['mes', 'Mensal'], ['semestre', 'Semestral'], ['ano', 'Anual']].map(([k, t]) => botao(t, () => { periodo = k; ref = hoje(); desenhar(); }, { ariaPressed: String(periodo === k) }))),
    h('div', { className: 'nav' }, botao('‹', () => { ref = F.passo(-1); desenhar(); }, { ariaLabel: 'Anterior' }), h('strong', { textContent: F.t }), botao('›', () => { ref = F.passo(1); desenhar(); }, { ariaLabel: 'Próximo' })),
    card(h('div', { className: 'mut', textContent: 'Lucro do período' }), h('div', { className: 'big ' + (lucro < 0 ? 'out' : 'in'), textContent: R(lucro) }), linha('Vendas', null, R(soma(v))), linha('Gastos', null, R(soma(g))), linha('Quilos vendidos', null, soma(v, 'kg').toLocaleString('pt-BR') + ' kg'), linha('Fiado ainda não recebido', null, R(soma(v.filter(x => !x.pagoEm))))),
    card(h('h2', { textContent: 'Evolução' }), tabela(['Período', 'Vendas', 'Gastos', 'Lucro'], F.baldes.map(([n, i, f]) => { const e = soma(entre(v, i, f)), s = soma(entre(g, i, f)); return [n, R(e), R(s), R(e - s)]; }))),
    card(h('h2', { textContent: 'Por peixe' }), v.length ? tabela(['Peixe', 'Kg', 'Vendas', 'Kg em promo'], por(v, x => x.peixe).map(([n, l]) => [n, soma(l, 'kg').toLocaleString('pt-BR'), R(soma(l)), soma(l.filter(x => x.promo), 'kg').toLocaleString('pt-BR')])) : h('div', { className: 'mut', textContent: 'Sem vendas no período.' })),
    card(h('h2', { textContent: 'Por tipo de gasto' }), g.length ? por(g, x => TIPO[x.tipo]).map(([n, l]) => linha(n, null, R(soma(l)))) : h('div', { className: 'mut', textContent: 'Sem gastos no período.' }))];
}

/* ---------- telas comuns ---------- */
let mesCal = hoje().slice(0, 7), diaCal = null;
const proximos = () => D.eventos.filter(e => e.data >= hoje() && e.data <= mais(hoje(), 14)).sort((a, b) => a.data.localeCompare(b.data));
function telaCalendario() {
  const i = mesCal + '-01', vazios = (dt(i).getUTCDay() + 6) % 7, dias = +mais(maisMeses(i, 1), -1).slice(8);
  const grade = h('div', { className: 'dias' }, DS.map(d => h('div', { className: 'mut', textContent: d })), Array.from({ length: vazios }, () => h('div')),
    Array.from({ length: dias }, (_, k) => { const d = mais(i, k), tem = D.eventos.some(e => e.data === d); return botao((k + 1) + (tem ? ' ●' : ''), () => { diaCal = diaCal === d ? null : d; desenhar(); }, { ariaPressed: String(diaCal === d) }); }));
  const lista = D.eventos.filter(e => diaCal ? e.data === diaCal : e.data.startsWith(mesCal)).sort((a, b) => a.data.localeCompare(b.data));
  const [lt, tipo] = escolha('O que é', [['evento', 'Evento'], ['promocao', 'Promoção'], ['alevinos', 'Soltura de alevinos']]);
  const [ld, data] = campoTxt('Data', { id: 'ed', type: 'date', value: diaCal || hoje(), required: true });
  const [ln, titulo] = campoTxt('Descrição', { id: 'et', maxLength: 80 });
  const [lp, peixe] = campoTxt('Tipo de peixe', { id: 'ep', maxLength: 40 }), [lq, qtd] = campoTxt('Quantidade', { id: 'eq', inputMode: 'numeric' });
  const [lm, meses] = campoTxt('Prontos em quantos meses', { id: 'em', inputMode: 'numeric' }), [lr, prev] = campoTxt('Ou a data prevista', { id: 'er', type: 'date' });
  const ale = h('div', { hidden: true }, h('div', { className: 'row' }, lp, lq), h('div', { className: 'row' }, lm, lr));
  tipo.onchange = () => { ale.hidden = tipo.value !== 'alevinos'; ln.hidden = !ale.hidden; };
  const f = h('form', { id: 'fev' }, h('h2', { textContent: 'Adicionar' }), lt, ld, ln, ale, h('button', { className: 'p', textContent: 'Salvar no calendário' }));
  f.onsubmit = e => {
    e.preventDefault();
    if (tipo.value !== 'alevinos') { if (!titulo.value.trim()) return alerta('Escreva a descrição.'); return tentar(() => store.gravar('eventos', null, { data: data.value, titulo: titulo.value.trim(), tipo: tipo.value }), 'Salvo.'); }
    const n = Math.round(num(meses.value)), pronto = prev.value || (n ? maisMeses(data.value, n) : '');
    if (!peixe.value.trim() || !pronto) return alerta('Informe o peixe e a previsão.');
    const det = [peixe.value.trim(), qtd.value.trim() && qtd.value.trim() + ' alevinos'].filter(Boolean).join(', ');
    tentar(async () => { await store.gravar('eventos', null, { data: data.value, titulo: 'Soltura: ' + det, tipo: 'alevinos' }); await store.gravar('eventos', null, { data: pronto, titulo: 'Previsão de peixes prontos: ' + det, tipo: 'pronto' }); }, 'Soltura e previsão salvas.');
  };
  return [h('div', { className: 'nav' }, botao('‹', () => { mesCal = maisMeses(i, -1).slice(0, 7); diaCal = null; desenhar(); }, { ariaLabel: 'Mês anterior' }), h('strong', { textContent: MES[+mesCal.slice(5) - 1] + ' ' + mesCal.slice(0, 4) }), botao('›', () => { mesCal = maisMeses(i, 1).slice(0, 7); diaCal = null; desenhar(); }, { ariaLabel: 'Próximo mês' })),
    card(grade),
    card(h('h2', { textContent: diaCal ? br(diaCal) : 'Neste mês' }), lista.length ? lista.map(ev => { let ok = false; return linha(ev.titulo, br(ev.data), botao('Excluir', e => { if (!ok) { ok = true; e.target.textContent = 'Confirmar'; } else tentar(() => store.apagar('eventos', ev.id)); })); }) : h('div', { className: 'mut', textContent: 'Nada marcado.' })),
    f];
}
function telaAjustes() {
  const opc = (titulo, chave, lista) => h('div', {}, h('div', { className: 'mut', textContent: titulo }), h('div', { className: 'row' }, lista.map(([v, t]) => botao(t, () => { pref[chave] = v; aplicarPref(); desenhar(); }, { ariaPressed: String(pref[chave] === v) }))));
  const out = [card(h('h2', { textContent: 'Aparência' }), opc('Tema', 'tema', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]), opc('Tamanho do texto', 'texto', [['100', 'Normal'], ['115', 'Grande'], ['132', 'Muito grande']]), opc('Manter a tela ligada', 'tela', [[false, 'Não'], [true, 'Sim']]))];
  out.push(card(h('h2', { textContent: eu.nome }), h('div', { className: 'mut', textContent: 'Usuário ' + eu.usuario + ' · ' + (campo() ? 'Campo' : 'Gestão') }), botao('Sair da conta', () => store.sair())));
  out.push(card(h('h2', { textContent: 'Dados' }), botao('Exportar backup', () => {
    const blob = new Blob([JSON.stringify({ versao: VERSAO, ...D }, null, 1)], { type: 'application/json' }), a = h('a', { href: URL.createObjectURL(blob), download: 'sitio-backup-' + hoje() + '.json' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  })));
  if (D.usuarios) out.push(cardUsuarios());
  out.push(card(h('h2', { textContent: 'Versão ' + VERSAO }), botao('Procurar atualização', async () => { const r = await navigator.serviceWorker?.getRegistration(); await r?.update().catch(() => {}); if (!r?.waiting && !r?.installing) alerta('Você já está na versão mais recente.'); })));
  return out;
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
    D.usuarios.map(x => linha(x.nome, x.usuario + ' · ' + (x.perfil === 'campo' ? 'Campo' : 'Gestão') + (x.ativo ? '' : ' · desativado'), x.id === eu.id ? 'você' : botao(x.ativo ? 'Desativar' : 'Reativar', () => tentar(() => store.ativar(x, !x.ativo))))), f);
}

/* ---------- moldura ---------- */
function desenhar(forcar) {
  if (!eu) return;
  if (!forcar && (document.activeElement?.matches?.('input,select'))) return; // não apaga o que está sendo digitado
  const abas = campo() ? [['dia', 'Hoje'], ['acerto', 'Acerto'], ['cal', 'Calendário'], ['aj', 'Ajustes']] : [['painel', 'Painel'], ['rel', 'Relatórios'], ['cal', 'Calendário'], ['aj', 'Ajustes']];
  if (!abas.some(a => a[0] === aba)) aba = abas[0][0];
  header.replaceChildren(h('h1', { textContent: 'Sítio Palmeirinha' }), h('div', { className: 'mut', textContent: eu.nome + ' · ' + (campo() ? 'Campo' : 'Gestão') + (teste ? ' · MODO TESTE' : '') }));
  nav.hidden = false;
  nav.firstElementChild.replaceChildren(...abas.map(([k, t]) => botao(t, () => { aba = k; desenhar(true); scrollTo(0, 0); }, { ariaPressed: String(aba === k) })));
  const precisa = campo() ? ['lancamentos', 'estados', 'dias', 'peixes', 'eventos'] : ['dias', 'peixes', 'eventos'];
  if (!precisa.every(c => prontos.has(c))) return main.replaceChildren(h('p', { textContent: erroDados ? 'Não foi possível carregar. Confira a internet e abra o app de novo.' : 'Carregando…' }));
  const tela = { dia: telaDia, acerto: () => [semanaNav(), cardAcerto()], painel: telaPainel, rel: telaRelatorios, cal: telaCalendario, aj: telaAjustes }[aba]();
  const avisos = [];
  if (novaVersao) avisos.push(h('section', { className: 'card aviso' }, h('div', { textContent: 'Nova versão disponível.' }), botao('Atualizar', () => novaVersao.postMessage('atualizar'), { className: 'p' })));
  if (aba === abas[0][0] && proximos().length) avisos.push(h('section', { className: 'card aviso' }, h('h2', { textContent: 'Chegando' }), proximos().map(e => linha(e.titulo, null, curto(e.data)))));
  main.replaceChildren(...avisos, ...tela.filter(Boolean));
}
// depois de salvar, o foco sai do campo e a tela se atualiza
document.addEventListener('submit', () => document.activeElement?.blur(), true);

function assinar() {
  parar.forEach(p => p()); parar = []; D = { lancamentos: [], estados: [], dias: [], peixes: [], eventos: [] }; prontos = new Set(); erroDados = false;
  const cols = campo() ? ['lancamentos', 'estados', 'dias', 'peixes', 'eventos'] : ['dias', 'peixes', 'eventos'];
  store.config().then(c => { if (c && c.dono === eu.id) cols.push('usuarios'); cols.forEach(c => parar.push(store.observar(c, l => { D[c] = l; prontos.add(c); desenhar(); }, () => { erroDados = true; desenhar(); }))); });
}
async function telaEntrada() {
  nav.hidden = true; header.replaceChildren(h('h1', { textContent: 'Sítio Palmeirinha' }), teste ? h('div', { className: 'mut', textContent: 'Modo teste: os dados ficam só neste aparelho.' }) : '');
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
  store.aoMudarUsuario(u => { eu = u; aba = null; if (u) { assinar(); desenhar(true); } else { parar.forEach(p => p()); parar = []; telaEntrada(); } });
} catch { main.textContent = 'Sem conexão. Confira a internet e abra o app de novo.'; }
