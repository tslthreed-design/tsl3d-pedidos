(() => {
/* ---------- configuração ---------- */
const USUARIO = 'TSL3D';
const SENHA = '3D'; // só vale sem planilha; com ela, quem confere a senha é o script do Google
const NUVEM = ENDERECO_PLANILHA;
const ETAPAS = ['Na fila', 'Preparando', 'Imprimindo', 'Pronto p/ entrega', 'Entregue'];
const LEGENDAS = ['No hangar', 'Traçando a rota', 'No hiperespaço', 'Aproximação final', 'Missão cumprida'];
const ENTREGUE = ETAPAS.length - 1;
const ORIGENS = ['Instagram', 'Indicação', 'WhatsApp', 'Facebook', 'Marketplace', 'Pessoalmente', 'Outro'];
const MATERIAIS = ['PLA', 'PLA Fosco', 'PLA Silk', 'PLA Light', 'PETG', 'ABS', 'ASA', 'TPU', 'Resina', 'Outro'];
const DIAS_NA_ESTEIRA = 30; // entregues há mais tempo ficam só no histórico do cliente

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let D = null;          // { clientes, pedidos, filamentos, config, exemplo }
const fotos = new Map(); // id do pedido -> imagem
let vista = 'esteira';
const sincVazia = () => ({base: null, fotos: [], fv: {}});
let S = sincVazia(); // base: o que a planilha já tem; fotos: imagens a enviar; fv: versão de cada imagem neste aparelho

/* ---------- utilidades ---------- */
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const digitos = t => String(t || '').replace(/\D/g, '');
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const reais = v => (Number(v) || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
function lerValor(t) {
  let s = String(t || '').replace(/[^\d.,]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return Math.round((parseFloat(s) || 0) * 100) / 100;
}
const valorCampo = v => v ? Number(v).toFixed(2).replace('.', ',') : '';
const isoDia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => isoDia(new Date());
const somaDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoDia(d); };
const diasAte = iso => Math.round((new Date(iso + 'T12:00') - new Date(hoje() + 'T12:00')) / 864e5);
const dataBR = iso => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';
function mascaraTel(v) {
  const d = digitos(v).slice(0, 11);
  if (d.length <= 2) return d;
  const corte = d.length > 10 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, corte)}${d.length > corte ? '-' + d.slice(corte) : ''}`;
}
const total = p => p.itens.reduce((s, i) => s + Math.round(i.qtd * i.valor * 100), 0) / 100;
const resumoItens = p => p.itens.map(i => `${i.qtd}x ${i.peca}`).join(', ');
const cliente = id => D.clientes.find(c => c.id === id);
const nomeCliente = id => cliente(id)?.nome || 'Cliente removido';
const pedidosDe = id => D.pedidos.filter(p => p.clienteId === id);
const opcoes = (lista, atual) => lista.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(atual) ? ' selected' : ''}>${esc(t)}</option>`; }).join('');

let relogioToast;
function avisar(msg, desfazer) {
  const t = $('#toast'), b = t.querySelector('button');
  t.firstElementChild.textContent = msg;
  b.hidden = !desfazer;
  const some = () => t.matches(':popover-open') && t.hidePopover();
  b.onclick = () => { some(); desfazer(); };
  some(); t.showPopover(); // popover: aparece por cima das janelas abertas
  clearTimeout(relogioToast);
  relogioToast = setTimeout(some, desfazer ? 6000 : 3000);
}
function confirmar(texto, acao) {
  return new Promise(ok => {
    const d = $('#dlg-confirma');
    let sim = false;
    $('#confirma-txt').textContent = texto;
    $('#confirma-sim').textContent = acao;
    $('#confirma-sim').onclick = () => { sim = true; d.close(); };
    $('#confirma-nao').onclick = () => d.close();
    d.onclose = () => ok(sim);
    d.showModal();
  });
}

/* ---------- armazenamento (IndexedDB deste navegador) ---------- */
let banco;
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('tsl3d-pedidos') : null;
const abrirBanco = () => new Promise((ok, erro) => {
  const r = indexedDB.open('tsl3d-pedidos', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('dados'); r.result.createObjectStore('fotos'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => erro(r.error);
});
const transacao = fn => new Promise((ok, erro) => {
  const t = banco.transaction(['dados', 'fotos'], 'readwrite');
  fn(t.objectStore('dados'), t.objectStore('fotos'));
  t.oncomplete = ok;
  t.onerror = t.onabort = () => erro(t.error);
});
const ler = pedido => new Promise((ok, erro) => { pedido.onsuccess = () => ok(pedido.result); pedido.onerror = () => erro(pedido.error); });
async function carregar() {
  const t = banco.transaction(['dados', 'fotos']);
  const [d, sinc, chaves, imagens] = await Promise.all([ler(t.objectStore('dados').get('tudo')), ler(t.objectStore('dados').get('sinc')), ler(t.objectStore('fotos').getAllKeys()), ler(t.objectStore('fotos').getAll())]);
  D = d || null;
  S = sinc || sincVazia();
  fotos.clear();
  chaves.forEach((k, i) => fotos.set(k, imagens[i]));
}
function marcarFoto(id, img, d = D) {
  const p = d.pedidos.find(x => x.id === id);
  if (p) p.foto = S.fv[id] = img ? novoId() : '';
  if (NUVEM && p && !S.fotos.includes(id)) S.fotos.push(id);
}
// mudaFoto: {id, img}; img vazio apaga a imagem
async function gravar(mudaFoto) {
  esquecerLimpos();
  if (mudaFoto && mudaFoto.img !== (fotos.get(mudaFoto.id) || '')) marcarFoto(mudaFoto.id, mudaFoto.img);
  try {
    await transacao((dados, fs) => {
      dados.put(D, 'tudo'); dados.put(S, 'sinc');
      if (mudaFoto) mudaFoto.img ? fs.put(mudaFoto.img, mudaFoto.id) : fs.delete(mudaFoto.id);
    });
    if (mudaFoto) mudaFoto.img ? fotos.set(mudaFoto.id, mudaFoto.img) : fotos.delete(mudaFoto.id);
    canal?.postMessage('mudou');
  } catch (e) {
    console.error(e);
    avisar('Não consegui salvar. O navegador pode estar sem espaço.');
  }
  desenhar();
  sincronizar();
}
async function trocarTudo(d, imagens) {
  await transacao((dados, fs) => {
    S.fotos = []; S.fv = {};
    for (const [k, v] of imagens) marcarFoto(k, v, d);
    dados.put(d, 'tudo'); dados.put(S, 'sinc'); fs.clear();
    for (const [k, v] of imagens) fs.put(v, k);
  });
  await carregar();
  canal?.postMessage('mudou');
  desenhar();
  sincronizar();
}

/* ---------- planilha Google ----------
   Tudo é salvo primeiro neste aparelho. A diferença entre D e S.base é o que falta enviar,
   então o que for feito sem internet sobe depois. */
const TABELAS = ['clientes', 'pedidos', 'filamentos'];
const porId = (d, t) => new Map((d?.[t] || []).map(r => [r.id, r]));
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function pendencias() {
  const l = [];
  for (const t of TABELAS) {
    const antes = porId(S.base, t), agora = porId(D, t);
    for (const [id, r] of agora) if (!igual(r, antes.get(id))) l.push({tabela: t, id, registro: r});
    for (const id of antes.keys()) if (!agora.has(id)) l.push({tabela: t, id, registro: null});
  }
  if (S.base && !igual(D.config, S.base.config)) l.push({tabela: 'config', id: 'config', registro: D.config});
  return l;
}
async function chamar(acao, extra = {}) {
  const c = JSON.parse(sessionStorage.getItem('tsl3d-entrou'));
  const r = await fetch(NUVEM, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({acao, ...c, ...extra})});
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.erro), {login: j.login});
  return j;
}
function juntar(base, mudancas) {
  const d = structuredClone(base);
  for (const m of mudancas) {
    if (m.tabela === 'config') { d.config = m.registro; continue; }
    const i = d[m.tabela].findIndex(r => r.id === m.id);
    if (m.registro) i < 0 ? d[m.tabela].push(m.registro) : d[m.tabela][i] = m.registro;
    else if (i >= 0) d[m.tabela].splice(i, 1);
  }
  return structuredClone(d);
}
const guardarLocal = () => transacao(dados => { dados.put(D, 'tudo'); dados.put(S, 'sinc'); });
let sincronizando = false, deNovo = false;
async function sincronizar(baixar, recebido) {
  if (!NUVEM || !D) return;
  if (sincronizando) { deNovo = true; return; }
  sincronizando = true;
  try {
    // 1. baixa o que mudou em outro aparelho, mantendo por cima o que ainda não foi enviado daqui
    if (baixar || !S.base) {
      const r = recebido || await chamar('listar');
      const base = {clientes: r.clientes, pedidos: r.pedidos, filamentos: r.filamentos, config: r.config[0] || null, exemplo: false};
      const minhas = pendencias(), antes = D;
      S.base = base;
      D = juntar({...base, config: base.config || antes.config}, minhas);
      await guardarLocal();
      if (!igual(antes, D)) desenhar();
    }
    // 2. envia as imagens antes dos pedidos, para o outro aparelho nunca ver o pedido sem a imagem nova
    for (const id of [...S.fotos]) {
      const img = fotos.get(id) || '';
      if (D.pedidos.some(p => p.id === id) && (!img || img.startsWith('data:image/jpeg'))) await chamar('salvarFoto', {id, img});
      if ((fotos.get(id) || '') === img) S.fotos = S.fotos.filter(x => x !== id);
      await guardarLocal();
    }
    // 3. envia as mudanças daqui
    const l = structuredClone(pendencias());
    if (l.length) {
      await chamar('aplicar', {mudancas: l});
      S.base = juntar(S.base, l);
      await guardarLocal();
    }
    // 4. busca as imagens que mudaram em outro aparelho
    for (const {id, foto: versao = ''} of [...D.pedidos]) {
      if (S.fotos.includes(id) || versao === (S.fv[id] || '')) continue;
      const img = versao ? (await chamar('foto', {id})).img : '';
      if (S.fotos.includes(id) || (versao && !img)) continue;
      S.fv[id] = versao;
      img ? fotos.set(id, img) : fotos.delete(id);
      await transacao((dados, fs) => { dados.put(S, 'sinc'); img ? fs.put(img, id) : fs.delete(id); });
      desenhar();
    }
    falhaSinc('');
  } catch (e) {
    console.warn('Sincronização:', e.message);
    if (e.login) { sessionStorage.removeItem('tsl3d-entrou'); falhaSinc('A planilha recusou a senha. Atualize a página e entre de novo.'); }
    else falhaSinc('Sem ligação com a planilha. O que você fizer fica guardado aqui e sobe depois.');
  } finally {
    sincronizando = false;
    if (deNovo) { deNovo = false; sincronizar(); }
  }
}
function falhaSinc(txt) { $('#faixa-sinc').hidden = !txt; $('#faixa-sinc span').textContent = txt; }
$('#btn-sinc').onclick = () => sincronizar(true);
addEventListener('online', () => sincronizar(true));
document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(true); });
if (canal) canal.onmessage = async () => { if (D) { await carregar(); desenhar(); } };

