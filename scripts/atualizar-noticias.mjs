// Órbita — robô de notícias.
// Roda no GitHub a cada 30 minutos e grava dados/noticias.json, que o app lê.
// Junta as notícias de sites de cripto em português, separa por tema
// (por que subiu ou caiu, lançamentos, política), marca as moedas citadas
// e guarda também o índice de medo e ganância e as moedas em alta nas buscas.
// Não precisa instalar nada: usa só o Node 20 ou mais novo.

import { readFile, writeFile, mkdir } from 'node:fs/promises';

const ARQUIVO = 'dados/noticias.json';
const MAX_ITENS = 160;
const MAX_DIAS = 4;
const AGENTE = 'Mozilla/5.0 (compatible; OrbitaNoticias/1.0; +https://futzica.github.io/orbita/)';

// "reserva" é usada quando o endereço principal falha ou vem vazio.
const FONTES = [
  { nome: 'Cointelegraph Brasil', url: 'https://cointelegraph.com.br/rss', reserva: 'https://cointelegraph.com.br/sitemap-google-news.xml' },
  { nome: 'Livecoins', url: 'https://livecoins.com.br/feed/' },
  { nome: 'Portal do Bitcoin', url: 'https://portaldobitcoin.uol.com.br/feed/' },
  { nome: 'CriptoFácil', url: 'https://www.criptofacil.com/feed/' },
  { nome: 'BeInCrypto Brasil', url: 'https://br.beincrypto.com/feed/' },
  { nome: 'Money Times', url: 'https://www.moneytimes.com.br/criptomoedas/feed/' },
];
const MAX_POR_FONTE = 30;

// Palavras que indicam cada tema (sem acento e em minúsculas).
const TEMAS = {
  movimentos: [
    'sobe', 'subiu', 'sobem', 'subir', 'alta', 'altas', 'dispara', 'disparou', 'disparam', 'salta', 'saltou',
    'valoriza', 'valorizou', 'valorizacao', 'recupera', 'recuperou', 'recuperacao', 'avanca', 'avancou', 'ganhos',
    'cai', 'caiu', 'caem', 'cair', 'queda', 'quedas', 'despenca', 'despencou', 'recua', 'recuou', 'derrete', 'derreteu',
    'tomba', 'tombou', 'desaba', 'desabou', 'afunda', 'afundou', 'rali', 'rally', 'liquidacoes', 'liquidacao',
    'correcao', 'maxima', 'minima', 'por que', 'pressao vendedora', 'baleias', 'volatilidade', 'suporte',
    'resistencia', 'perde', 'perdeu', 'perdas', 'desvaloriza', 'desvalorizou', 'capitulacao', 'preco do',
    'previsao', 'projecao', 'analistas', 'sentimento', 'pico', 'patamar', 'mercado de baixa', 'mercado de alta',
    'compra', 'comprou', 'compras', 'vende', 'vendeu', 'venda', 'vendas', 'acumula', 'acumulou', 'fluxo', 'saidas', 'entradas',
  ],
  lancamentos: [
    'lanca', 'lancou', 'lancam', 'lancamento', 'lancamentos', 'lancar', 'estreia', 'estreou', 'airdrop', 'airdrops',
    'listagem', 'listado', 'listada', 'listar', 'tge', 'mainnet', 'testnet', 'etf', 'etfs', 'nova criptomoeda',
    'nova moeda', 'novo token', 'novos tokens', 'atualizacao', 'upgrade', 'hard fork', 'integracao', 'parceria',
    'pre-venda', 'prevenda', 'ico', 'desbloqueio', 'desbloqueios', 'chega ao brasil', 'nova rede', 'anuncia', 'anunciou',
    'apresenta', 'novo produto', 'nova funcao', 'nova ferramenta', 'migracao', 'alianca', 'iniciativa', 'ipo', 'estreia na',
  ],
  politica: [
    'sec', 'cvm', 'banco central', 'bacen', 'regulacao', 'regulamentacao', 'regulamenta', 'regulador', 'reguladores',
    'lei', 'leis', 'projeto de lei', 'congresso', 'senado', 'senador', 'camara', 'deputado', 'deputados', 'governo',
    'trump', 'lula', 'haddad', 'imposto', 'impostos', 'receita federal', 'tributacao', 'tributar', 'iof', 'drex',
    'cftc', 'fed', 'federal reserve', 'juros', 'copom', 'proibe', 'proibicao', 'justica', 'tribunal', 'stf',
    'policia', 'sancoes', 'ministerio', 'ministro', 'eleicao', 'eleicoes', 'casa branca', 'uniao europeia', 'mica',
    'reserva estrategica', 'regras', 'fiscalizacao', 'gensler', 'atkins', 'powell', 'nsa', 'agencia americana',
    'autoridades', 'autoridade', 'agentes publicos', 'rastrear', 'lavagem', 'anticorrupcao', 'investigacao', 'processo',
    'processa', 'multa', 'multado', 'condenado', 'prisao', 'preso', 'ministerio publico', 'policia federal', 'legislacao',
    'parlamento', 'votacao', 'aprova', 'aprovado', 'aprovada', 'banco central europeu', 'bce', 'fmi', 'g20', 'onu',
  ],
};

