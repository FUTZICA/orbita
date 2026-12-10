/* Órbita — o jornal do mundo cripto.
   Preços: lista, gráficos de 7 dias e capitalização vêm da CoinGecko; o preço ao vivo,
   a cada segundo, vem da Binance. Notícias: dados/noticias.json, que o robô do Órbita
   atualiza no GitHub a cada 30 minutos. Alertas e preferências ficam só neste navegador. */
'use strict';
(() => {
  const CG = 'https://api.coingecko.com/api/v3';
  const WS_BASES = ['wss://data-stream.binance.vision/stream?streams=', 'wss://stream.binance.com:9443/stream?streams='];
  const NOTICIAS_URL = 'dados/noticias.json';
  const VISOES = { noticias: 'Notícias', precos: 'Preços ao vivo', movimentos: 'Por que subiu ou caiu', lancamentos: 'Lançamentos', politica: 'Política' };
  const TEMA_NOME = { movimentos: 'Por que subiu ou caiu', lancamentos: 'Lançamentos', politica: 'Política' };
  const FILTROS = [['todas', 'Todas'], ['top', 'Principais'], ['estaveis', 'Estáveis'], ['memes', 'Memes'], ['alta', 'Em alta'], ['queda', 'Em queda'], ['alertas', 'Com alerta']];
  const ESTAVEIS = new Set(['tether', 'usd-coin', 'dai', 'ethena-usde', 'usds', 'first-digital-usd', 'paypal-usd', 'true-usd', 'frax', 'usd1-wlfi', 'ripple-usd', 'global-dollar', 'binance-usd', 'gemini-dollar', 'paxos-standard', 'usdd', 'susds', 'ethena-staked-usde', 'falcon-finance', 'blackrock-usd-institutional-digital-liquidity-fund', 'euro-coin', 'stasis-eurs', 'brz', 'resolv-usr', 'usual-usd', 'agora-dollar', 'usdtb', 'sky-dollar']);
  const MEMES = new Set(['dogecoin', 'shiba-inu', 'pepe', 'official-trump', 'bonk', 'dogwifcoin', 'floki', 'spx6900', 'pudgy-penguins', 'fartcoin', 'brett', 'mog-coin', 'popcat', 'book-of-meme', 'memecore', 'turbo', 'cat-in-a-dogs-world', 'peanut-the-squirrel', 'neiro-3', 'dog-go-to-the-moon-rune', 'baby-doge-coin', 'myro', 'ponke', 'gigachad-2', 'moo-deng', 'toshi', 'mew', 'useless-3', 'pump-fun', 'troll-2', 'kekius-maximus', 'apu-apustaja']);
  const DERIVADO_NOME = /\b(wrapped|staked|bridged|restaked)\b/i;
  const DERIVADO_ID = new Set(['weth', 'wbnb', 'wrapped-solana', 'binance-bitcoin', 'tbtc', 'lombard-staked-btc', 'solv-btc', 'coinbase-wrapped-btc', 'rocket-pool-eth', 'mantle-staked-ether', 'ether-fi-staked-eth', 'jito-staked-sol', 'jupiter-staked-sol', 'binance-staked-sol', 'kelp-dao-restaked-eth', 'renzo-restaked-eth', 'wrapped-eeth', 'wrapped-steth', 'staked-ether', 'wrapped-bitcoin', 'wrapped-beacon-eth', 'l2-standard-bridged-weth-base', 'fbtc', 'kinetiq-staked-hype', 'stakewise-v3-oseth', 'meth-protocol']);
  const COMUNS = new Set(['sol', 'ton', 'one', 'dot', 'link', 'gas', 'pol', 'ray', 'ena', 'sei', 'tia', 'neo', 'for', 'cat', 'dog', 'pump', 'sun', 'key', 'ace', 'ant', 'bit', 'hype', 'move', 'wal', 'trump']);
  // Usada só se a CoinGecko não responder: aí o preço chega pela Binance.
  const RESERVA = [['bitcoin', 'btc', 'Bitcoin'], ['ethereum', 'eth', 'Ethereum'], ['ripple', 'xrp', 'XRP'], ['binancecoin', 'bnb', 'BNB'], ['solana', 'sol', 'Solana'], ['dogecoin', 'doge', 'Dogecoin'], ['cardano', 'ada', 'Cardano'], ['tron', 'trx', 'TRON'], ['chainlink', 'link', 'Chainlink'], ['avalanche-2', 'avax', 'Avalanche'], ['sui', 'sui', 'Sui'], ['stellar', 'xlm', 'Stellar'], ['litecoin', 'ltc', 'Litecoin'], ['the-open-network', 'ton', 'Toncoin'], ['shiba-inu', 'shib', 'Shiba Inu'], ['polkadot', 'dot', 'Polkadot'], ['pepe', 'pepe', 'Pepe'], ['bonk', 'bonk', 'Bonk']];
  const SINO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';

  const guardar = {
    ler(k, padrao) { try { const v = localStorage.getItem('orbita:' + k); return v === null ? padrao : JSON.parse(v); } catch { return padrao; } },
    gravar(k, v) { try { localStorage.setItem('orbita:' + k, JSON.stringify(v)); } catch { /* sem espaço ou bloqueado */ } },
  };

  const E = {
    moeda: guardar.ler('moeda', 'usd') === 'brl' ? 'brl' : 'usd',
    brl: Number(guardar.ler('brl', 0)) || 0,
    mercado: [], porId: new Map(), porPar: new Map(), vivo: new Map(),
    global: null, dados: null,
    visao: '', filtro: 'todas', busca: '', regiao: 'todas',
    sel: guardar.ler('sel', 'bitcoin'),
    alertas: (guardar.ler('alertas', []) || []).filter((a) => a && a.id && a.alvo > 0),
    limite: { noticias: 12, movimentos: 20, lancamentos: 20, politica: 20 },
    wsOk: false, erroMercado: false, erroNoticias: false, letreiroIds: '', alertaId: null,
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---------- Formatação ----------
  const nf = (v, min, max = min) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max });
  const casas = (v) => { const a = Math.abs(v); return a >= 1 ? 2 : a >= 0.01 ? 4 : a >= 0.0001 ? 6 : 8; };
  const brlAtivo = () => E.moeda === 'brl' && E.brl > 0;
  const conv = (usd) => (brlAtivo() ? usd * E.brl : usd);
  const sim = () => (brlAtivo() ? 'R$' : 'US$');
  const ok = (v) => v != null && Number.isFinite(v);

  function fmtPreco(usd, simbolo = true) {
    if (!ok(usd)) return '—';
    const v = conv(usd);
    const s = nf(v, casas(v));
    return simbolo ? sim() + ' ' + s : s;
  }
  function fmtCompacto(usd) {
    if (!ok(usd)) return '—';
    const v = conv(usd);
    const a = Math.abs(v);
    const [n, suf] = a >= 1e12 ? [v / 1e12, ' tri'] : a >= 1e9 ? [v / 1e9, ' bi'] : a >= 1e6 ? [v / 1e6, ' mi'] : a >= 1e3 ? [v / 1e3, ' mil'] : [v, ''];
    const an = Math.abs(n);
    return sim() + ' ' + nf(n, an >= 100 ? 0 : an >= 10 ? 1 : 2) + suf;
  }
  const fmtPct = (v) => (ok(v) ? (v > 0.005 ? '+' : v < -0.005 ? '−' : '') + nf(Math.abs(v), 2) + '%' : '—');
  const setaPct = (v) => (ok(v) ? (v > 0.005 ? '▲' : v < -0.005 ? '▼' : '') + nf(Math.abs(v), 2) + '%' : '—');
  const classe = (v) => (!ok(v) ? 'neutro' : v > 0.005 ? 'sobe' : v < -0.005 ? 'desce' : 'neutro');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normalizar = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const capitalizar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function linkSeguro(u) {
    try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? esc(x.href) : '#'; } catch { return '#'; }
  }
  function cortar(s, n) {
    s = String(s || '');
    if (s.length <= n) return s;
    const c = s.slice(0, n);
    const i = c.lastIndexOf(' ');
    return (i > n * 0.6 ? c.slice(0, i) : c).replace(/[\s,.;:–-]+$/, '') + '…';
  }
  function haQuanto(iso) {
    const s = (Date.now() - Date.parse(iso)) / 1000;
    if (!Number.isFinite(s)) return '';
    if (s < 90) return 'agora';
    if (s < 3600) return 'há ' + Math.round(s / 60) + ' min';
    if (s < 86400) return 'há ' + Math.floor(s / 3600) + ' h';
    const d = Math.floor(s / 86400);
    return d === 1 ? 'ontem' : 'há ' + d + ' dias';
  }
  const tempo = (iso) => `<time datetime="${esc(iso)}" data-rel>${haQuanto(iso)}</time>`;
  const dataCurta = (iso) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const horaCurta = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const linkExterno = (n, conteudo) => `<a href="${linkSeguro(n.link)}" target="_blank" rel="noopener noreferrer">${conteudo}</a>`;

  // ---------- Moedas ----------
  const ehEstavel = (c) => ESTAVEIS.has(c.id) || (/usd|eur|brl/i.test(c.symbol || '') && ok(c.current_price) && Math.abs(c.current_price - 1) < 0.03 && Math.abs(c.price_change_percentage_24h || 0) < 1.5);
  const ehDerivado = (c) => DERIVADO_ID.has(c.id) || DERIVADO_NOME.test(c.name || '');
  const listaLimpa = () => E.mercado.filter((c) => !ehDerivado(c));
  const semEstaveis = () => listaLimpa().filter((c) => !ehEstavel(c));
  function precoDe(c) {
    const v = E.vivo.get(c.id);
    return v && Date.now() - v.t < 120000 ? v.p : c.current_price;
  }
  function varDe(c) {
    const v = E.vivo.get(c.id);
    if (v && ok(v.ch) && Date.now() - v.t < 120000) return v.ch;
    return ok(c.price_change_percentage_24h_in_currency) ? c.price_change_percentage_24h_in_currency : c.price_change_percentage_24h;
  }
  function imgMoeda(c, tam = 28) {
    if (c.image && /^https:\/\//.test(c.image)) return `<img src="${esc(c.image)}" alt="" width="${tam}" height="${tam}" loading="lazy">`;
    return `<span class="selo-mini" aria-hidden="true">${esc((c.symbol || '?').charAt(0).toUpperCase())}</span>`;
  }

  // ---------- Rede ----------
  async function pegarJSON(url, ms = 20000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status + ' em ' + url.split('?')[0]);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  async function carregarMercado() {
    try {
      const lista = await pegarJSON(`${CG}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h,7d`);
      if (!Array.isArray(lista) || !lista.length) throw new Error('lista de moedas vazia');
      E.mercado = lista.filter((c) => c && c.id && c.symbol);
      E.erroMercado = false;
    } catch (e) {
      E.erroMercado = true;
      if (!E.mercado.length) {
        E.mercado = RESERVA.map(([id, symbol, name], i) => ({ id, symbol, name, image: '', current_price: null, market_cap_rank: i + 1, reserva: true }));
      }
      throw e;
    } finally {
      E.porId = new Map(E.mercado.map((c) => [c.id, c]));
      montarPares();
    }
  }
  async function carregarGlobal() {
    const g = await pegarJSON(`${CG}/global`);
    if (!g || !g.data) throw new Error('dados globais vazios');
    E.global = g.data;
  }
  async function carregarCambio() {
    const r = await pegarJSON(`${CG}/exchange_rates`);
    const brl = r?.rates?.brl?.value;
    const usd = r?.rates?.usd?.value;
    if (!(brl > 0 && usd > 0)) throw new Error('cotação do real indisponível');
    E.brl = brl / usd;
    guardar.gravar('brl', E.brl);
  }
  async function carregarNoticias() {
    try {
      const d = await pegarJSON(NOTICIAS_URL + '?t=' + Math.floor(Date.now() / 60000));
      if (!d || !Array.isArray(d.noticias)) throw new Error('arquivo de notícias inválido');
      d.noticias = d.noticias.filter((n) => n && n.titulo && n.link).map((n) => ({ ...n, temas: n.temas || [], moedas: n.moedas || [] }));
      E.dados = d;
      E.erroNoticias = false;
    } catch (e) {
      E.erroNoticias = true;
      throw e;
    }
  }

  // ---------- Binance ao vivo ----------
  let ws = null;
  let wsTentativas = 0;
  let wsTimer = null;
  const pendentes = new Set();
  let pinturaMarcada = false;

  function montarPares() {
    const pares = new Map();
    for (const c of E.mercado) {
      if (pares.size >= 60) break;
      if (ehEstavel(c) || ehDerivado(c)) continue;
      const par = String(c.symbol).toUpperCase() + 'USDT';
      if (/^[A-Z0-9]+$/.test(par) && !pares.has(par)) pares.set(par, c.id);
    }
    const antes = [...E.porPar.keys()].join();
    E.porPar = pares;
    if ([...pares.keys()].join() !== antes) conectarWS();
  }

  function conectarWS() {
    clearTimeout(wsTimer);
    if (ws) { ws.onclose = null; try { ws.close(); } catch { /* já fechado */ } ws = null; }
    const pares = [...E.porPar.keys()];
    if (!pares.length || !('WebSocket' in window)) return;
    const url = WS_BASES[wsTentativas % WS_BASES.length] + pares.map((p) => p.toLowerCase() + '@miniTicker').join('/');
    try { ws = new WebSocket(url); } catch { agendarWS(); return; }
    ws.onopen = () => { E.wsOk = true; wsTentativas = 0; pintarStatus(); };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      const d = m && (m.data || m);
      if (!d || !d.s) return;
      const id = E.porPar.get(d.s);
      const c = id && E.porId.get(id);
      if (!c) return;
      const p = Number(d.c);
      const o = Number(d.o);
      if (!(p > 0)) return;
      // Se a Binance mostrar um preço muito diferente da CoinGecko, é outra moeda com o mesmo símbolo.
      if (ok(c.current_price) && c.current_price > 0 && Math.abs(p / c.current_price - 1) > 0.2) { E.porPar.delete(d.s); return; }
      const antes = E.vivo.get(id);
      E.vivo.set(id, { p, ch: o > 0 ? ((p - o) / o) * 100 : null, t: Date.now(), dir: antes ? Math.sign(p - antes.p) : 0 });
      pendentes.add(id);
      if (!pinturaMarcada) { pinturaMarcada = true; setTimeout(pintarVivo, 600); }
      // Confere o alerta na hora, mesmo com o app minimizado (o Chrome atrasa os relógios das janelas escondidas).
      if (E.alertas.some((al) => al.id === id)) verificarAlertas([id]);
    };
    ws.onclose = () => { E.wsOk = false; wsTentativas++; pintarStatus(); agendarWS(); };
    ws.onerror = () => { /* o onclose cuida de reconectar */ };
  }
  function agendarWS() {
    clearTimeout(wsTimer);
    wsTimer = setTimeout(conectarWS, Math.min(30000, 2000 * (wsTentativas + 1)));
  }

  function pintarVivo() {
    pinturaMarcada = false;
    const ids = [...pendentes];
    pendentes.clear();
    for (const id of ids) {
      const c = E.porId.get(id);
      if (!c) continue;
      const dir = E.vivo.get(id)?.dir || 0;
      $$(`[data-vivo="${CSS.escape(id)}"]`).forEach((el) => atualizarCampo(el, c, dir));
    }
    verificarAlertas(ids);
  }
  function trocarClasse(el, v) {
    el.classList.remove('sobe', 'desce', 'neutro');
    el.classList.add(classe(v));
  }
  function atualizarCampo(el, c, dir) {
    const p = precoDe(c);
    const v = varDe(c);
    switch (el.dataset.campo) {
      case 'preco': el.textContent = fmtPreco(p); break;
      case 'preco-curto': el.textContent = fmtPreco(p, false); break;
      case 'var': el.textContent = fmtPct(v); trocarClasse(el, v); break;
      case 'var-seta': el.textContent = setaPct(v); trocarClasse(el, v); break;
      case 'chip': el.textContent = `${String(c.symbol).toUpperCase()} ${fmtPreco(p, false)} ${setaPct(v)}`; break;
      default: break;
    }
    if (dir && 'pisca' in el.dataset) piscar(el, dir);
  }
  function piscar(el, dir) {
    const cl = dir > 0 ? 'pisca-sobe' : 'pisca-desce';
    el.classList.remove('pisca-sobe', 'pisca-desce');
    void el.offsetWidth;
    el.classList.add(cl);
    clearTimeout(el._pisca);
    el._pisca = setTimeout(() => el.classList.remove(cl), 650);
  }
  function repintarCampos() {
    $$('[data-vivo]').forEach((el) => { const c = E.porId.get(el.dataset.vivo); if (c) atualizarCampo(el, c, 0); });
  }

  // ---------- Gráficos ----------
  function escala(mn, mx, alvo = 4) {
    const bruto = (mx - mn) / alvo;
    const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    const r = bruto / mag;
    const passo = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
    const t = [];
    for (let v = Math.floor(mn / passo) * passo; v <= Math.ceil(mx / passo) * passo + passo * 1e-6; v += passo) t.push(Number(v.toPrecision(12)));
    return t.length >= 2 ? t : [mn, mx];
  }
  function rotuloEixo(v, dec = 2) {
    const a = Math.abs(v);
    if (a >= 1e9) return nf(v / 1e9, 1) + ' bi';
    if (a >= 1e6) return nf(v / 1e6, a >= 1e8 ? 0 : 1) + ' mi';
    if (a >= 1e4) return nf(v / 1e3, a >= 1e5 || v % 1000 === 0 ? 0 : 1) + ' mil';
    if (a >= 100) return nf(v, 0);
    return nf(v, Math.min(8, Math.max(2, dec)));
  }
  function graficoSVG(serieUsd) {
    const usd = serieUsd.filter((v) => ok(v) && v > 0);
    const n = usd.length;
    if (n < 2) return '';
    const vals = usd.map(conv);
    const estreito = window.innerWidth < 700;
    const W = estreito ? 380 : 640, H = estreito ? 250 : 270, padL = estreito ? 54 : 66, padR = 12, padT = 30, padB = 30;
    let mn = Math.min(...vals);
    let mx = Math.max(...vals);
    const meio = (mn + mx) / 2;
    if (mx - mn < meio * 0.01) { mn = meio * 0.995; mx = meio * 1.005; }
    const ticks = escala(mn, mx, 4);
    const lo = ticks[0];
    const hi = ticks[ticks.length - 1];
    const X = (i) => padL + (i * (W - padL - padR)) / (n - 1);
    const Y = (v) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
    const pts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
    const grade = ticks.map((t) => `<line x1="${padL}" x2="${W - padR}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/>`).join('');
    const decEixo = Math.max(0, Math.ceil(-Math.log10(ticks[1] - ticks[0])));
    const eixo = ticks.map((t) => `<text x="${padL - 8}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end">${esc(rotuloEixo(t, decEixo))}</text>`).join('');
    const agora = Date.now();
    let dias = '';
    for (let k = estreito ? 2 : 1; k <= 6; k += estreito ? 2 : 1) {
      const i = n - 1 - k * 24;
      if (i < 2) break;
      dias += `<text x="${X(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${dataCurta(new Date(agora - (n - 1 - i) * 3600e3).toISOString())}</text>`;
    }
    dias += `<text x="${W - padR}" y="${H - 8}" text-anchor="end">agora</text>`;
    const iMax = vals.indexOf(Math.max(...vals));
    const iMin = vals.indexOf(Math.min(...vals));
    const nota = (i, txt, acima) => {
      const x = X(i);
      const y = Y(vals[i]);
      const anc = x > W * 0.7 ? 'end' : x < W * 0.3 ? 'start' : 'middle';
      let ty = acima ? y - 12 : y + 26;
      if (ty < 16) ty = y + 26;
      if (ty > H - padB - 2) ty = y - 12;
      return `<circle class="g-ponto" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/><text class="g-nota" x="${x.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anc}">${esc(txt)}</text>`;
    };
    const rotulo = `Gráfico de 7 dias: mínima ${fmtPreco(usd[iMin])}, máxima ${fmtPreco(usd[iMax])}, agora ${fmtPreco(usd[n - 1])}`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(rotulo)}">
      <g class="g-grade">${grade}</g><g class="g-eixo">${eixo}${dias}</g>
      <path class="g-area" d="M${pts[0]} L${pts.slice(1).join(' L')} L${X(n - 1).toFixed(1)},${H - padB} L${padL},${H - padB} Z"/>
      <polyline class="g-linha" points="${pts.join(' ')}"/>
      ${nota(iMax, 'Máxima: ' + fmtPreco(usd[iMax]), true)}${iMin !== iMax ? nota(iMin, 'Mínima: ' + fmtPreco(usd[iMin]), false) : ''}
      <circle class="g-agora" cx="${X(n - 1).toFixed(1)}" cy="${Y(vals[n - 1]).toFixed(1)}" r="5"/>
    </svg>`;
  }
  function mini(c) {
    const s = c.sparkline_in_7d?.price;
    if (!s || s.length < 2) return '<span class="cinza">—</span>';
    const passo = Math.max(1, Math.floor(s.length / 48));
    const pts = s.filter((v, i) => i % passo === 0 && ok(v));
    if (pts.length < 2) return '<span class="cinza">—</span>';
    const lo = Math.min(...pts);
    const hi = Math.max(...pts);
    const rg = Math.max(hi - lo, ((hi + lo) / 2) * 0.02) || 1;
    const mn = (hi + lo) / 2 - rg / 2;
    const d = pts.map((v, i) => `${((i * 120) / (pts.length - 1)).toFixed(1)},${(3 + (1 - (v - mn) / rg) * 28).toFixed(1)}`).join(' ');
    return `<svg class="mini ${pts[pts.length - 1] >= pts[0] ? 'sobe' : 'desce'}" viewBox="0 0 120 34" width="120" height="34" aria-hidden="true"><polyline points="${d}"/></svg>`;
  }

  // ---------- Notícias: peças comuns ----------
  const noticias = () => (E.dados && E.dados.noticias) || [];
  const temaRotulo = (n) => TEMA_NOME[n.temas[0]] || 'Mercado';
  function chipVivo(c) {
    const id = esc(c.id);
    return `<a class="chip-vivo" href="#precos" data-acao="sel" data-id="${id}" data-vivo="${id}" data-campo="chip">${esc(String(c.symbol).toUpperCase())} ${fmtPreco(precoDe(c), false)} ${setaPct(varDe(c))}</a>`;
  }
  function chipsMoedas(n, max = 3) {
    const cs = n.moedas.map((id) => E.porId.get(id)).filter(Boolean).slice(0, max);
    if (!cs.length) return '';
    return `<div class="chips">${cs.map((c) => `<a class="chip" href="#precos" data-acao="sel" data-id="${esc(c.id)}"><b>${esc(String(c.symbol).toUpperCase())}</b><span class="c-var ${classe(varDe(c))}" data-vivo="${esc(c.id)}" data-campo="var">${fmtPct(varDe(c))}</span></a>`).join('')}</div>`;
  }
  function itemHTML(n, comRegiao) {
    const rot = comRegiao ? n.regiao || 'Mundo' : temaRotulo(n);
    const img = n.imagem && /^https:\/\//.test(n.imagem) ? `<img class="item-img" src="${esc(n.imagem)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
    return `<article class="item"><div><p class="item-chapeu"><b>${esc(rot)}</b> · ${esc(n.fonte)} · ${tempo(n.data)}</p><h3>${linkExterno(n, esc(n.titulo))}</h3>${n.resumo ? `<p>${esc(cortar(n.resumo, 180))}</p>` : ''}${chipsMoedas(n)}</div>${img}</article>`;
  }
  function notaHTML(n, chapeu) {
    return `<article class="nota"><span class="nota-chapeu">${esc(chapeu)}</span><h3>${linkExterno(n, esc(n.titulo))}</h3>${n.resumo ? `<p>${esc(cortar(n.resumo, 150))}</p>` : ''}<p class="meta">${esc(n.fonte)} · ${tempo(n.data)}</p></article>`;
  }
  function agendaHTML(n) {
    return `<div class="agenda"><span class="dia">${dataCurta(n.data)}</span><div>${linkExterno(n, esc(n.titulo))}<p>${esc(n.fonte)} · ${tempo(n.data)}</p></div></div>`;
  }
  function listaNoticiasHTML(lista, v) {
    if (!lista.length) {
      const msg = !E.dados ? (E.erroNoticias ? 'Não consegui carregar as notícias agora. Vou tentar de novo em instantes.' : 'Carregando as notícias…') : 'Nenhuma notícia deste tema nos últimos dias.';
      return `<p class="vazio">${msg}</p>`;
    }
    const vis = lista.slice(0, E.limite[v]);
    const mais = lista.length > vis.length ? `<div class="mais-caixa"><button type="button" class="btn-linha" data-acao="mais" data-v="${v}">Ver mais notícias</button></div>` : '';
    return `<div class="grade-noticias">${vis.map((n) => itemHTML(n, v === 'politica')).join('')}</div>${mais}`;
  }
  function noticiasDaMoeda(c, lista) {
    const nome = normalizar(c.name);
    const sym = String(c.symbol).toLowerCase();
    const reSym = sym.length >= 3 && !COMUNS.has(sym) ? new RegExp('(^|[^a-z0-9])' + escRe(sym) + '($|[^a-z0-9])') : null;
    const limite = Date.now() - 48 * 36e5;
    return lista.filter((n) => {
      if (Date.parse(n.data) < limite) return false;
      if (n.moedas.includes(c.id)) return true;
      const t = normalizar(n.titulo);
      return (nome.length >= 4 && t.includes(nome)) || (reSym && reSym.test(t));
    }).slice(0, 2);
  }
  function escolherManchete(lista) {
    const agora = Date.now();
    let melhor = lista[0];
    let mp = -Infinity;
    for (const n of lista.slice(0, 40)) {
      const h = (agora - Date.parse(n.data)) / 36e5;
      if (!Number.isFinite(h)) continue;
      let p = -h * 0.35;
      if (n.temas.includes('movimentos')) p += 2.5;
      if (n.moedas.includes('bitcoin')) p += 1.5;
      if (n.moedas.length) p += 0.5;
      if (n.resumo && n.resumo.length > 80) p += 0.5;
      if (p > mp) { mp = p; melhor = n; }
    }
    return melhor;
  }

  // ---------- Visão: Notícias ----------
  function graficoCapa() {
    const c = E.porId.get('bitcoin');
    const serie = c && c.sparkline_in_7d && c.sparkline_in_7d.price;
    if (!serie || serie.length < 10) {
      return `<div class="graf-vazio">${E.erroMercado ? 'Gráfico do bitcoin indisponível no momento.' : 'Carregando o gráfico do bitcoin…'}</div>`;
    }
    return `${graficoSVG(serie.concat([precoDe(c)]))}<figcaption>Bitcoin nos últimos 7 dias, em ${brlAtivo() ? 'reais' : 'dólares'}. Fonte: CoinGecko.</figcaption>`;
  }
  function termometro() {
    const fg = E.dados && E.dados.medoGanancia;
    const btc = E.porId.get('bitcoin');
    const base = semEstaveis().filter((c) => ok(varDe(c)));
    const subindo = base.filter((c) => varDe(c) > 0).length;
    const dom = E.global && E.global.market_cap_percentage && E.global.market_cap_percentage.btc;
    const fgHTML = fg && ok(fg.valor)
      ? `<div class="fg"><span class="fg-num">${fg.valor}</span><span class="fg-txt">${esc(fg.classe)}</span><span class="cinza">no índice de medo e ganância${ok(fg.ontem) ? ` · ontem ${fg.ontem}` : ''}</span></div>
         <div class="barra" role="img" aria-label="${fg.valor} de 100"><span style="width:${Math.max(2, Math.min(100, fg.valor))}%"></span></div><div class="escala"><span>Medo</span><span>Ganância</span></div>`
      : '<p class="dica">Índice de medo e ganância indisponível agora.</p>';
    return `<h3>Termômetro do mercado</h3>${fgHTML}
      <dl class="linhas-term">
        ${btc ? `<div><dt>Bitcoin em 24 h</dt><dd class="c-var ${classe(varDe(btc))}" data-vivo="bitcoin" data-campo="var">${fmtPct(varDe(btc))}</dd></div>` : ''}
        ${base.length > 5 ? `<div><dt>Moedas subindo hoje</dt><dd>${subindo} de ${base.length}</dd></div>` : ''}
        ${ok(dom) ? `<div><dt>Dominância do bitcoin</dt><dd>${nf(dom, 1)}%</dd></div>` : ''}
      </dl>`;
  }
  function numeros() {
    const g = E.global;
    const base = semEstaveis().filter((c) => ok(varDe(c)));
    const ord = [...base].sort((a, b) => varDe(b) - varDe(a));
    const alta = ord[0];
    const queda = ord[ord.length - 1];
    const linha = (v, txt) => `<div class="numero"><div class="v">${v}</div><p>${txt}</p></div>`;
    const out = [];
    if (g && g.total_market_cap) {
      const ch = g.market_cap_change_percentage_24h_usd;
      out.push(linha(fmtCompacto(g.total_market_cap.usd), `é o valor de todas as criptomoedas juntas${ok(ch) ? `, <span class="${classe(ch)}">${fmtPct(ch)}</span> em 24 h` : ''}.`));
      out.push(linha(fmtCompacto(g.total_volume && g.total_volume.usd), 'foram negociados nas últimas 24 horas.'));
    }
    if (base.length > 5 && alta && varDe(alta) > 0) out.push(linha(`<span class="sobe">${fmtPct(varDe(alta))}</span>`, `${esc(alta.name)} é a maior alta do dia entre as 100 maiores.`));
    if (base.length > 5 && queda && varDe(queda) < 0) out.push(linha(`<span class="desce">${fmtPct(varDe(queda))}</span>`, `${esc(queda.name)} é a maior queda do dia entre as 100 maiores.`));
    return out.join('') || `<p class="vazio">${E.erroMercado ? 'Números do mercado indisponíveis agora.' : 'Carregando os números do mercado…'}</p>`;
  }
  function emAltaChips() {
    const alta = (E.dados && E.dados.emAlta) || [];
    if (!alta.length) return '';
    return `<p class="sub-tit">Em alta nas buscas da CoinGecko</p><div class="chips">${alta.slice(0, 8).map((m) => `<span class="chip"><b>${esc(m.simbolo)}</b>${ok(m.var24) ? `<span class="${classe(m.var24)}">${fmtPct(m.var24)}</span>` : ''}</span>`).join('')}</div>`;
  }
  function pintarNoticias() {
    const el = $('#v-noticias');
    const lista = noticias();
    if (!lista.length) {
      const msg = !E.dados ? (E.erroNoticias ? 'Não consegui carregar as notícias agora. Vou tentar de novo em instantes.' : 'Carregando as notícias…') : 'O robô do Órbita ainda está reunindo as primeiras notícias. Volte em alguns minutos.';
      el.innerHTML = `<p class="vazio">${msg}</p><div class="colunas"><section class="col"><h2 class="col-tit">Mercado em números</h2><div id="numeros">${numeros()}</div></section><section class="col termometro" id="termometro">${termometro()}</section></div>`;
      return;
    }
    const usados = new Set();
    const lead = escolherManchete(lista);
    usados.add(lead.id);
    const pegar = (arr, k) => {
      const r = [];
      for (const n of arr) { if (r.length >= k) break; if (!usados.has(n.id)) { usados.add(n.id); r.push(n); } }
      return r;
    };
    let mexendo = pegar(lista.filter((n) => n.temas.includes('movimentos')), 3);
    if (mexendo.length < 3) mexendo = mexendo.concat(pegar(lista, 3 - mexendo.length));
    const pol = pegar(lista.filter((n) => n.temas.includes('politica')), 4);
    const lan = pegar(lista.filter((n) => n.temas.includes('lancamentos')), 4);
    const resto = lista.filter((n) => !usados.has(n.id));
    const mais = resto.slice(0, E.limite.noticias);
    const moedaLead = lead.moedas.map((id) => E.porId.get(id)).find(Boolean) || E.porId.get('bitcoin');
    const chip = moedaLead ? ' ' + chipVivo(moedaLead) : '';

    el.innerHTML = `
      <div class="capa">
        <article class="capa-principal">
          <span class="chapeu">${esc(temaRotulo(lead))}</span>
          <h1 class="manchete">${linkExterno(lead, esc(lead.titulo))}</h1>
          <p class="linha-fina">${esc(lead.resumo || '')}${chip}</p>
          <p class="credito"><span>${esc(lead.fonte)} · ${tempo(lead.data)}</span>${linkExterno(lead, 'Ler a notícia completa ↗')}</p>
          <figure class="grafico" id="capa-grafico">${graficoCapa()}</figure>
        </article>
        <aside class="capa-lado">
          <h2 class="lado-tit">O que está mexendo com o mercado</h2>
          <ol class="numerada">${mexendo.map((n, i) => `<li><span class="n">${i + 1}</span><div>${linkExterno(n, esc(n.titulo))}<span class="meta">${esc(n.fonte)} · ${tempo(n.data)}</span></div></li>`).join('')}</ol>
          <section class="termometro" id="termometro" aria-label="Termômetro do mercado">${termometro()}</section>
        </aside>
      </div>
      <div class="colunas">
        <section class="col"><h2 class="col-tit">Política <a href="#politica">ver tudo</a></h2>${pol.length ? pol.map((n) => notaHTML(n, n.regiao || 'Mundo')).join('') : '<p class="vazio">Sem notícias de política nas últimas horas.</p>'}</section>
        <section class="col"><h2 class="col-tit">Lançamentos e agenda <a href="#lancamentos">ver tudo</a></h2>${lan.length ? lan.map(agendaHTML).join('') : '<p class="vazio">Sem lançamentos nas últimas horas.</p>'}${emAltaChips()}</section>
        <section class="col"><h2 class="col-tit">Mercado em números</h2><div id="numeros">${numeros()}</div></section>
      </div>
      ${mais.length ? `<h2 class="secao-tit">Mais notícias</h2><div class="grade-noticias">${mais.map((n) => itemHTML(n)).join('')}</div>${resto.length > mais.length ? '<div class="mais-caixa"><button type="button" class="btn-linha" data-acao="mais" data-v="noticias">Ver mais notícias</button></div>' : ''}` : ''}`;
  }
  // Atualiza só as partes de mercado da capa, sem redesenhar as notícias.
  function pintarNoticiasMercado() {
    const g = $('#capa-grafico');
    if (g) g.innerHTML = graficoCapa();
    const t = $('#termometro');
    if (t) t.innerHTML = termometro();
    const n = $('#numeros');
    if (n) n.innerHTML = numeros();
    repintarCampos();
  }

  // ---------- Visão: Preços ao vivo ----------
  function montarPrecos() {
    const el = $('#v-precos');
    if (el.dataset.montado) return;
    el.dataset.montado = '1';
    el.innerHTML = `
      <div class="cab">
        <div>
          <h1 class="tit-secao">Preços ao vivo <span class="ao-vivo"><span class="ponto" data-ponto></span><span data-ao-vivo>ao vivo</span></span></h1>
          <p class="sub">Preço da Binance a cada segundo; lista, gráficos e capitalização da CoinGecko. Clique numa moeda para ver os detalhes.</p>
        </div>
        <div class="ctrl"><label class="busca"><span class="sr">Buscar moeda</span><input type="search" id="busca" placeholder="Buscar moeda" autocomplete="off" spellcheck="false"></label></div>
      </div>
      <div class="filtros" role="group" aria-label="Filtrar moedas">${FILTROS.map(([k, l]) => `<button type="button" data-acao="filtro" data-f="${k}" aria-pressed="false">${l}</button>`).join('')}</div>
      <section class="destaque" id="destaque" aria-label="Moeda em destaque"></section>
      <div id="aviso-precos"></div>
      <div class="tabela-caixa">
        <table class="tabela">
          <thead><tr>
            <th scope="col" style="width:4%">#</th>
            <th scope="col" class="t-moeda" style="width:25%">Moeda</th>
            <th scope="col" style="width:15%">Preço</th>
            <th scope="col" style="width:9%">24 h</th>
            <th scope="col" style="width:9%">7 dias</th>
            <th scope="col" style="width:16%">Gráfico de 7 dias</th>
            <th scope="col" style="width:14%">Capitalização</th>
            <th scope="col" style="width:8%">Alerta</th>
          </tr></thead>
          <tbody id="corpo-tabela"></tbody>
        </table>
      </div>`;
    let t = null;
    $('#busca').addEventListener('input', (e) => {
      clearTimeout(t);
      t = setTimeout(() => {
        E.busca = e.target.value;
        if (E.busca.trim() && E.filtro !== 'todas') { E.filtro = 'todas'; marcarFiltros(); }
        pintarTabela();
      }, 150);
    });
  }
  function marcarFiltros() {
    $$('[data-acao="filtro"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === E.filtro)));
  }
  function moedasFiltradas() {
    let l = listaLimpa();
    const q = normalizar(E.busca.trim());
    if (q) l = l.filter((c) => normalizar(c.name).includes(q) || normalizar(c.symbol).includes(q));
    switch (E.filtro) {
      case 'top': l = l.filter((c) => !ehEstavel(c)).slice(0, 10); break;
      case 'estaveis': l = l.filter(ehEstavel); break;
      case 'memes': l = l.filter((c) => MEMES.has(c.id)); break;
      case 'alta': l = l.filter((c) => varDe(c) > 0).sort((a, b) => varDe(b) - varDe(a)); break;
      case 'queda': l = l.filter((c) => varDe(c) < 0).sort((a, b) => varDe(a) - varDe(b)); break;
      case 'alertas': { const ids = new Set(E.alertas.map((a) => a.id)); l = l.filter((c) => ids.has(c.id)); break; }
      default: break;
    }
    return l;
  }
  function linhaHTML(c) {
    const id = esc(c.id);
    const v = varDe(c);
    const v7 = c.price_change_percentage_7d_in_currency;
    const temAlerta = E.alertas.some((a) => a.id === c.id);
    const sel = c.id === E.sel;
    return `<tr data-id="${id}"${sel ? ' class="sel"' : ''}>
      <td class="rank">${c.market_cap_rank ?? ''}</td>
      <th scope="row" class="t-moeda"><button type="button" class="linha-moeda" data-acao="sel" data-id="${id}" aria-pressed="${sel}">${imgMoeda(c)}<span class="nm"><span>${esc(c.name)}</span><span>${esc(String(c.symbol).toUpperCase())}</span></span></button></th>
      <td><span class="c-preco" data-vivo="${id}" data-campo="preco" data-pisca>${fmtPreco(precoDe(c))}</span></td>
      <td><span class="c-var ${classe(v)}" data-vivo="${id}" data-campo="var">${fmtPct(v)}</span></td>
      <td><span class="c-var ${classe(v7)}">${fmtPct(v7)}</span></td>
      <td>${mini(c)}</td>
      <td>${fmtCompacto(c.market_cap)}</td>
      <td><button type="button" class="btn-sino" data-acao="alerta" data-id="${id}" aria-pressed="${temAlerta}" aria-label="${temAlerta ? 'Ver alertas de ' : 'Criar alerta para '}${esc(c.name)}">${SINO}</button></td>
    </tr>`;
  }
  function pintarTabela() {
    const corpo = $('#corpo-tabela');
    if (!corpo) return;
    const l = moedasFiltradas();
    const vazio = E.filtro === 'alertas' && !E.busca ? 'Você ainda não criou alertas. Clique no sininho de uma moeda para criar.' : E.mercado.length ? 'Nenhuma moeda encontrada.' : 'Carregando os preços…';
    corpo.innerHTML = l.length ? l.map(linhaHTML).join('') : `<tr><td colspan="8" class="vazio t-moeda">${vazio}</td></tr>`;
    const aviso = $('#aviso-precos');
    if (aviso) {
      aviso.innerHTML = E.erroMercado
        ? `<p class="aviso-dados">${E.mercado.length && E.mercado[0].reserva ? 'A CoinGecko não respondeu, então a lista está reduzida e sem gráficos. Os preços chegam pela Binance.' : 'A CoinGecko não respondeu agora; mostrando a última lista recebida.'} Tentando de novo em instantes.</p>`
        : '';
    }
  }
  function pintarDestaque() {
    const el = $('#destaque');
    if (!el) return;
    const c = E.porId.get(E.sel) || E.porId.get('bitcoin') || E.mercado[0];
    if (!c) { el.innerHTML = '<p class="vazio">Carregando os preços…</p>'; return; }
    const id = esc(c.id);
    const v = varDe(c);
    const v7 = c.price_change_percentage_7d_in_currency;
    const serie = c.sparkline_in_7d && c.sparkline_in_7d.price;
    const qtd = E.alertas.filter((a) => a.id === c.id).length;
    el.innerHTML = `
      <div class="dest-info">
        <span class="chapeu">Em destaque · escolha outra moeda na tabela</span>
        <div class="dest-nome"><span class="selo">${c.image ? `<img src="${esc(c.image)}" alt="">` : esc(String(c.symbol).slice(0, 4).toUpperCase())}</span><h2>${esc(c.name)} <small>${esc(String(c.symbol).toUpperCase())}${c.market_cap_rank ? ` · nº ${c.market_cap_rank}` : ''}</small></h2></div>
        <div class="dest-preco" data-vivo="${id}" data-campo="preco" data-pisca>${fmtPreco(precoDe(c))}</div>
        <div class="dest-var"><span class="c-var ${classe(v)}" data-vivo="${id}" data-campo="var">${fmtPct(v)}</span> <span class="cinza">nas últimas 24 h</span></div>
        <dl class="dados-moeda">
          <div><dt>Mín. 24 h</dt><dd>${fmtPreco(c.low_24h)}</dd></div>
          <div><dt>Máx. 24 h</dt><dd>${fmtPreco(c.high_24h)}</dd></div>
          <div><dt>Var. 7 dias</dt><dd class="${classe(v7)}">${fmtPct(v7)}</dd></div>
          <div><dt>Capitalização</dt><dd>${fmtCompacto(c.market_cap)}</dd></div>
          <div><dt>Volume 24 h</dt><dd>${fmtCompacto(c.total_volume)}</dd></div>
          <div><dt>Distância do recorde</dt><dd class="${classe(c.ath_change_percentage)}">${fmtPct(c.ath_change_percentage)}</dd></div>
        </dl>
        <div class="botoes">
          <button type="button" class="btn btn-azul" data-acao="alerta" data-id="${id}">${qtd ? `Alertas de preço (${qtd})` : 'Criar alerta de preço'}</button>
          <a class="btn" href="#movimentos">Por que subiu ou caiu</a>
        </div>
      </div>
      <figure class="dest-graf">${serie && serie.length > 10 ? graficoSVG(serie.concat([precoDe(c)])) : '<div class="graf-vazio">Gráfico indisponível para esta moeda agora.</div>'}<figcaption>${esc(c.name)} nos últimos 7 dias, em ${brlAtivo() ? 'reais' : 'dólares'}. Fonte: CoinGecko.</figcaption></figure>`;
  }
  function pintarPrecos() {
    montarPrecos();
    marcarFiltros();
    pintarDestaque();
    pintarTabela();
  }

  // ---------- Visão: Por que subiu ou caiu ----------
  function movHTML(c, lista) {
    const ns = noticiasDaMoeda(c, lista);
    const id = esc(c.id);
    const v = varDe(c);
    const notas = ns.length
      ? `<ul>${ns.map((n) => `<li>${linkExterno(n, esc(n.titulo))} <span class="cinza">· ${esc(n.fonte)}, ${tempo(n.data)}</span></li>`).join('')}</ul>`
      : `<p class="sem">Sem notícia específica sobre ${esc(c.name)} nas últimas 48 horas nos sites que o Órbita acompanha.</p>`;
    return `<article class="mov">
      <div class="mov-topo">
        <button type="button" class="mov-nome" data-acao="ir-moeda" data-id="${id}">${imgMoeda(c)}<span>${esc(c.name)} <small>${esc(String(c.symbol).toUpperCase())}</small></span></button>
        <div class="mov-num"><span class="var c-var ${classe(v)}" data-vivo="${id}" data-campo="var">${fmtPct(v)}</span><span class="pr" data-vivo="${id}" data-campo="preco">${fmtPreco(precoDe(c))}</span></div>
      </div>${notas}</article>`;
  }
  function pintarMovimentos() {
    const el = $('#v-movimentos');
    const base = semEstaveis().filter((c) => ok(varDe(c)));
    const ord = [...base].sort((a, b) => varDe(b) - varDe(a));
    const altas = ord.filter((c) => varDe(c) > 0).slice(0, 6);
    const quedas = ord.filter((c) => varDe(c) < 0).reverse().slice(0, 6);
    const lista = noticias();
    const btc = E.porId.get('bitcoin');
    const eth = E.porId.get('ethereum');
    const subindo = base.filter((c) => varDe(c) > 0).length;
    const vivo = (c) => `<span class="c-var ${classe(varDe(c))}" data-vivo="${esc(c.id)}" data-campo="var">${fmtPct(varDe(c))}</span>`;
    const resumo = base.length > 5
      ? `<p class="resumo-mercado">Agora, <b>${subindo} de ${base.length}</b> moedas sobem em 24 horas.${btc ? ` Bitcoin ${vivo(btc)}` : ''}${eth ? ` · Ethereum ${vivo(eth)}` : ''}</p>`
      : '';
    el.innerHTML = `
      <div class="cab"><div><h1 class="tit-secao">Por que subiu ou caiu</h1><p class="sub">As moedas que mais se mexeram nas últimas 24 horas entre as 100 maiores, com as notícias recentes que citam cada uma.</p></div></div>
      ${resumo}
      <div class="dupla">
        <section><h2 class="secao-tit">Maiores altas</h2>${altas.map((c) => movHTML(c, lista)).join('') || `<p class="vazio">${base.length ? 'Nenhuma moeda em alta agora.' : 'Carregando os preços…'}</p>`}</section>
        <section><h2 class="secao-tit">Maiores quedas</h2>${quedas.map((c) => movHTML(c, lista)).join('') || `<p class="vazio">${base.length ? 'Nenhuma moeda em queda agora.' : 'Carregando os preços…'}</p>`}</section>
      </div>
      <h2 class="secao-tit">Notícias sobre altas e quedas</h2>
      ${listaNoticiasHTML(lista.filter((n) => n.temas.includes('movimentos')), 'movimentos')}`;
  }

  // ---------- Visão: Lançamentos ----------
  function eaHTML(m) {
    const dentro = E.porId.has(m.id);
    const corpo = `${m.imagem && /^https:\/\//.test(m.imagem) ? `<img src="${esc(m.imagem)}" alt="" width="28" height="28" loading="lazy">` : ''}<span><b>${esc(m.simbolo)}</b> ${esc(m.nome)}<small>${m.posicao ? `nº ${m.posicao} em valor de mercado` : 'sem posição no ranking'}${ok(m.var24) ? ` · <span class="${classe(m.var24)}">${fmtPct(m.var24)}</span>` : ''}</small></span>`;
    return dentro ? `<a class="ea" href="#precos" data-acao="sel" data-id="${esc(m.id)}">${corpo}</a>` : `<div class="ea">${corpo}</div>`;
  }
  function pintarLancamentos() {
    const el = $('#v-lancamentos');
    const alta = (E.dados && E.dados.emAlta) || [];
    el.innerHTML = `
      <div class="cab"><div><h1 class="tit-secao">Lançamentos</h1><p class="sub">Novas moedas, listagens em corretoras, atualizações de redes, ETFs e desbloqueios de tokens.</p></div></div>
      ${alta.length ? `<h2 class="secao-tit">Em alta nas buscas da CoinGecko</h2><div class="em-alta">${alta.map(eaHTML).join('')}</div>` : ''}
      <h2 class="secao-tit">Notícias de lançamentos</h2>
      ${listaNoticiasHTML(noticias().filter((n) => n.temas.includes('lancamentos')), 'lancamentos')}`;
  }

  // ---------- Visão: Política ----------
  function pintarPolitica() {
    const el = $('#v-politica');
    const todas = noticias().filter((n) => n.temas.includes('politica'));
    const cont = { todas: todas.length, Brasil: 0, EUA: 0, Mundo: 0 };
    todas.forEach((n) => { cont[n.regiao || 'Mundo'] = (cont[n.regiao || 'Mundo'] || 0) + 1; });
    const lista = E.regiao === 'todas' ? todas : todas.filter((n) => (n.regiao || 'Mundo') === E.regiao);
    const botoes = [['todas', 'Todas'], ['Brasil', 'Brasil'], ['EUA', 'EUA'], ['Mundo', 'Mundo']]
      .map(([k, l]) => `<button type="button" data-acao="regiao" data-r="${k}" aria-pressed="${E.regiao === k}">${l} <span class="cinza">${cont[k] || 0}</span></button>`).join('');
    el.innerHTML = `
      <div class="cab"><div><h1 class="tit-secao">Política</h1><p class="sub">Regulação, leis, impostos e decisões de governos e bancos centrais que mexem com as criptomoedas.</p></div>
      <div class="filtros" role="group" aria-label="Filtrar por lugar">${botoes}</div></div>
      ${listaNoticiasHTML(lista, 'politica')}`;
  }

  // ---------- Letreiro, status e navegação ----------
  function pintarLetreiro() {
    const cs = semEstaveis().slice(0, 16);
    if (!cs.length) return;
    const item = (c, copia) => `<a class="tk" href="#precos" data-acao="sel" data-id="${esc(c.id)}"${copia ? ' aria-hidden="true" tabindex="-1"' : ''}><span>${esc(String(c.symbol).toUpperCase())}</span><span data-vivo="${esc(c.id)}" data-campo="preco-curto">${fmtPreco(precoDe(c), false)}</span><span class="${classe(varDe(c))}" data-vivo="${esc(c.id)}" data-campo="var-seta">${setaPct(varDe(c))}</span></a>`;
    const f = $('#faixa');
    f.innerHTML = cs.map((c) => item(c, false)).join('') + cs.map((c) => item(c, true)).join('');
    requestAnimationFrame(() => f.style.setProperty('--dur', Math.round(Math.max(40, f.scrollWidth / 2 / 55)) + 's'));
  }
  function pintarStatus() {
    const off = !navigator.onLine;
    const ponto = $('#ponto-vivo');
    ponto.classList.toggle('vivo', E.wsOk && !off);
    let s;
    if (off) s = 'Sem internet · mostrando o que foi salvo';
    else if (E.wsOk) s = 'Preços ao vivo';
    else if (E.mercado.length && !E.mercado[0].reserva) s = 'Preços a cada minuto';
    else s = 'Conectando…';
    const g = E.dados && E.dados.geradoEm;
    if (g && !off) s += ' · notícias das ' + horaCurta(g);
    $('#status-txt').textContent = s;
    $$('[data-ao-vivo]').forEach((e) => { e.textContent = E.wsOk ? 'ao vivo' : 'a cada minuto'; });
    $$('[data-ponto]').forEach((e) => e.classList.toggle('vivo', E.wsOk));
  }
  function pintarHoje() {
    $('#hoje').textContent = capitalizar(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    $$('[data-rel]').forEach((t) => { t.textContent = haQuanto(t.getAttribute('datetime')); });
  }
  function pintarVisao() {
    switch (E.visao) {
      case 'precos': pintarPrecos(); break;
      case 'movimentos': pintarMovimentos(); break;
      case 'lancamentos': pintarLancamentos(); break;
      case 'politica': pintarPolitica(); break;
      default: pintarNoticias(); break;
    }
    pintarStatus();
  }
  function irPara(v) {
    if (!VISOES[v]) v = 'noticias';
    const mudou = v !== E.visao;
    E.visao = v;
    Object.keys(VISOES).forEach((k) => { $('#v-' + k).hidden = k !== v; });
    $$('.menu a').forEach((a) => { if (a.dataset.visao === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = v === 'noticias' ? 'Órbita — o jornal do mundo cripto' : VISOES[v] + ' · Órbita';
    pintarVisao();
    if (mudou) window.scrollTo(0, 0);
  }
  function selecionar(id) {
    if (!id || !E.porId.has(id)) return;
    E.sel = id;
    guardar.gravar('sel', id);
    if (E.visao !== 'precos') return;
    pintarDestaque();
    $$('#corpo-tabela tr').forEach((tr) => {
      const s = tr.dataset.id === id;
      tr.classList.toggle('sel', s);
      const b = tr.querySelector('.linha-moeda');
      if (b) b.setAttribute('aria-pressed', String(s));
    });
    const d = $('#destaque');
    if (d) d.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  function trocarMoeda(m) {
    E.moeda = m === 'brl' ? 'brl' : 'usd';
    guardar.gravar('moeda', E.moeda);
    $$('.troca button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === E.moeda)));
    if (E.moeda === 'brl' && !E.brl) avisar('Buscando a cotação do real…');
    pintarLetreiro();
    pintarVisao();
  }

  // ---------- Alertas de preço ----------
  function lerNumero(s) {
    s = String(s || '').replace(/[^\d.,]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    else if (/^[1-9]\d{0,2}\.\d{3}$/.test(s)) s = s.replace('.', '');
    return parseFloat(s);
  }
  function listarAlertasDe(id) {
    const ul = $('#dlg-lista');
    const itens = E.alertas.map((a, i) => [a, i]).filter(([a]) => a.id === id);
    ul.innerHTML = itens.length
      ? '<li><b>Alertas já criados</b></li>' + itens.map(([a, i]) => `<li><span>Quando ${a.acima ? 'subir para' : 'cair para'} ${fmtPreco(a.alvo)}</span><button type="button" data-acao="rm-alerta" data-i="${i}">Remover</button></li>`).join('')
      : '';
  }
  function abrirAlerta(id) {
    const c = E.porId.get(id);
    if (!c) return;
    E.alertaId = id;
    const p = precoDe(c);
    $('#dlg-tit').textContent = 'Alerta para ' + c.name;
    $('#dlg-info').textContent = ok(p) ? `Agora: ${fmtPreco(p)}. Você recebe um aviso quando o preço chegar ao valor que escolher.` : 'O preço desta moeda ainda está carregando.';
    $('#dlg-moeda').textContent = sim();
    const inp = $('#alvo');
    inp.value = '';
    inp.placeholder = ok(p) ? fmtPreco(p, false) : '';
    $('#dlg-erro').textContent = '';
    listarAlertasDe(id);
    const dlg = $('#dlg-alerta');
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    setTimeout(() => inp.focus(), 30);
  }
  function fecharDlg() {
    const dlg = $('#dlg-alerta');
    if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
  }
  function atualizarSinos() {
    $$('.btn-sino').forEach((b) => {
      const tem = E.alertas.some((a) => a.id === b.dataset.id);
      b.setAttribute('aria-pressed', String(tem));
      const c = E.porId.get(b.dataset.id);
      if (c) b.setAttribute('aria-label', (tem ? 'Ver alertas de ' : 'Criar alerta para ') + c.name);
    });
    if (E.visao === 'precos') { pintarDestaque(); if (E.filtro === 'alertas') pintarTabela(); }
  }
  function salvarAlertas() { guardar.gravar('alertas', E.alertas); }
  function removerAlerta(i) {
    const a = E.alertas[i];
    if (!a) return;
    E.alertas.splice(i, 1);
    salvarAlertas();
    listarAlertasDe(a.id);
    atualizarSinos();
    avisar('Alerta removido.');
  }
  function bip() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.value = 0.06;
      o.connect(g).connect(ctx.destination);
      o.start();
      setTimeout(() => { o.stop(); ctx.close(); }, 260);
    } catch { /* sem som */ }
  }
  function verificarAlertas(ids) {
    if (!E.alertas.length) return;
    const restantes = [];
    for (const a of E.alertas) {
      const c = E.porId.get(a.id);
      const p = c && precoDe(c);
      if (!c || !ok(p) || (ids && !ids.includes(a.id))) { restantes.push(a); continue; }
      if (a.acima ? p >= a.alvo : p <= a.alvo) {
        const txt = `${c.name} ${a.acima ? 'subiu para' : 'caiu para'} ${fmtPreco(p)} (seu alerta: ${fmtPreco(a.alvo)}).`;
        avisar(txt, 9000);
        if ('Notification' in window && Notification.permission === 'granted') {
          try { new Notification('Órbita · alerta de preço', { body: txt, icon: 'icones/icone-192.png', tag: 'orbita-' + a.id }); } catch { /* sem notificação */ }
        }
        bip();
      } else restantes.push(a);
    }
    if (restantes.length !== E.alertas.length) { E.alertas = restantes; salvarAlertas(); atualizarSinos(); }
  }

  // ---------- Aviso rápido ----------
  let avisoTimer = null;
  function avisar(msg, ms = 4000) {
    const el = $('#aviso');
    el.textContent = msg;
    el.classList.add('mostra');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => el.classList.remove('mostra'), ms);
  }

  // ---------- Instalar como app ----------
  let pedidoInstalar = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pedidoInstalar = e;
    if (!matchMedia('(display-mode: standalone)').matches) $('#btn-instalar').hidden = false;
  });
  window.addEventListener('appinstalled', () => { $('#btn-instalar').hidden = true; pedidoInstalar = null; avisar('Pronto: o Órbita foi instalado como app.'); });
  function instalar() {
    if (!pedidoInstalar) { avisar('Use o menu do navegador: "Instalar Órbita".'); return; }
    pedidoInstalar.prompt();
    pedidoInstalar.userChoice.finally(() => { pedidoInstalar = null; $('#btn-instalar').hidden = true; });
  }

  // ---------- Eventos ----------
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-acao]');
    if (!a) return;
    const id = a.dataset.id;
    switch (a.dataset.acao) {
      case 'sel': selecionar(id); break;
      case 'ir-moeda': selecionar(id); if (E.visao !== 'precos') location.hash = 'precos'; break;
      case 'alerta': abrirAlerta(id); break;
      case 'filtro': E.filtro = a.dataset.f; marcarFiltros(); pintarTabela(); break;
      case 'moeda': trocarMoeda(a.dataset.m); break;
      case 'mais': E.limite[a.dataset.v] = (E.limite[a.dataset.v] || 20) + 20; pintarVisao(); break;
      case 'regiao': E.regiao = a.dataset.r; pintarPolitica(); break;
      case 'rm-alerta': removerAlerta(Number(a.dataset.i)); break;
      case 'instalar': instalar(); break;
      case 'fechar-dlg': fecharDlg(); break;
      default: break;
    }
  });
  $('#form-alerta').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const c = E.porId.get(E.alertaId);
    if (!c) { fecharDlg(); return; }
    const atual = precoDe(c);
    const v = lerNumero($('#alvo').value);
    if (!(v > 0)) { $('#dlg-erro').textContent = 'Digite um preço, por exemplo ' + (ok(atual) ? fmtPreco(atual * 1.05, false) : '50.000') + '.'; return; }
    if (!ok(atual)) { $('#dlg-erro').textContent = 'Espere o preço carregar para criar o alerta.'; return; }
    const alvo = brlAtivo() ? v / E.brl : v;
    if (Math.abs(alvo - atual) / atual < 0.0005) { $('#dlg-erro').textContent = 'Esse valor é praticamente o preço de agora. Escolha um pouco acima ou abaixo.'; return; }
    E.alertas.push({ id: c.id, alvo, acima: alvo > atual, criado: new Date().toISOString() });
    salvarAlertas();
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    fecharDlg();
    avisar(`Pronto: você será avisado quando ${c.name} ${alvo > atual ? 'subir para' : 'cair para'} ${fmtPreco(alvo)}.`, 6000);
    atualizarSinos();
  });
  window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VISOES[v]) irPara(v); });
  let estreitoAntes = window.innerWidth < 700;
  let redimTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(redimTimer);
    redimTimer = setTimeout(() => {
      const agora = window.innerWidth < 700;
      if (agora !== estreitoAntes) { estreitoAntes = agora; if (E.visao === 'precos') pintarDestaque(); else if (E.visao === 'noticias') pintarNoticiasMercado(); }
    }, 250);
  });
  window.addEventListener('online', pintarStatus);
  window.addEventListener('offline', pintarStatus);
  document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG') t.remove(); }, true);

  // ---------- Ciclos de atualização ----------
  function tarefa(fn, ms, depois) {
    let espera = ms;
    const rodar = async () => {
      try { await fn(); espera = ms; } catch (e) { console.warn('[Órbita]', e && e.message ? e.message : e); espera = Math.min(Math.max(espera * 2, 30000), 5 * 60e3); }
      try { if (depois) depois(); } catch (e) { console.error(e); }
      setTimeout(rodar, espera);
    };
    rodar();
  }
  function depoisMercado() {
    const ids = semEstaveis().slice(0, 16).map((c) => c.id).join();
    if (ids !== E.letreiroIds) { E.letreiroIds = ids; pintarLetreiro(); } else repintarCampos();
    if (E.visao === 'noticias') pintarNoticiasMercado(); else pintarVisao();
    verificarAlertas(null);
    pintarStatus();
  }
  function depoisNoticias() {
    if (E.visao !== 'precos') pintarVisao(); else pintarStatus();
  }

  function iniciar() {
    pintarHoje();
    setInterval(pintarHoje, 60e3);
    $$('.troca button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === E.moeda)));
    if (matchMedia('(display-mode: standalone)').matches) $('#btn-instalar').hidden = true;
    irPara(location.hash.slice(1));
    tarefa(carregarCambio, 15 * 60e3, () => { if (E.moeda === 'brl') { repintarCampos(); if (E.visao !== 'noticias') pintarVisao(); else pintarNoticiasMercado(); } });
    tarefa(carregarMercado, 90e3, depoisMercado);
    tarefa(carregarGlobal, 5 * 60e3, () => { if (E.visao === 'noticias') pintarNoticiasMercado(); });
    tarefa(carregarNoticias, 5 * 60e3, depoisNoticias);
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  iniciar();
})();