const vazio = () => ({clientes: [], pedidos: [], filamentos: [], config: {dias: 3, meta: 300}, exemplo: false});
function exemplos() {
  const agora = n => new Date(Date.now() + n * 864e5).toISOString();
  const c = (id, nome, tel, origem, indicou = '') => ({id, nome, tel, insta: '', origem, indicou, end: '', obs: '', brindes: 0, criadoEm: agora(-60)});
  const p = (id, clienteId, itens, prazo, data, etapa, criado, obs = '', pago = etapa === ENTREGUE) => ({id, clienteId, pago, itens: itens.map(([peca, qtd, valor]) => ({peca, qtd, valor})), prazo, data, etapa, obs, criadoEm: agora(criado), entregueEm: etapa === ENTREGUE ? agora(criado + 5) : ''});
  const f = (id, nome, cor, material, peso, minimo = 200, comprado = false) => ({id, nome, cor, material, marca: '', peso, minimo, comprado});
  return {
    d: {
      clientes: [c('c1', 'Júlio', '11955500101', 'Instagram'), c('c2', 'Camila', '11955500102', 'Indicação', 'c1'), c('c3', 'Rafael', '11955500103', 'WhatsApp'), c('c4', 'Bianca', '11955500104', 'Indicação', 'c1')],
      pedidos: [
        p('p1', 'c1', [['Caminhão com carreta', 1, 180]], 'data', somaDias(2), 1, -4, 'Cabine vermelha.', true),
        p('p2', 'c2', [['Chaveiro laço', 10, 8]], 'data', somaDias(9), 0, -1),
        p('p3', 'c3', [['Organizador de mesa', 1, 65], ['Suporte de cabo', 2, 12.5]], 'data', somaDias(-1), 2, -8),
        p('p4', 'c4', [['Caixa com trava', 2, 45]], 'imediato', '', 3, -3),
        p('p5', 'c1', [['Vaso geométrico', 3, 55]], 'sem', '', ENTREGUE, -15),
        p('p6', 'c1', [['Luminária lua', 1, 150]], 'data', somaDias(-40), ENTREGUE, -50),
        p('p7', 'c3', [['Suporte de headset', 1, 70]], 'sem', '', 0, 0)
      ],
      filamentos: [f('f1', 'Preto', '#23252E', 'PLA', 0), f('f2', 'Vermelho', '#E3262E', 'PLA', 140), f('f3', 'Azul royal', '#1F5BFF', 'PETG', 720), f('f4', 'Branco', '#F4F5FA', 'PLA', 910), f('f5', 'Dourado', '#D9A633', 'PLA Silk', 90, 200, true)],
      config: {dias: 3, meta: 300}, exemplo: true
    },
    imagens: [['p1', 'img/exemplos/caminhao.png'], ['p3', 'img/exemplos/organizador.png'], ['p4', 'img/exemplos/caixa.png']]
  };
}

/* ---------- entrada ---------- */
$('#form-login').addEventListener('submit', async e => {
  e.preventDefault();
  const usuario = $('#login-usuario').value.replace(/\s/g, '').toUpperCase(), senha = $('#login-senha').value.trim();
  const erro = t => { $('#login-erro').textContent = t; }, b = e.target.querySelector('button');
  erro('');
  if (!NUVEM && (usuario !== USUARIO || senha.toUpperCase() !== SENHA)) return erro('Usuário ou senha incorretos.');
  sessionStorage.setItem('tsl3d-entrou', JSON.stringify({usuario, senha}));
  b.disabled = true; b.textContent = 'Entrando';
  try { await abrirApp(NUVEM ? await chamar('listar') : null); }
  catch (x) {
    sessionStorage.removeItem('tsl3d-entrou');
    erro(x.login ? x.message : 'Não consegui falar com a planilha. Confira a internet e tente de novo.');
  }
  b.disabled = false; b.textContent = 'Entrar';
});
async function abrirApp(recebido) {
  try {
    banco = await abrirBanco();
    await carregar();
    if (NUVEM && (!D || D.exemplo)) {
      D = vazio(); S = sincVazia(); fotos.clear();
      await transacao((dados, fs) => { dados.put(D, 'tudo'); dados.put(S, 'sinc'); fs.clear(); });
    } else if (NUVEM && !S.base) for (const [id, img] of fotos) marcarFoto(id, img); // dados de antes da planilha
    if (!D) { const x = exemplos(); await trocarTudo(x.d, x.imagens); }
  } catch (e) {
    console.error(e);
    $('#login-erro').textContent = 'Este navegador bloqueou o armazenamento. Tente fora da janela anônima.';
    return;
  }
  $('#a-onde').textContent = NUVEM ? 'Os dados ficam na sua planilha Google e aparecem em todos os aparelhos. A cópia baixada serve de reserva.' : 'Os dados ficam guardados só neste navegador. Baixe uma cópia de vez em quando.';
  sincronizar(true, recebido);
  navigator.storage?.persist?.();
  $('#tela-login').hidden = true;
  $('#tela-app').hidden = false;
  irPara('esteira');
  notificar();
  setInterval(() => { NUVEM ? sincronizar(true).then(notificar) : notificar(); }, 5 * 60e3);
}