const RE_BRASIL = /\b(brasil|brasileir\w*|cvm|banco central do brasil|bacen|receita federal|drex|lula|haddad|copom|stf|camara dos deputados|iof|real digital|b3|pix)\b/;
const RE_EUA = /\b(eua|estados unidos|american\w*|sec|cftc|trump|fed|federal reserve|casa branca|powell|atkins|gensler|wall street|nova york)\b/;

// Moedas citadas (ids da CoinGecko, usados pelo app para mostrar o preço ao lado da notícia).
const MOEDAS = [
  ['bitcoin', /\bbitcoin\b|\bbtc\b/],
  ['ethereum', /\bethereum\b|\beth\b|\bether\b/],
  ['solana', /\bsolana\b/],
  ['ripple', /\bxrp\b|\bripple\b/],
  ['dogecoin', /\bdogecoin\b|\bdoge\b/],
  ['binancecoin', /\bbnb\b/],
  ['cardano', /\bcardano\b/],
  ['chainlink', /\bchainlink\b/],
  ['tron', /\btron\b|\btrx\b/],
  ['avalanche-2', /\bavalanche\b|\bavax\b/],
  ['polkadot', /\bpolkadot\b/],
  ['shiba-inu', /\bshiba inu\b|\bshib\b/],
  ['pepe', /\bpepe\b/],
  ['litecoin', /\blitecoin\b|\bltc\b/],
  ['the-open-network', /\btoncoin\b/],
  ['sui', /\bsui\b/],
  ['hyperliquid', /\bhyperliquid\b/],
  ['bonk', /\bbonk\b/],
  ['tether', /\btether\b|\busdt\b/],
  ['usd-coin', /\busdc\b/],
  ['monero', /\bmonero\b|\bxmr\b/],
  ['stellar', /\bstellar\b|\bxlm\b/],
];

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TEMAS_RE = Object.fromEntries(
  Object.entries(TEMAS).map(([k, termos]) => [k, termos.map((t) => new RegExp('(^|[^a-z0-9])' + escapar(t) + '($|[^a-z0-9])'))]),
);

const ENT = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—',
  lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„', laquo: '«', raquo: '»',
  ordm: 'º', ordf: 'ª', deg: '°', euro: '€', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', szlig: 'ß',
};
const MARCAS = { acute: '́', grave: '̀', circ: '̂', tilde: '̃', uml: '̈', cedil: '̧' };

function entidades(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    const letra = e.match(/^([a-zA-Z])(acute|grave|circ|tilde|uml|cedil)$/);
    if (letra) return (letra[1] + MARCAS[letra[2]]).normalize('NFC');
    return ENT[e] ?? ENT[e.toLowerCase()] ?? m;
  });
}

function semTags(s) {
  return s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/<\/p>/gi, ' ').replace(/<[^>]+>/g, ' ');
}

function limpar(s) {
  const semCdata = String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return semTags(entidades(semTags(entidades(semTags(semCdata))))).replace(/\s+/g, ' ').trim();
}