/* ---------- navegação ---------- */
function irPara(v) {
  vista = v;
  $$('.vista').forEach(s => s.hidden = s.id !== 'vista-' + v);
  $$('nav button').forEach(b => b.dataset.vista === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  desenhar();
}
$$('nav button').forEach(b => b.onclick = () => irPara(b.dataset.vista));
$$('.fechar').forEach(b => b.onclick = () => b.closest('dialog').close());
function desenhar() {
  if (!D || arrasto?.ativo) return;
  $('#faixa-exemplo').hidden = !D.exemplo;
  $('#n-avisos').textContent = avisos().length || '';
  desenharPerfil();
  ({esteira: desenharEsteira, clientes: desenharClientes, filamentos: desenharFilamentos})[vista]();
}

/* ---------- prazos e avisos ---------- */
function situacaoPrazo(p) {
  if (p.etapa === ENTREGUE) return {txt: 'Entregue em ' + dataBR(p.entregueEm && isoDia(new Date(p.entregueEm))), cls: 'ok', peso: 0};
  if (p.prazo === 'imediato') return {txt: 'Imediato', cls: 'perto', peso: 2, avisa: true, ordem: -0.5};
  if (p.prazo !== 'data' || !p.data) return {txt: 'Sem prazo', cls: '', ordem: 9999};
  const n = diasAte(p.data);
  if (n < 0) return {txt: `Atrasado ${plural(-n, 'dia', 'dias')}`, cls: 'ruim', avisa: true, ordem: n};
  if (n === 0) return {txt: 'Entregar hoje', cls: 'ruim', avisa: true, ordem: 0};
  if (n <= D.config.dias) return {txt: n === 1 ? 'Entregar amanhã' : `Faltam ${n} dias`, cls: 'perto', avisa: true, ordem: n};
  return {txt: 'Até ' + dataBR(p.data), cls: '', ordem: n};
}
const nivel = f => f.peso <= 0 ? 0 : f.peso <= f.minimo ? 1 : 2;
function todosAvisos() {
  const ped = D.pedidos.map(p => ({p, s: situacaoPrazo(p)})).filter(x => x.s.avisa).sort((a, b) => a.s.ordem - b.s.ordem)
    .map(({p, s}) => ({tipo: 'pedido', id: p.id, chave: ['p', p.id, p.prazo, p.data, s.ordem < 0 ? 'passou' : s.ordem === 0 ? 'hoje' : 'perto'].join(':'), titulo: `${nomeCliente(p.clienteId)}: ${resumoItens(p)}`, txt: `${s.txt}. Etapa: ${ETAPAS[p.etapa]}`, cls: s.cls}));
  const fil = D.filamentos.filter(f => nivel(f) < 2 && !f.comprado).sort((a, b) => a.peso - b.peso)
    .map(f => ({tipo: 'filamento', id: f.id, chave: ['f', f.id, nivel(f)].join(':'), titulo: `Filamento ${f.nome} (${f.material})`, txt: nivel(f) ? `Acabando, restam ${f.peso} g` : 'Acabou', cls: nivel(f) ? 'perto' : 'ruim'}));
  return [...ped, ...fil];
}
/* Limpar um aviso guarda a chave dele em config.limpos. A chave leva a situação junto (faltam dias,
   hoje, atrasado; acabando, acabou), então o aviso volta quando a situação muda. */
const avisos = () => { const l = D.config.limpos || []; return todosAvisos().filter(a => !l.includes(a.chave)); };
function esquecerLimpos() { // comprou ou entregou: se acontecer de novo, avisa de novo
  if (!D.config.limpos?.length) return;
  const vivos = new Set(todosAvisos().map(a => a.chave));
  D.config.limpos = D.config.limpos.filter(c => vivos.has(c));
}
function mudarLimpos(lista) { D.config = {...D.config, limpos: lista}; return gravar(); }
function mostrarAvisos() {
  const l = avisos(), escondidos = todosAvisos().length - l.length;
  $('#lista-avisos').innerHTML = l.length ? l.map((a, i) => `<button class="aviso" data-i="${i}">${esc(a.titulo)}<small class="prazo ${a.cls}">${esc(a.txt)}</small></button>`).join('')
    : `<p>${escondidos ? 'Nenhum aviso novo.' : 'Nada urgente. Nenhum prazo chegando e nenhum filamento acabando.'}</p>`;
  $('#lista-avisos').onclick = e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const a = l[b.dataset.i];
    $('#dlg-avisos').close();
    a.tipo === 'pedido' ? abrirPedido(a.id) : irPara('filamentos');
  };
  $('#avisos-limpar').hidden = !l.length;
  $('#avisos-voltar').hidden = !escondidos;
  $('#avisos-voltar').textContent = `Mostrar ${plural(escondidos, 'aviso limpo', 'avisos limpos')}`;
  $('#avisos-rodape').hidden = !l.length && !escondidos;
}
$('#btn-avisos').onclick = () => { mostrarAvisos(); $('#dlg-avisos').showModal(); };
$('#avisos-limpar').onclick = () => {
  const antes = D.config.limpos || [], n = avisos().length;
  $('#dlg-avisos').close();
  mudarLimpos(todosAvisos().map(a => a.chave));
  avisar(n === 1 ? '1 aviso limpo' : `${n} avisos limpos`, () => mudarLimpos(antes));
};
$('#avisos-voltar').onclick = () => { mudarLimpos([]); mostrarAvisos(); };
// Uma notificação por dia, ou de novo se a lista de urgências mudar
function notificar(forcar) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const l = avisos();
  const marca = hoje() + l.map(a => a.id + a.txt).join();
  if (!l.length || (!forcar && localStorage.getItem('tsl3d-notificado') === marca)) return;
  localStorage.setItem('tsl3d-notificado', marca);
  try { new Notification(`TSL3D: ${plural(l.length, 'aviso', 'avisos')}`, {body: l.slice(0, 4).map(a => `${a.titulo}. ${a.txt}`).join('\n'), icon: 'img/logo-tsl3d.png'}); }
  catch { /* celulares só aceitam por service worker; o contador da página continua valendo */ }
}

/* ---------- esteira ---------- */
const cubo = '<svg viewBox="0 0 24 24" width="28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/></svg>';
const fotoValida = f => /^(data:image\/|img\/exemplos\/)/.test(f || '');
const mini = id => fotoValida(fotos.get(id)) ? `<img class="mini" src="${esc(fotos.get(id))}" alt="">` : `<span class="mini sem">${cubo}</span>`;
// Sabre de luz: cresce a cada etapa, fica vermelho se atrasar e verde quando entregue
let ultimaMudanca = '';
const sabre = (etapa, cls) => `<span class="sabre" role="img" aria-label="Etapa ${etapa + 1} de ${ETAPAS.length}" style="--cor:${etapa === ENTREGUE ? '#3DF08E' : cls === 'ruim' ? '#FF3D4F' : `var(--e${etapa})`}"><b></b><span><i style="width:${(etapa + 1) / ETAPAS.length * 100}%"></i></span></span>`;
const PAGO = p => p.pago ? 'Pago' : 'Pagamento pendente';
function cartao(p) {
  const s = situacaoPrazo(p);
  return `<article class="cartao${p.id === ultimaMudanca ? ' nova' : ''}" data-id="${esc(p.id)}">
    <button class="lixo" title="Excluir pedido" aria-label="Excluir pedido de ${esc(nomeCliente(p.clienteId))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button>
    <div class="cima">${mini(p.id)}<div><button class="nome">${esc(nomeCliente(p.clienteId))}</button><p class="pecas">${esc(resumoItens(p))}</p></div></div>
    <div class="meio"><span>${reais(total(p))}</span><span class="prazo ${s.cls}">${esc(s.txt)}</span></div>
    <button class="selo${p.pago ? ' ok' : ''}" title="${p.pago ? 'Marcar como pendente' : 'Marcar como pago'}">${PAGO(p)}</button>
    <div class="baixo">${sabre(p.etapa, s.cls)}${p.etapa < ENTREGUE ? `<button class="btn avancar" title="Mover para ${ETAPAS[p.etapa + 1]}">Avançar</button>` : ''}</div>
  </article>`;
}
function desenharEsteira() {
  const q = semAcento($('#busca-pedido').value);
  const abertos = D.pedidos.filter(p => p.etapa !== ENTREGUE);
  const receber = D.pedidos.filter(p => !p.pago).reduce((s, p) => s + total(p), 0); // inclui entregues que ainda não pagaram
  const falta = receber ? ` Falta receber ${reais(receber)}.` : D.pedidos.length ? ' Tudo pago.' : '';
  $('#resumo').textContent = abertos.length ? `${plural(abertos.length, 'pedido', 'pedidos')} em andamento, somando ${reais(abertos.reduce((s, p) => s + total(p), 0))}.${falta} Segure um pedido e arraste para mudar a etapa.` : 'Nenhum pedido em andamento.' + falta;
  const limite = Date.now() - DIAS_NA_ESTEIRA * 864e5;
  const visiveis = D.pedidos.filter(p => (p.etapa !== ENTREGUE || new Date(p.entregueEm) > limite) && (!q || semAcento(nomeCliente(p.clienteId) + ' ' + resumoItens(p)).includes(q)));
  const rolagem = $('#esteira').scrollLeft;
  $('#esteira').innerHTML = ETAPAS.map((nome, e) => {
    const l = visiveis.filter(p => p.etapa === e).sort((a, b) => e === ENTREGUE ? (a.entregueEm < b.entregueEm ? 1 : -1) : situacaoPrazo(a).ordem - situacaoPrazo(b).ordem);
    return `<section class="coluna" data-etapa="${e}" style="--cor:var(--e${e})" aria-label="${nome}"><header><h2>${nome}</h2><span>${l.length}</span><small>${LEGENDAS[e]}</small></header>${l.map(cartao).join('') || `<p class="nada">${q ? 'Nada encontrado aqui.' : 'Nenhum pedido nesta etapa.'}</p>`}${e === ENTREGUE ? `<p class="nada">Depois de ${DIAS_NA_ESTEIRA} dias, o pedido fica só no histórico do cliente.</p>` : ''}</section>`;
  }).join('');
  $('#esteira').scrollLeft = rolagem;
  ultimaMudanca = '';
}
$('#busca-pedido').oninput = desenharEsteira;
function mudarEtapa(id, etapa) {
  const p = D.pedidos.find(x => x.id === id);
  if (!p || p.etapa === etapa) return;
  const antes = [p.etapa, p.entregueEm];
  ultimaMudanca = id;
  p.etapa = etapa;
  p.entregueEm = etapa === ENTREGUE ? new Date().toISOString() : '';
  gravar();
  avisar(`${nomeCliente(p.clienteId)}: ${etapa === ENTREGUE ? 'missão cumprida, pedido entregue' : ETAPAS[etapa]}`, () => {
    const atual = D.pedidos.find(x => x.id === id);
    if (atual) { [atual.etapa, atual.entregueEm] = antes; gravar(); }
  });
}

function mudarPago(id) {
  const p = D.pedidos.find(x => x.id === id);
  if (!p) return;
  const antes = !!p.pago;
  p.pago = !antes;
  gravar();
  avisar(`${nomeCliente(p.clienteId)}: ${p.pago ? 'pago' : 'pagamento pendente'}`, () => {
    const atual = D.pedidos.find(x => x.id === id);
    if (atual) { atual.pago = antes; gravar(); }
  });
}

/* arrastar: no mouse começa ao mover; no toque, depois de segurar */
let arrasto = null, ignorarClique = false;
$('#esteira').addEventListener('pointerdown', e => {
  const el = e.target.closest('.cartao');
  if (!el || e.button || arrasto || e.target.closest('.avancar,.selo,.lixo')) return;
  ignorarClique = false;
  arrasto = {el, id: el.dataset.id, pid: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, toque: e.pointerType !== 'mouse'};
  if (arrasto.toque) arrasto.espera = setTimeout(comecarArrasto, 280);
});
function comecarArrasto() {
  const a = arrasto, r = a.el.getBoundingClientRect();
  a.ativo = true;
  a.dx = a.x - r.left; a.dy = a.y - r.top;
  a.fantasma = a.el.cloneNode(true);
  a.fantasma.classList.add('fantasma');
  a.fantasma.style.width = r.width + 'px';
  document.body.append(a.fantasma);
  a.el.classList.add('origem');
  if (a.toque) navigator.vibrate?.(25);
  moverFantasma();
  const rolar = () => {
    if (arrasto !== a) return;
    const q = $('#esteira'), b = q.getBoundingClientRect();
    if (a.x > b.right - 60) q.scrollLeft += 9; else if (a.x < b.left + 60) q.scrollLeft -= 9;
    if (a.y > innerHeight - 50) scrollBy(0, 9); else if (a.y < 110) scrollBy(0, -9);
    marcarAlvo();
    requestAnimationFrame(rolar);
  };
  requestAnimationFrame(rolar);
}
function moverFantasma() { const a = arrasto; a.fantasma.style.transform = `translate(${a.x - a.dx}px,${a.y - a.dy}px) rotate(2deg)`; }
function marcarAlvo() {
  const a = arrasto, c = document.elementFromPoint(a.x, a.y)?.closest('.coluna') || null;
  if (c === a.alvo) return;
  a.alvo?.classList.remove('alvo'); c?.classList.add('alvo'); a.alvo = c;
}
addEventListener('pointermove', e => {
  const a = arrasto;
  if (!a || e.pointerId !== a.pid) return;
  a.x = e.clientX; a.y = e.clientY;
  if (!a.ativo) {
    const longe = Math.hypot(a.x - a.x0, a.y - a.y0);
    if (a.toque) { if (longe > 10) fimArrasto(); return; }
    if (longe < 6) return;
    comecarArrasto();
  }
  moverFantasma();
});
function fimArrasto(soltar) {
  const a = arrasto;
  if (!a) return;
  clearTimeout(a.espera);
  if (a.ativo) marcarAlvo();
  arrasto = null;
  if (!a.ativo) return;
  ignorarClique = true;
  setTimeout(() => ignorarClique = false, 80);
  a.fantasma.remove(); a.el.classList.remove('origem'); a.alvo?.classList.remove('alvo');
  if (soltar && a.alvo) mudarEtapa(a.id, Number(a.alvo.dataset.etapa));
  else desenhar();
}
addEventListener('pointerup', e => { if (arrasto?.pid === e.pointerId) fimArrasto(true); });
addEventListener('pointercancel', e => { if (arrasto?.pid === e.pointerId) fimArrasto(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && arrasto) fimArrasto(); });
document.addEventListener('touchmove', e => { if (arrasto?.ativo) e.preventDefault(); }, {passive: false});
$('#esteira').addEventListener('contextmenu', e => { if (arrasto?.toque) e.preventDefault(); });
$('#esteira').addEventListener('dragstart', e => e.preventDefault());
$('#esteira').addEventListener('click', e => {
  const el = e.target.closest('.cartao');
  if (!el || ignorarClique) return;
  if (e.target.closest('.avancar')) mudarEtapa(el.dataset.id, D.pedidos.find(p => p.id === el.dataset.id).etapa + 1);
  else if (e.target.closest('.selo')) mudarPago(el.dataset.id);
  else if (e.target.closest('.lixo')) excluirPedido(el.dataset.id);
  else abrirPedido(el.dataset.id);
});