// Tira os rodapés que os sites colocam no fim do resumo ("O artigo… foi visto pela primeira vez em…").
function tirarRodape(s, titulo = '') {
  let r = String(s || '')
    .replace(/\s*(O post|The post|O artigo)\s.+?\s(apareceu primeiro em|appeared first on|foi publicado primeiro em|foi visto pela primeira vez em)\b.*$/i, '')
    .replace(/\s*Veja mais not[ií]cias sobre\b.*$/i, '')
    .replace(/\s*Siga o [\wÀ-ú.]+ no (Facebook|Twitter|Instagram|X|Telegram|YouTube|Threads)\b.*$/i, '')
    .replace(/\s*(Leia mais|Continue lendo|Continuar lendo|Saiba mais|Leia também)\b.*$/i, '')
    .replace(/\s*\[(…|\.\.\.)\]\s*$/, '…')
    .trim();
  if (titulo) {
    const i = r.indexOf('O artigo ' + titulo.slice(0, 25));
    if (i >= 0) r = r.slice(0, i).trim();
  }
  return r;
}

function cortar(s, n) {
  if (s.length <= n) return s;
  const c = s.slice(0, n);
  const i = c.lastIndexOf(' ');
  return (i > n * 0.6 ? c.slice(0, i) : c).replace(/[\s,.;:–-]+$/, '') + '…';
}

function idDe(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

function linkLimpo(l) {
  try {
    const u = new URL(l);
    [...u.searchParams.keys()].filter((k) => /^(utm_|fbclid|gclid|mc_)/i.test(k)).forEach((k) => u.searchParams.delete(k));
    u.hash = '';
    return u.href.replace(/\/$/, '');
  } catch { return l; }
}

function blocos(xml) {
  const itens = [];
  const re = /<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = re.exec(xml))) itens.push(m[2]);
  return itens;
}