/* ---------- pedido ---------- */
let R = null; // rascunho do pedido aberto
$('#btn-novo-pedido').onclick = () => abrirPedido();
function abrirPedido(id, clienteId = '') {
  const p = D.pedidos.find(x => x.id === id);
  R = p ? {...structuredClone(p), foto: fotos.get(id) || ''} : {id: '', clienteId, itens: [{peca: '', qtd: 1, valor: 0}], prazo: 'data', data: '', etapa: 0, obs: '', foto: ''};
  $('#pedido-titulo').textContent = p ? `Pedido de ${nomeCliente(p.clienteId)}` : 'Novo pedido';
  $('#p-excluir').hidden = !p;
  $('#p-erro').textContent = '';
  listarClientes(R.clienteId);
  $('#p-etapa').innerHTML = opcoes(ETAPAS.map((t, i) => [i, t]), R.etapa);
  $('#p-data').value = R.data;
  $('#p-obs').value = R.obs;
  $(`[name=prazo][value=${['data', 'imediato', 'sem'].includes(R.prazo) ? R.prazo : 'sem'}]`).checked = true;
  $('#p-campo-data').hidden = R.prazo !== 'data';
  $(`[name=pago][value=${R.pago ? 'sim' : 'nao'}]`).checked = true;
  desenharItens(); desenharFoto();
  $('#dlg-pedido').showModal();
}
const listarClientes = atual => $('#p-cliente').innerHTML = '<option value="">Escolha o cliente</option>' + opcoes([...D.clientes].sort((a, b) => a.nome.localeCompare(b.nome)).map(c => [c.id, c.nome]), atual);
$('#p-novo-cliente').onclick = () => abrirCliente('', c => { listarClientes(c.id); });
$$('[name=prazo]').forEach(r => r.onchange = () => { R.prazo = r.value; $('#p-campo-data').hidden = r.value !== 'data'; });
function desenharItens() {
  $('#p-itens').innerHTML = R.itens.map((i, n) => `<div class="item" data-n="${n}">
    <label>Peça ou modelo<input data-c="peca" value="${esc(i.peca)}" autocomplete="off"></label>
    <label>Qtd.<input data-c="qtd" type="number" min="1" inputmode="numeric" value="${esc(i.qtd)}"></label>
    <label>Valor un.<input data-c="valor" inputmode="decimal" placeholder="0,00" value="${valorCampo(i.valor)}"></label>
    <button type="button" class="btn" aria-label="Remover peça"${R.itens.length === 1 ? ' disabled' : ''}>×</button></div>`).join('');
  $('#p-total').textContent = reais(total(R));
}
$('#p-itens').oninput = e => {
  const i = R.itens[e.target.closest('.item').dataset.n], c = e.target.dataset.c;
  i[c] = c === 'peca' ? e.target.value : c === 'qtd' ? Math.max(0, parseInt(e.target.value) || 0) : lerValor(e.target.value);
  $('#p-total').textContent = reais(total(R));
};
$('#p-itens').onclick = e => { const b = e.target.closest('button'); if (b) { R.itens.splice(b.parentElement.dataset.n, 1); desenharItens(); } };
$('#p-add-item').onclick = () => { R.itens.push({peca: '', qtd: 1, valor: 0}); desenharItens(); $('#p-itens .item:last-child input').focus(); };

function desenharFoto() {
  const ok = fotoValida(R.foto);
  $('#p-foto').innerHTML = ok ? `<img src="${esc(R.foto)}" alt="Imagem da peça">` : '<span>Nenhuma imagem</span>';
  $('#p-trocar').textContent = ok ? 'Trocar imagem' : 'Escolher imagem';
  $('#p-tirar').hidden = !ok;
}
async function usarImagem(arq) {
  if (!arq) return;
  const rascunho = R, url = URL.createObjectURL(arq);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    if (R !== rascunho) return;
    R.foto = c.toDataURL('image/jpeg', .82);
    $('#p-erro').textContent = '';
    desenharFoto();
  } catch { $('#p-erro').textContent = 'Não consegui abrir essa imagem. Use JPG ou PNG.'; }
  finally { URL.revokeObjectURL(url); }
}
$('#p-trocar').onclick = () => $('#p-arquivo').click();
$('#p-arquivo').onchange = e => { usarImagem(e.target.files[0]); e.target.value = ''; };
$('#p-tirar').onclick = () => { R.foto = ''; desenharFoto(); };
const zona = $('#dlg-pedido');
zona.addEventListener('dragover', e => { e.preventDefault(); $('#p-foto').classList.add('sobre'); });
zona.addEventListener('dragleave', () => $('#p-foto').classList.remove('sobre'));
zona.addEventListener('drop', e => { e.preventDefault(); $('#p-foto').classList.remove('sobre'); usarImagem([...e.dataTransfer.files].find(f => f.type.startsWith('image/'))); });
zona.addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); usarImagem(f); } });

$('#form-pedido').onsubmit = async e => {
  e.preventDefault();
  const itens = R.itens.map(i => ({...i, peca: i.peca.trim()})).filter(i => i.peca || i.valor);
  const clienteId = $('#p-cliente').value, data = R.prazo === 'data' ? $('#p-data').value : '';
  const erro = !clienteId ? 'Escolha o cliente ou cadastre um novo.' : !itens.length || itens.some(i => !i.peca) ? 'Escreva o nome de cada peça.' : itens.some(i => i.qtd < 1) ? 'A quantidade precisa ser pelo menos 1.' : R.prazo === 'data' && !data ? 'Escolha a data de entrega, ou marque Imediato ou Sem prazo.' : '';
  $('#p-erro').textContent = erro;
  if (erro) return;
  const etapa = Number($('#p-etapa').value), antigo = D.pedidos.find(p => p.id === R.id);
  const {foto, ...resto} = R;
  const p = {...resto, id: antigo ? R.id : novoId(), clienteId, itens, data, etapa, pago: $('[name=pago]:checked').value === 'sim', obs: $('#p-obs').value.trim(), criadoEm: R.criadoEm || new Date().toISOString(), entregueEm: etapa === ENTREGUE ? (R.entregueEm || new Date().toISOString()) : ''};
  antigo ? D.pedidos[D.pedidos.indexOf(antigo)] = p : D.pedidos.push(p);
  $('#dlg-pedido').close();
  await gravar({id: p.id, img: foto});
  if ($('#dlg-ficha').open) desenharFicha();
  avisar('Pedido salvo.');
};
async function excluirPedido(id) {
  const p = D.pedidos.find(x => x.id === id);
  if (!p || !await confirmar(`Excluir o pedido de ${nomeCliente(p.clienteId)} (${resumoItens(p)}, ${reais(total(p))})? Ele também sai do histórico do cliente e não dá para recuperar.`, 'Excluir pedido')) return;
  D.pedidos = D.pedidos.filter(x => x.id !== id);
  if ($('#dlg-pedido').open) $('#dlg-pedido').close();
  await gravar({id, img: ''});
  if ($('#dlg-ficha').open) desenharFicha();
  avisar('Pedido excluído.');
}
$('#p-excluir').onclick = () => excluirPedido(R.id);

/* ---------- clientes ---------- */
function contas(c) {
  const ps = pedidosDe(c.id), entregues = ps.filter(p => p.etapa === ENTREGUE);
  const gasto = entregues.reduce((s, p) => s + total(p), 0), meta = D.config.meta;
  const ganhos = meta > 0 ? Math.floor(gasto / meta + 1e-9) : 0;
  return {ps, entregues, gasto, aberto: ps.reduce((s, p) => s + total(p), 0) - gasto, pendentes: Math.max(0, ganhos - (c.brindes || 0)), falta: meta > 0 ? meta * (ganhos + 1) - gasto : 0, pct: meta > 0 ? (gasto / meta - ganhos) * 100 : 0};
}
const origemTxt = c => c.origem === 'Indicação' && cliente(c.indicou) ? `Indicação de ${nomeCliente(c.indicou)}` : c.origem;
const brindeTxt = k => k.pendentes ? `${plural(k.pendentes, 'brinde', 'brindes')} para entregar` : D.config.meta > 0 ? `Faltam ${reais(k.falta)} para o brinde` : 'Brinde desligado';
const barra = k => `<div class="barra"><i style="width:${k.pendentes ? 100 : Math.max(0, Math.min(100, k.pct)).toFixed(1)}%"></i></div>`;
function desenharClientes() {
  const q = semAcento($('#busca-cliente').value), n = digitos(q);
  const l = D.clientes.filter(c => !q || semAcento(c.nome).includes(q) || (n && c.tel.includes(n))).map(c => ({c, k: contas(c)})).sort((a, b) => b.k.gasto - a.k.gasto || a.c.nome.localeCompare(b.c.nome));
  $('#resumo-clientes').textContent = `${plural(D.clientes.length, 'cliente cadastrado', 'clientes cadastrados')}. Quem mais comprou aparece primeiro.`;
  $('#lista-clientes').innerHTML = l.length ? `<div class="tabela"><div class="cli titulo"><span>Cliente</span><span>Por onde chegou</span><span>Pedidos</span><span>Já gastou</span><span>Brinde</span></div>${l.map(({c, k}) => `<button class="cli" data-id="${esc(c.id)}">
    <span><b>${esc(c.nome)}</b><small>${esc(mascaraTel(c.tel) || 'Sem telefone')}</small></span><span>${esc(origemTxt(c))}</span><span>${plural(k.ps.length, 'pedido', 'pedidos')}</span><b>${reais(k.gasto)}</b><span>${barra(k)}<small class="${k.pendentes ? 'ganhou' : ''}">${brindeTxt(k)}</small></span></button>`).join('')}</div>`
    : `<p class="vazio">${q ? 'Nenhum cliente encontrado com essa busca.' : 'Nenhum cliente ainda. Cadastre o primeiro em Novo cliente.'}</p>`;
}
$('#busca-cliente').oninput = desenharClientes;
$('#lista-clientes').onclick = e => { const b = e.target.closest('[data-id]'); if (b) abrirFicha(b.dataset.id); };
$('#btn-novo-cliente').onclick = () => abrirCliente('');

let fichaId = '';
function abrirFicha(id) { fichaId = id; desenharFicha(); $('#dlg-ficha').showModal(); }
function desenharFicha() {
  const c = cliente(fichaId);
  if (!c) { $('#dlg-ficha').close(); return; }
  const k = contas(c), indicados = D.clientes.filter(x => x.origem === 'Indicação' && x.indicou === c.id);
  const zap = digitos(c.tel);
  $('#ficha').innerHTML = `<header><h2 id="ficha-titulo">${esc(c.nome)}</h2><button class="btn" data-a="fechar">Fechar</button></header>
  <div class="corpo">
    <div class="numeros"><div><b>${reais(k.gasto)}</b><span>já gastou</span></div><div><b>${k.ps.length}</b><span>${k.ps.length === 1 ? 'pedido feito' : 'pedidos feitos'}</span></div><div><b>${reais(k.aberto)}</b><span>em andamento</span></div></div>
    <div class="brinde"><b class="${k.pendentes ? 'ganhou' : ''}">${brindeTxt(k)}</b>${barra(k)}<span class="dica">Um brinde a cada ${reais(D.config.meta)} em pedidos entregues. Já recebeu ${c.brindes || 0}.</span>${k.pendentes ? '<button class="btn" data-a="brinde">Marcar brinde como entregue</button>' : ''}</div>
    <div class="dados">
      <p><span>WhatsApp:</span> ${esc(mascaraTel(c.tel) || 'não informado')}</p>
      ${c.insta ? `<p><span>Instagram:</span> ${esc(c.insta)}</p>` : ''}
      <p><span>Por onde chegou:</span> ${esc(origemTxt(c))}</p>
      ${indicados.length ? `<p><span>Já indicou:</span> ${esc(indicados.map(x => x.nome).join(', '))}</p>` : ''}
      ${c.end ? `<p><span>Endereço:</span> ${esc(c.end)}</p>` : ''}${c.obs ? `<p><span>Observações:</span> ${esc(c.obs)}</p>` : ''}
    </div>
    <div><h3>Histórico de pedidos</h3>${k.ps.length ? [...k.ps].sort((a, b) => a.criadoEm < b.criadoEm ? 1 : -1).map(p => `<button class="hist" data-p="${esc(p.id)}">${mini(p.id)}<span>${esc(resumoItens(p))}<small>Pedido em ${dataBR(isoDia(new Date(p.criadoEm)))}. ${ETAPAS[p.etapa]}. <em class="${p.pago ? 'ok' : ''}">${PAGO(p)}</em></small></span><b>${reais(total(p))}</b></button>`).join('') : '<p class="dica">Ainda não fez nenhum pedido.</p>'}</div>
  </div>
  <footer><button class="btn" data-a="editar">Editar cadastro</button>${zap.length >= 10 ? `<a class="btn" href="https://wa.me/55${zap}" target="_blank" rel="noopener">Abrir WhatsApp</a>` : ''}<button class="btn primario" data-a="pedido">Novo pedido</button></footer>`;
}
$('#ficha').onclick = async e => {
  const h = e.target.closest('[data-p]'), a = e.target.closest('[data-a]')?.dataset.a;
  if (h) abrirPedido(h.dataset.p);
  else if (a === 'fechar') $('#dlg-ficha').close();
  else if (a === 'editar') abrirCliente(fichaId, desenharFicha);
  else if (a === 'pedido') abrirPedido('', fichaId);
  else if (a === 'brinde') { const c = cliente(fichaId); c.brindes = (c.brindes || 0) + 1; await gravar(); desenharFicha(); avisar('Brinde registrado.'); }
};

let clienteAberto = '', aoSalvarCliente = null;
function abrirCliente(id, depois) {
  const c = cliente(id) || {nome: '', tel: '', insta: '', origem: 'Instagram', indicou: '', end: '', obs: ''};
  clienteAberto = id; aoSalvarCliente = depois;
  $('#cliente-titulo').textContent = id ? 'Editar cliente' : 'Novo cliente';
  $('#c-excluir').hidden = !id;
  $('#c-erro').textContent = '';
  for (const k of ['nome', 'insta', 'end', 'obs']) $('#c-' + k).value = c[k] || '';
  $('#c-tel').value = mascaraTel(c.tel);
  $('#c-origem').innerHTML = opcoes(ORIGENS, c.origem);
  $('#c-indicou').innerHTML = '<option value="">Escolha o cliente</option>' + opcoes(D.clientes.filter(x => x.id !== id).map(x => [x.id, x.nome]), c.indicou);
  $('#c-campo-indicou').hidden = c.origem !== 'Indicação';
  $('#dlg-cliente').showModal();
}
$('#c-tel').oninput = e => e.target.value = mascaraTel(e.target.value);
$('#c-origem').onchange = e => $('#c-campo-indicou').hidden = e.target.value !== 'Indicação';
$('#form-cliente').onsubmit = async e => {
  e.preventDefault();
  const nome = $('#c-nome').value.trim(), origem = $('#c-origem').value;
  if (!nome) { $('#c-erro').textContent = 'Escreva o nome do cliente.'; $('#c-nome').focus(); return; }
  const dados = {nome, tel: digitos($('#c-tel').value), insta: $('#c-insta').value.trim(), origem, indicou: origem === 'Indicação' ? $('#c-indicou').value : '', end: $('#c-end').value.trim(), obs: $('#c-obs').value.trim()};
  let c = cliente(clienteAberto);
  if (c) Object.assign(c, dados);
  else D.clientes.push(c = {id: novoId(), brindes: 0, criadoEm: new Date().toISOString(), ...dados});
  $('#dlg-cliente').close();
  await gravar();
  aoSalvarCliente?.(c);
  avisar('Cliente salvo.');
};
$('#c-excluir').onclick = async () => {
  if (pedidosDe(clienteAberto).length) { $('#c-erro').textContent = 'Este cliente tem pedidos no histórico. Exclua os pedidos antes.'; return; }
  if (!await confirmar(`Excluir o cadastro de ${nomeCliente(clienteAberto)}? Não dá para recuperar.`, 'Excluir cliente')) return;
  D.clientes = D.clientes.filter(c => c.id !== clienteAberto);
  D.clientes.forEach(c => { if (c.indicou === clienteAberto) c.indicou = ''; });
  $('#dlg-cliente').close(); if ($('#dlg-ficha').open) $('#dlg-ficha').close();
  await gravar();
  avisar('Cliente excluído.');
};