function tag(b, nomes) {
  for (const n of nomes) {
    const m = b.match(new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>', 'i'));
    if (m && m[1].trim()) return m[1];
  }
  return '';
}

function pegarLink(b) {
  let l = limpar(tag(b, ['link']));
  if (!/^https?:\/\//i.test(l)) {
    const m = b.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i) || b.match(/<link\b[^>]*href=["']([^"']+)["']/i);
    if (m) l = entidades(m[1]);
  }
  if (!/^https?:\/\//i.test(l)) {
    const g = limpar(tag(b, ['guid', 'id']));
    if (/^https?:\/\//i.test(g)) l = g;
  }
  return l.trim();
}

function pegarImagem(b) {
  const cands = [];
  let m;
  const reMidia = /<media:(?:content|thumbnail)\b[^>]*\burl=["']([^"']+)["'][^>]*>/gi;
  while ((m = reMidia.exec(b))) cands.push(m[1]);
  const reAnexo = /<enclosure\b([^>]*)>/gi;
  while ((m = reAnexo.exec(b))) {
    const u = m[1].match(/\burl=["']([^"']+)["']/i);
    if (u && /type=["']image\//i.test(m[1])) cands.push(u[1]);
  }
  const conteudo = entidades(tag(b, ['content:encoded', 'description', 'content', 'summary']).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'));
  const reImg = /<img\b[^>]*\bsrc=["']([^"']+)["']/gi;
  while ((m = reImg.exec(conteudo))) cands.push(m[1]);
  for (let u of cands) {
    u = entidades(u).trim();
    if (u.startsWith('//')) u = 'https:' + u;
    if (u.startsWith('http://')) u = 'https://' + u.slice(7);
    if (/^https:\/\/[^\s"'<>]+$/i.test(u) && !/\.svg(\?|$)/i.test(u) && !/(pixel|tracker|feedburner|gravatar|emoji|1x1|avatar)/i.test(u)) return u;
  }
  return '';
}

function pegarData(b) {
  const s = limpar(tag(b, ['pubDate', 'dc:date', 'published', 'updated']));
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  return new Date(Math.min(t, Date.now())).toISOString();
}

function classificar(titulo, resumo) {
  const t = norm(titulo);
  const r = norm(resumo);
  const pontos = [];
  for (const [tema, regs] of Object.entries(TEMAS_RE)) {
    let p = 0;
    for (const re of regs) {
      if (re.test(t)) p += 2;
      else if (re.test(r)) p += 1;
    }
    if (p >= 2) pontos.push([tema, p]);
  }
  return pontos.sort((a, b) => b[1] - a[1]).map(([tema]) => tema);
}

function regiao(texto) {
  const t = norm(texto);
  if (RE_BRASIL.test(t)) return 'Brasil';
  if (RE_EUA.test(t)) return 'EUA';
  return 'Mundo';
}

function moedasCitadas(texto) {
  const t = norm(texto);
  return MOEDAS.filter(([, re]) => re.test(t)).map(([id]) => id).slice(0, 6);
}

async function baixar(url, ms = 20000) {
  const r = await fetch(url, {
    headers: { 'user-agent': AGENTE, accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, application/json, */*' },
    signal: AbortSignal.timeout(ms),
    redirect: 'follow',
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
}

async function lerTexto(r) {
  const buf = new Uint8Array(await r.arrayBuffer());
  const cabeca = new TextDecoder('latin1').decode(buf.slice(0, 400));
  const m = cabeca.match(/encoding=["']([\w-]+)["']/i) || (r.headers.get('content-type') || '').match(/charset=([\w-]+)/i);
  const enc = ((m && m[1]) || 'utf-8').toLowerCase();
  try { return new TextDecoder(enc).decode(buf); } catch { return new TextDecoder('utf-8').decode(buf); }
}

function lerSitemap(xml, fonte) {
  const itens = [];
  const re = /<url>([\s\S]*?)<\/url>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const b = m[1];
    if (!/<news:news>/i.test(b)) continue;
    const titulo = cortar(limpar(tag(b, ['news:title'])), 220);
    const link = limpar(tag(b, ['loc']));
    const t = Date.parse(limpar(tag(b, ['news:publication_date'])));
    if (!titulo || !/^https?:\/\//i.test(link) || !Number.isFinite(t)) continue;
    let imagem = limpar(tag(b, ['image:loc']));
    if (!/^https:\/\//i.test(imagem)) imagem = '';
    itens.push({
      id: idDe(linkLimpo(link)), titulo, resumo: '', link: linkLimpo(link), fonte,
      data: new Date(Math.min(t, Date.now())).toISOString(), imagem,
      temas: classificar(titulo, ''), moedas: moedasCitadas(titulo), regiao: regiao(titulo),
    });
  }
  return itens;
}

export function lerFeed(xml, fonte) {
  if (!/<(item|entry)\b/i.test(xml) && /<news:news>/i.test(xml)) return lerSitemap(xml, fonte);
  const itens = [];
  for (const b of blocos(xml)) {
    const titulo = cortar(limpar(tag(b, ['title'])), 220);
    const link = pegarLink(b);
    const data = pegarData(b);
    if (!titulo || !/^https?:\/\//i.test(link) || !data) continue;
    let resumo = tirarRodape(limpar(tag(b, ['description', 'summary', 'content:encoded', 'content'])), titulo);
    if (norm(resumo).startsWith(norm(titulo))) resumo = resumo.slice(titulo.length).replace(/^[\s:.–-]+/, '');
    resumo = cortar(resumo, 300);
    const texto = titulo + ' ' + resumo;
    itens.push({
      id: idDe(linkLimpo(link)),
      titulo,
      resumo,
      link: linkLimpo(link),
      fonte,
      data,
      imagem: pegarImagem(b),
      temas: classificar(titulo, resumo),
      moedas: moedasCitadas(texto),
      regiao: regiao(texto),
    });
  }
  return itens;
}

async function lerEndereco(url, nome) {
  const itens = lerFeed(await lerTexto(await baixar(url)), nome);
  return itens.sort((a, b) => b.data.localeCompare(a.data)).slice(0, MAX_POR_FONTE);
}

async function lerFonte(f) {
  try {
    const itens = await lerEndereco(f.url, f.nome);
    if (itens.length || !f.reserva) return itens;
  } catch (e) {
    if (!f.reserva) throw e;
  }
  return lerEndereco(f.reserva, f.nome);
}

async function medoGanancia() {
  const j = await (await baixar('https://api.alternative.me/fng/?limit=2', 15000)).json();
  const [hoje, ontem] = j.data || [];
  if (!hoje) return null;
  const nomes = { 'Extreme Fear': 'Medo extremo', Fear: 'Medo', Neutral: 'Neutro', Greed: 'Ganância', 'Extreme Greed': 'Ganância extrema' };
  return {
    valor: Number(hoje.value),
    classe: nomes[hoje.value_classification] || hoje.value_classification,
    ontem: ontem ? Number(ontem.value) : null,
    data: new Date(Number(hoje.timestamp) * 1000).toISOString(),
  };
}

async function emAlta() {
  const j = await (await baixar('https://api.coingecko.com/api/v3/search/trending', 15000)).json();
  return (j.coins || []).slice(0, 12).map(({ item }) => {
    const img = item.small || item.thumb || '';
    const preco = typeof item.data?.price === 'number' ? item.data.price : parseFloat(String(item.data?.price ?? '').replace(/[^0-9.e-]/gi, ''));
    return {
      id: item.id,
      nome: item.name,
      simbolo: String(item.symbol || '').toUpperCase(),
      posicao: item.market_cap_rank ?? null,
      imagem: /^https:\/\//.test(img) ? img : '',
      preco: Number.isFinite(preco) ? preco : null,
      var24: item.data?.price_change_percentage_24h?.usd ?? null,
    };
  });
}

async function lerAnterior() {
  try { return JSON.parse(await readFile(ARQUIVO, 'utf8')); } catch { return {}; }
}

async function principal() {
  const anterior = await lerAnterior();
  const resultados = await Promise.allSettled(FONTES.map(lerFonte));
  const novos = [];
  const fontes = FONTES.map((f, i) => {
    const r = resultados[i];
    if (r.status === 'fulfilled') {
      novos.push(...r.value);
      return { nome: f.nome, ok: true, itens: r.value.length };
    }
    return { nome: f.nome, ok: false, itens: 0, erro: String(r.reason?.message || r.reason).slice(0, 120) };
  });

  const porId = new Map();
  for (const n of [...novos, ...(anterior.noticias || [])]) if (n && n.id && !porId.has(n.id)) porId.set(n.id, n);
  // Limpa também as notícias guardadas nas rodadas anteriores.
  for (const n of porId.values()) {
    const limpo = tirarRodape(n.resumo, n.titulo);
    if (limpo !== n.resumo) n.resumo = limpo && !/[.!?…]$/.test(limpo) ? limpo + '…' : limpo;
  }
  const limite = Date.now() - MAX_DIAS * 864e5;
  const vistos = new Set();
  const noticias = [];
  for (const n of [...porId.values()].sort((a, b) => b.data.localeCompare(a.data))) {
    if (Date.parse(n.data) < limite) continue;
    const chave = norm(n.titulo).replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 90);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    noticias.push(n);
    if (noticias.length >= MAX_ITENS) break;
  }

  const [fg, alta] = await Promise.allSettled([medoGanancia(), emAlta()]);
  const saida = {
    versao: 1,
    geradoEm: new Date().toISOString(),
    fontes,
    medoGanancia: fg.status === 'fulfilled' && fg.value ? fg.value : anterior.medoGanancia ?? null,
    emAlta: alta.status === 'fulfilled' && alta.value?.length ? alta.value : anterior.emAlta ?? [],
    noticias,
  };
  await mkdir('dados', { recursive: true });
  await writeFile(ARQUIVO, JSON.stringify(saida) + '\n');

  for (const f of fontes) console.log(`${f.ok ? 'ok  ' : 'ERRO'} ${f.nome}: ${f.ok ? f.itens + ' notícias' : f.erro}`);
  console.log(`Medo e ganância: ${saida.medoGanancia ? saida.medoGanancia.valor + ' (' + saida.medoGanancia.classe + ')' : 'indisponível'}`);
  console.log(`Em alta: ${saida.emAlta.length} moedas · total no arquivo: ${noticias.length} notícias`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  principal().catch((e) => { console.error(e); process.exit(1); });
}