/* ---------- filamentos ---------- */
const corValida = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#888888';
// Vida do rolo: sai da quantidade em gramas, então descontar o uso também muda a vida
const VIDAS = [['inicio', 'Início', 1000], ['meio', 'Meio', 500], ['fim', 'Fim', 150]];
const vidaDe = g => g <= 0 ? '' : g <= 250 ? 'fim' : g <= 650 ? 'meio' : 'inicio';
const pesoDaVida = (v, minimo) => v === 'fim' ? Math.min(150, minimo || 150) : VIDAS.find(x => x[0] === v)[2];
const NOME_VIDA = {'': 'Acabou', fim: 'Fim de vida', meio: 'Meia vida', inicio: 'Início de vida'};
const ORDEM_VIDA = ['', 'fim', 'meio', 'inicio'];
const gramas = f => `${f.aprox && f.peso > 0 ? 'Cerca de ' : ''}${Number(f.peso) || 0} g`;
function rolo(f) { // planeta na cor do filamento; o anel de energia mostra quanto resta
  const id = 'pl' + esc(f.id), pct = Math.min(1, f.peso / 1000), v = 2 * Math.PI * 45, n = nivel(f);
  const anel = `<g transform="rotate(-90 50 50)" fill="none" stroke-width="5"><circle cx="50" cy="50" r="45" stroke="#26326C"/><circle cx="50" cy="50" r="45" stroke="${['#FF8591', '#FFCB66', '#48DDFF', '#66E3AE'][ORDEM_VIDA.indexOf(vidaDe(f.peso))]}" stroke-dasharray="${pct * v} ${v}"/></g>`;
  if (!n) return `<svg viewBox="0 0 100 100" aria-hidden="true">${anel}<g fill="#4A5792"><path d="M48 24A26 26 0 0 0 25 46L40 52 46 40Z"/><path d="M55 23A27 27 0 0 1 76 44L62 47 54 37Z"/><path d="M24 53A27 27 0 0 0 44 76L47 62 38 56Z"/><path d="M77 52A27 27 0 0 1 53 77L55 60 66 53Z"/><circle cx="51" cy="50" r="3"/><circle cx="45" cy="57" r="1.500"/><circle cx="60" cy="52" r="1.500"/></g></svg>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="50" cy="50" r="36"/></clipPath><radialGradient id="${id}s" cx=".3" cy=".28" r=".8"><stop stop-color="#fff" stop-opacity=".35"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#02040F" stop-opacity="0"/><stop offset="1" stop-color="#02040F" stop-opacity=".8"/></radialGradient></defs>${anel}<g clip-path="url(#${id})"><rect width="100" height="100" fill="${corValida(f.cor)}"/><path d="M10 34Q50 26 90 40V46Q50 34 10 42ZM10 60Q50 53 90 66V70Q50 60 10 65Z" fill="#7F8BB8" opacity=".35"/><circle cx="50" cy="50" r="36" fill="url(#${id}s)"/></g></svg>`;
}
function desenharFilamentos() {
  const faltam = D.filamentos.filter(f => nivel(f) < 2 && !f.comprado);
  $('#resumo-filamentos').textContent = faltam.length > 4 ? `${faltam.length} filamentos para comprar. Eles aparecem primeiro na lista.` : faltam.length ? `Para comprar: ${faltam.map(f => `${f.nome} (${f.material})`).join(', ')}.` : D.filamentos.length ? 'Nada para comprar agora.' : '';
  $('#lista-filamentos').innerHTML = D.filamentos.length ? `<div class="rolos">${[...D.filamentos].sort((a, b) => ORDEM_VIDA.indexOf(vidaDe(a.peso)) - ORDEM_VIDA.indexOf(vidaDe(b.peso)) || a.nome.localeCompare(b.nome)).map(f => {
    const n = nivel(f), vida = vidaDe(f.peso);
    return `<article class="rolo" data-id="${esc(f.id)}">
      <div class="cima">${rolo(f)}<div><b class="prazo ${{'': 'ruim', fim: 'perto', meio: 'meia', inicio: 'ok'}[vida]}">${NOME_VIDA[vida]}</b><h3>${esc(f.nome)}</h3><small>${esc([f.material, f.marca].filter(Boolean).join(', '))}</small><strong>${gramas(f)}</strong><small>Avisa abaixo de ${Number(f.minimo) || 0} g</small></div></div>
      <div class="vida" role="group" aria-label="Vida do filamento ${esc(f.nome)}">${VIDAS.map(([v, t]) => `<button class="v-${v}" data-a="vida" data-v="${v}" aria-pressed="${v === vida}">${t}</button>`).join('')}</div>
      ${n < 2 ? `<label class="marcar"><input type="checkbox"${f.comprado ? ' checked' : ''}>Já comprei, está a caminho</label>` : ''}
      <form><input type="number" min="1" inputmode="numeric" placeholder="Usei (g)" aria-label="Gramas usadas de ${esc(f.nome)}"><button class="btn">Descontar</button></form>
      <div class="linha"><button class="btn" data-a="chegou">Chegou 1 kg</button><button class="btn" data-a="editar">Editar</button></div></article>`;
  }).join('')}</div>` : '<p class="vazio">Nenhum filamento cadastrado. Comece pelos rolos que você tem agora.</p>';
}
const filamentoDe = e => D.filamentos.find(f => f.id === e.target.closest('.rolo')?.dataset.id);
function mudarPeso(f, novo, msg) {
  const antes = {peso: f.peso, comprado: f.comprado, aprox: !!f.aprox}, id = f.id;
  f.peso = Math.max(0, novo);
  if (novo > antes.peso) f.comprado = false;
  gravar();
  avisar(msg, () => { const x = D.filamentos.find(y => y.id === id); if (x) { Object.assign(x, antes); gravar(); } });
}
$('#lista-filamentos').addEventListener('submit', e => {
  e.preventDefault();
  const f = filamentoDe(e), g = parseInt(e.target.querySelector('input').value);
  if (g > 0) mudarPeso(f, f.peso - g, `${f.nome}: menos ${g} g`);
});
$('#lista-filamentos').addEventListener('change', e => { if (e.target.type === 'checkbox') { filamentoDe(e).comprado = e.target.checked; gravar(); } });
$('#lista-filamentos').addEventListener('click', e => {
  const a = e.target.closest('[data-a]')?.dataset.a, f = a && filamentoDe(e);
  if (a === 'chegou') mudarPeso(f, f.peso + 1000, `${f.nome}: mais 1 kg`);
  if (a === 'editar') abrirFilamento(f);
  if (a === 'vida') {
    const v = e.target.closest('[data-v]').dataset.v;
    if (v === vidaDe(f.peso)) return;
    mudarPeso(f, pesoDaVida(v, f.minimo), `${f.nome}: ${NOME_VIDA[v].toLowerCase()}`);
    f.aprox = true; gravar();
  }
});
let filamentoAberto = null, pesoAprox = false;
const marcarVida = () => $$('[name=f-vida]').forEach(r => r.checked = r.value === vidaDe(parseInt($('#f-peso').value) || 0));
$$('[name=f-vida]').forEach(r => r.onchange = () => { $('#f-peso').value = pesoDaVida(r.value, parseInt($('#f-minimo').value)); pesoAprox = true; });
$('#f-peso').oninput = () => { pesoAprox = false; marcarVida(); };
$('#btn-novo-filamento').onclick = () => abrirFilamento();
function abrirFilamento(f) {
  filamentoAberto = f?.id || '';
  const v = f || {nome: '', cor: '#2A62F5', material: 'PLA', marca: '', peso: 1000, minimo: 200};
  $('#filamento-titulo').textContent = f ? 'Editar filamento' : 'Novo filamento';
  $('#f-excluir').hidden = !f;
  $('#f-erro').textContent = '';
  $('#f-material').innerHTML = opcoes(MATERIAIS, v.material);
  for (const k of ['nome', 'marca', 'peso', 'minimo']) $('#f-' + k).value = v[k];
  $('#f-cor').value = corValida(v.cor);
  pesoAprox = !!v.aprox; marcarVida();
  $('#dlg-filamento').showModal();
}
$('#form-filamento').onsubmit = async e => {
  e.preventDefault();
  const nome = $('#f-nome').value.trim();
  if (!nome) { $('#f-erro').textContent = 'Escreva o nome da cor.'; return; }
  const n = s => Math.max(0, parseInt($(s).value) || 0);
  const dados = {nome, cor: $('#f-cor').value, material: $('#f-material').value, marca: $('#f-marca').value.trim(), peso: n('#f-peso'), minimo: n('#f-minimo'), aprox: pesoAprox};
  const f = D.filamentos.find(x => x.id === filamentoAberto);
  f ? Object.assign(f, dados) : D.filamentos.push({id: novoId(), comprado: false, ...dados});
  $('#dlg-filamento').close();
  await gravar();
  avisar('Filamento salvo.');
};
$('#f-excluir').onclick = async () => {
  if (!await confirmar('Excluir este filamento do controle?', 'Excluir filamento')) return;
  D.filamentos = D.filamentos.filter(f => f.id !== filamentoAberto);
  $('#dlg-filamento').close();
  gravar();
};

/* ---------- perfil ----------
   Fica dentro de config, que já vai para a planilha. A foto é pequena (256 px) e viaja junto. */
const LOGO = 'img/logo-tsl3d.png', LIMITE_FOTO = 30000; // uma célula da planilha aceita até 50 mil letras
const perfil = () => D.config.perfil || {};
const fotoPerfil = f => /^data:image\/jpeg;base64,/.test(f || '') ? f : LOGO;
let fotoNova = '';
function desenharPerfil() {
  const p = perfil(), src = fotoPerfil(p.foto);
  $$('.foto-perfil').forEach(i => { if (i.getAttribute('src') !== src) i.src = src; });
  $('#m-nome').textContent = p.nome || 'TSL3D';
  $('#m-funcao').textContent = p.funcao || 'Impressão 3D';
}
const menu = $('#menu-perfil');
menu.addEventListener('beforetoggle', e => {
  if (e.newState !== 'open') return;
  const r = $('#btn-perfil').getBoundingClientRect();
  menu.style.left = r.left + 'px'; menu.style.top = r.bottom + 8 + 'px';
});
function mostrarFotoNova() {
  $('#pf-foto').src = fotoPerfil(fotoNova);
  $('#pf-tirar').hidden = !fotoNova;
}
function abrirPerfil() {
  const p = perfil();
  menu.hidePopover();
  fotoNova = p.foto || '';
  $('#pf-nome').value = p.nome || ''; $('#pf-funcao').value = p.funcao || ''; $('#pf-tel').value = mascaraTel(p.tel);
  $('#pf-erro').textContent = '';
  mostrarFotoNova();
  $('#dlg-perfil').showModal();
}
$('#btn-editar-perfil').onclick = abrirPerfil;
$('#btn-foto-perfil').onclick = () => { abrirPerfil(); $('#pf-arquivo').click(); };
$('#pf-trocar').onclick = () => $('#pf-arquivo').click();
$('#pf-tirar').onclick = () => { fotoNova = ''; mostrarFotoNova(); };
$('#pf-tel').oninput = e => e.target.value = mascaraTel(e.target.value);
$('#pf-arquivo').onchange = async e => {
  const arq = e.target.files[0];
  e.target.value = '';
  if (!arq) return;
  const url = URL.createObjectURL(arq);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight, lado = Math.min(w, h), c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
    x.drawImage(img, (w - lado) / 2, (h - lado) / 3, lado, lado, 0, 0, 256, 256); // em foto em pé, puxa para cima, onde fica o rosto
    let q = .85, f;
    do { f = c.toDataURL('image/jpeg', q); q -= .1; } while (f.length > LIMITE_FOTO && q > .1);
    if (f.length > LIMITE_FOTO) throw new Error('grande');
    fotoNova = f;
    $('#pf-erro').textContent = '';
    mostrarFotoNova();
  } catch { $('#pf-erro').textContent = 'Não consegui usar essa imagem. Tente outra, em JPG ou PNG.'; }
  finally { URL.revokeObjectURL(url); }
};
$('#form-perfil').onsubmit = async e => {
  e.preventDefault();
  D.config = {...D.config, perfil: {nome: $('#pf-nome').value.trim(), funcao: $('#pf-funcao').value.trim(), tel: digitos($('#pf-tel').value), foto: fotoNova}};
  $('#dlg-perfil').close();
  await gravar();
  avisar('Perfil salvo.');
};
$('#btn-sair').onclick = async () => {
  menu.hidePopover();
  if (NUVEM && (pendencias().length || S.fotos.length) && !await confirmar('Algumas mudanças ainda não chegaram à planilha. Elas ficam guardadas neste aparelho e são enviadas quando você entrar de novo aqui.', 'Sair assim mesmo')) return;
  sessionStorage.removeItem('tsl3d-entrou');
  location.reload();
};

/* ---------- ajustes ---------- */
$('#btn-ajustes').onclick = () => {
  $('#a-dias').value = D.config.dias;
  $('#a-meta').value = valorCampo(D.config.meta);
  mostrarPermissao();
  $('#dlg-ajustes').showModal();
};
$('#a-dias').onchange = e => { D.config.dias = Math.max(0, parseInt(e.target.value) || 0); gravar(); };
$('#a-meta').onchange = e => { D.config.meta = lerValor(e.target.value); gravar(); };
function mostrarPermissao() {
  const p = 'Notification' in window ? Notification.permission : 'denied';
  $('#a-notificar').hidden = p !== 'default';
  $('#a-notificar-txt').textContent = p === 'granted' ? 'Avisos no navegador ativados. Eles aparecem enquanto esta página estiver aberta.' : p === 'denied' ? 'Este navegador está com as notificações bloqueadas. O contador de Avisos no topo continua funcionando.' : 'O aviso aparece na tela enquanto esta página estiver aberta.';
}
$('#a-notificar').onclick = async () => { await Notification.requestPermission(); mostrarPermissao(); notificar(true); };
$('#a-baixar').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({app: 'tsl3d-pedidos', dados: D, fotos: [...fotos]})], {type: 'application/json'}));
  Object.assign(document.createElement('a'), {href: url, download: `tsl3d-pedidos-${hoje()}.json`}).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};
$('#a-restaurar').onclick = () => $('#a-arquivo').click();
$('#a-arquivo').onchange = async e => {
  const arq = e.target.files[0];
  e.target.value = '';
  if (!arq) return;
  try {
    const j = JSON.parse(await arq.text()), d = j.dados;
    if (j.app !== 'tsl3d-pedidos' || !['clientes', 'pedidos', 'filamentos'].every(k => Array.isArray(d[k])) || !Array.isArray(j.fotos)) throw new Error('formato');
    if (!await confirmar(`Trocar tudo o que está aqui pela cópia, com ${plural(d.clientes.length, 'cliente', 'clientes')} e ${plural(d.pedidos.length, 'pedido', 'pedidos')}?`, 'Trocar pela cópia')) return;
    const nova = {...vazio(), ...d};
    nova.config = {perfil: D.config.perfil, ...nova.config}; // cópia antiga, sem perfil, não apaga o atual
    await trocarTudo(nova, j.fotos);
    $('#dlg-ajustes').close();
    avisar('Cópia restaurada.');
  } catch (erro) { console.error(erro); avisar('Esse arquivo não é uma cópia válida do TSL3D Pedidos.'); }
};
$('#btn-limpar-exemplos').onclick = async () => {
  if (!await confirmar('Apagar tudo o que está na página, inclusive o que você cadastrou durante o teste, e começar do zero?', 'Apagar e começar')) return;
  const novo = vazio();
  novo.config.perfil = D.config.perfil;
  await trocarTudo(novo, []);
  avisar('Pronto. Cadastre seu primeiro cliente.');
};

if (sessionStorage.getItem('tsl3d-entrou')) abrirApp();
})();
