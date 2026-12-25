/**
 * Peças comuns das imagens exportadas (deck, wantlist, tierlist e torneio), na linguagem do
 * site (`styles/ornaments.css`): fundo com as duas aguadas, moldura de filete duplo reto, o
 * atlas celeste da página inicial, títulos na serifa de leitura (Alice) com filete embaixo e
 * a Cinzel só no nome do site. O canvas não lê CSS: ao mudar os tokens ou os ornamentos,
 * atualize aqui.
 */

import { BRAND_MARK_PATH, BRAND_MARK_SIZE } from '../../ui/brand-mark-path';
import { naturalSize, resample } from './image-resample';

/** Pixels físicos por unidade lógica: a imagem exportada tem o dobro do tamanho do preset. */
export const IMAGE_SCALE = 2;

/** Tema da imagem: o mesmo par claro/escuro do site. */
export type ImageTheme = 'dark' | 'light';

/** Fontes do site: corpo (sistema), nome do site (Cinzel) e títulos (Alice). */
export interface ImageFonts {
  readonly body: string;
  readonly display: string;
  readonly heading: string;
}

/** Copia a imagem pronta para o canvas da tela e devolve a memória do rascunho. */
export function showCanvas(draft: HTMLCanvasElement, shown: HTMLCanvasElement): void {
  shown.width = draft.width;
  shown.height = draft.height;
  shown.getContext('2d')?.drawImage(draft, 0, 0);
  draft.width = draft.height = 0;
}

/** As fontes em uso na página, com alternativas para quando a variável faltar. */
export function currentImageFonts(): ImageFonts {
  const root = getComputedStyle(document.documentElement);
  return {
    body: getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif',
    display: root.getPropertyValue('--font-display').trim() || 'Georgia, serif',
    heading: root.getPropertyValue('--font-heading').trim() || 'Georgia, serif',
  };
}

/**
 * As fontes do site só são baixadas quando usadas: garante que estejam prontas para o canvas.
 * `text` decide quais recortes (latino, cirílico…) baixar.
 */
export async function loadImageFonts(fonts: ImageFonts, text: string): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load(`600 48px ${fonts.display}`),
      document.fonts.load(`400 48px ${fonts.heading}`, `${text} 0123456789`),
    ]);
  } catch {
    // Sem a fonte, o canvas usa as alternativas da pilha (Georgia, serif).
  }
}

export const CARD_RATIO = 7 / 5; // imagens oficiais 500×700

/**
 * Cores da imagem: cópia dos tokens de `styles/tokens.css` (o canvas não lê as
 * variáveis CSS de um tema que não está aplicado). Ao mudar os tokens,
 * atualize aqui.
 */
export interface Palette {
  readonly bg: string;
  /** Aguadas do fundo: dourada no alto, lavanda embaixo (`--wash-gold`, `--wash-iris`). */
  readonly washGold: string;
  readonly washIris: string;
  /** Filete interno das molduras e nervuras (`--ornament`). */
  readonly ornament: string;
  readonly surface: string;
  readonly surface2: string;
  readonly surface3: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly text: string;
  readonly muted: string;
  readonly accent: string;
  readonly accentSoft: string;
  readonly accentLine: string;
  readonly ok: string;
  readonly okSoft: string;
  /** Derrota e empate na imagem do torneio (`--error`, `--warn`). */
  readonly error: string;
  readonly warn: string;
  readonly shadow: string;
}

/** Paletas da imagem (deck, wantlist, tierlist e torneio). */
export const PALETTES: Readonly<Record<ImageTheme, Palette>> = {
  dark: {
    bg: '#10131b',
    washGold: 'rgba(217, 184, 103, 0.15)',
    washIris: 'rgba(132, 144, 234, 0.15)',
    ornament: '#434b63',
    surface: '#171b26',
    surface2: '#1f2432',
    surface3: '#282e3f',
    border: '#2b3144',
    borderStrong: '#3d455c',
    text: '#ece6d6',
    muted: '#a9a293',
    accent: '#d9b867',
    accentSoft: 'rgba(217, 184, 103, 0.14)',
    accentLine: 'rgba(217, 184, 103, 0.45)',
    ok: '#5ccb97',
    okSoft: 'rgba(92, 203, 151, 0.14)',
    error: '#f27f7f',
    warn: '#e7bd52',
    shadow: 'rgba(0, 0, 0, 0.6)',
  },
  light: {
    bg: '#f3efe6',
    washGold: 'rgba(160, 120, 30, 0.12)',
    washIris: 'rgba(90, 100, 200, 0.1)',
    ornament: '#c2b597',
    surface: '#fffdf8',
    surface2: '#f2ecdf',
    surface3: '#e8e0cd',
    border: '#ddd3bd',
    borderStrong: '#c2b597',
    text: '#211e18',
    muted: '#5b5547',
    accent: '#785b0e',
    accentSoft: 'rgba(120, 91, 14, 0.11)',
    accentLine: 'rgba(120, 91, 14, 0.4)',
    ok: '#167347',
    okSoft: 'rgba(22, 115, 71, 0.1)',
    error: '#b42f2f',
    warn: '#7a5c00',
    shadow: 'rgba(40, 30, 10, 0.3)',
  },
};

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  let cached = imageCache.get(url);
  if (!cached) {
    cached = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    imageCache.set(url, cached);
    // Falhas não ficam em cache: uma nova tentativa pode funcionar.
    void cached.then((img) => {
      if (!img) imageCache.delete(url);
    });
  }
  return cached;
}

/**
 * Cartas inteiras reduzidas com qualidade para o tamanho físico, sem repetir o trabalho para a
 * mesma carta; o cache vale só para uma renderização (não retém canvases entre exportações).
 */
export function cardSampler(scale: number) {
  const sampled = new Map<string, HTMLCanvasElement>();
  return (url: string, img: HTMLImageElement, w: number, h: number): HTMLCanvasElement => {
    const pw = Math.round(w * scale);
    const ph = Math.round(h * scale);
    const key = `${url}@${pw}x${ph}`;
    let out = sampled.get(key);
    if (!out) {
      const { w: iw, h: ih } = naturalSize(img);
      out = resample(img, { x: 0, y: 0, w: iw, h: ih }, pw, ph);
      sampled.set(key, out);
    }
    return out;
  };
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Espaçamento entre letras, onde o navegador oferece `letterSpacing` no canvas. */
export function setTracking(ctx: CanvasRenderingContext2D, px: number) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

/** Texto numa linha: reduz a fonte até `minSize` e, se preciso, corta com "…". */
export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  size: number,
  weight: number,
  family: string,
  minSize = size * 0.6,
): string {
  let current = size;
  ctx.font = `${weight} ${current}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && current > minSize) {
    current -= 1;
    ctx.font = `${weight} ${current}px ${family}`;
  }
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** Emblema do app (o desenho de `ui/BrandMark.tsx`), `size`×`size`. */
export function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  const k = size / BRAND_MARK_SIZE;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(BRAND_MARK_PATH));
  ctx.restore();
}

/** `#rrggbb` → `rgba(r, g, b, a)` (gradientes que somem na cor do fundo). */
export function withAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// ---------- Ornamentos ----------

/** Fundo da página do site: a cor do tema com a aguada dourada no alto e a lavanda embaixo. */
export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  colors: Palette,
) {
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, width, height);
  const radius = Math.max(width, Math.min(height, width * 1.8)) * 0.62;
  for (const [x, y, wash] of [
    [width * 0.9, 0, colors.washGold],
    [width * 0.05, height, colors.washIris],
  ] as const) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, wash);
    // Mesmo tom com alfa 0: `transparent` escureceria o meio do degradê em alguns navegadores.
    gradient.addColorStop(1, wash.replace(/[\d.]+\)$/, '0)'));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }
}

/** Distância da borda da imagem ao filete de fora da moldura (em unidades). */
const FRAME_INSET = 20;

/** Moldura de encadernação: filete duplo reto, dourado por fora e neutro por dentro. */
export function drawPageFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  u: number,
  colors: Palette,
) {
  for (const [inset, color, line] of [
    [FRAME_INSET * u, colors.accentLine, 1.5 * u],
    [(FRAME_INSET + 8) * u, colors.ornament, u],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, line);
    ctx.strokeRect(inset, inset, width - 2 * inset, height - 2 * inset);
  }
}

/**
 * Atlas celeste (o desenho de `Orrery`, em `ui/Ornaments.tsx`), cortado pela moldura e
 * apagando de `from` para `to` (pontos no desenho, de -200 a 200), para sumir sob o texto.
 */
export function drawOrrery(
  ctx: CanvasRenderingContext2D,
  {
    cx,
    cy,
    radius,
    from,
    to,
    opacity,
  }: {
    readonly cx: number;
    readonly cy: number;
    readonly radius: number;
    readonly from: readonly [number, number];
    readonly to: readonly [number, number];
    readonly opacity: number;
  },
  page: { readonly width: number; readonly height: number; readonly u: number },
  colors: Palette,
) {
  const inset = (FRAME_INSET + 8) * page.u;
  ctx.save();
  ctx.beginPath();
  ctx.rect(inset, inset, page.width - 2 * inset, page.height - 2 * inset);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.scale(radius / 200, radius / 200);
  ctx.globalAlpha = opacity;
  const ink = ctx.createLinearGradient(...from, ...to);
  ink.addColorStop(0, colors.accent);
  ink.addColorStop(1, withAlpha(colors.accent, 0));
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  const ring = (r: number, line: number, dash: readonly number[] = []) => {
    ctx.beginPath();
    ctx.setLineDash([...dash]);
    ctx.lineWidth = line;
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(196, 0.75);
  ring(190, 5, [0.6, 6.03]);
  ring(191.5, 8, [0.9, 32.52]);
  ring(184, 0.75);
  ring(150, 0.75);
  ring(112, 0.75, [2, 5]);
  ring(64, 0.75);
  ctx.beginPath();
  ctx.lineWidth = 0.75;
  ctx.ellipse(0, 0, 176, 62, (-24 * Math.PI) / 180, 0, Math.PI * 2);
  for (let i = 0; i < 12; i++) {
    const cell = ((i * 30 + 15) * Math.PI) / 180;
    ctx.moveTo(Math.cos(cell) * 184, Math.sin(cell) * 184);
    ctx.lineTo(Math.cos(cell) * 150, Math.sin(cell) * 150);
  }
  ctx.stroke();
  ctx.beginPath();
  // Losangos no meio de cada casa, apontando para o centro.
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const at = (r: number, side: number): [number, number] => [
      Math.cos(angle) * r - Math.sin(angle) * side,
      Math.sin(angle) * r + Math.cos(angle) * side,
    ];
    ctx.moveTo(...at(173.5, 0));
    ctx.lineTo(...at(167, 2));
    ctx.lineTo(...at(160.5, 0));
    ctx.lineTo(...at(167, -2));
    ctx.closePath();
  }
  // Os dois planetas da órbita inclinada.
  for (const [x, y, r] of [
    [161, -71, 4],
    [-155, 68, 2.5],
  ] as const) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

/** Altura ocupada por um título de seção (título, filete e o respiro abaixo dele). */
export const SECTION_TITLE_H = 49;

/**
 * Título de seção como as zonas do editor: nome na serifa de leitura, contagem dourada à
 * direita e um filete embaixo, de ponta a ponta. Devolve onde o texto do título termina.
 */
export function drawSectionTitle(
  ctx: CanvasRenderingContext2D,
  { x, y, w, label, count }: { x: number; y: number; w: number; label: string; count?: string },
  u: number,
  fonts: ImageFonts,
  colors: Palette,
): number {
  const midY = y + 19 * u;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.font = `500 ${20 * u}px ${fonts.body}`;
  ctx.fillStyle = colors.accent;
  let countW = 0;
  if (count) {
    ctx.fillText(count, x + w, midY + 1 * u);
    countW = ctx.measureText(count).width + 16 * u;
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = colors.text;
  const shown = fitText(ctx, label, w - countW, 26 * u, 400, fonts.heading, 18 * u);
  ctx.fillText(shown, x, midY);
  const end = x + ctx.measureText(shown).width;
  ctx.fillStyle = colors.border;
  ctx.fillRect(x, y + 38 * u, w, Math.max(1, 1.25 * u));
  return end;
}

/** Nervura de lombada: dois traços finos entre números, como nas fichas do site. */
export function drawRib(
  ctx: CanvasRenderingContext2D,
  x: number,
  midY: number,
  h: number,
  u: number,
  colors: Palette,
) {
  const line = Math.max(1, u);
  ctx.fillStyle = colors.ornament;
  ctx.fillRect(x - 2 * u - line / 2, midY - h / 2, line, h);
  ctx.fillRect(x + 2 * u - line / 2, midY - h / 2, line, h);
}

/** Antetítulo pequeno em versalete espaçado, como o número de chamada das fichas. */
export function drawEyebrow(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  midY: number,
  u: number,
  fonts: ImageFonts,
  colors: Palette,
) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${16 * u}px ${fonts.body}`;
  ctx.fillStyle = colors.accent;
  setTracking(ctx, 3 * u);
  ctx.fillText(text.toUpperCase(), x, midY);
  setTracking(ctx, 0);
}

/**
 * Rodapé: a marca à esquerda e os créditos à direita (ou embaixo, com `stacked`). Com o
 * número de chamada, a marca vira um ex-libris (etiqueta de posse dos livros): uma plaquinha
 * de filete duplo com o nome do site e o número.
 */
export function drawFooter(
  ctx: CanvasRenderingContext2D,
  {
    x,
    right,
    midY,
    credits,
    callNumber,
    stacked = false,
  }: {
    readonly x: number;
    readonly right: number;
    readonly midY: number;
    readonly credits: string;
    readonly callNumber?: string | undefined;
    readonly stacked?: boolean;
  },
  u: number,
  fonts: ImageFonts,
  colors: Palette,
) {
  const plate = callNumber ? 16 * u : 0;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  drawBrandMark(ctx, x - 2 * u + plate, midY - 17 * u, 32 * u, colors.accent);
  const brandX = x + 38 * u + plate;
  ctx.font = `600 ${23 * u}px ${fonts.display}`;
  setTracking(ctx, 0.5 * u);
  ctx.fillStyle = colors.text;
  ctx.fillText('Archivist', brandX, midY + 1 * u);
  let end = brandX + ctx.measureText('Archivist').width;
  setTracking(ctx, 0);
  if (callNumber) {
    ctx.font = `400 ${15 * u}px ${fonts.body}`;
    setTracking(ctx, 2 * u);
    ctx.fillStyle = colors.muted;
    ctx.fillText(callNumber, end + 20 * u, midY + 1 * u);
    end += 20 * u + ctx.measureText(callNumber).width + plate;
    setTracking(ctx, 0);
    const h = 48 * u;
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeStyle = colors.accentLine;
    ctx.strokeRect(x, midY - h / 2, end - x, h);
    ctx.strokeStyle = colors.ornament;
    ctx.strokeRect(x + 4 * u, midY - h / 2 + 4 * u, end - x - 8 * u, h - 8 * u);
  }
  ctx.fillStyle = colors.muted;
  const max = stacked ? right - x : right - end - 24 * u;
  const shown = fitText(ctx, credits, max, 17 * u, 400, fonts.body, 12 * u);
  if (stacked) ctx.fillText(shown, x, midY + 46 * u);
  else {
    ctx.textAlign = 'right';
    ctx.fillText(shown, right, midY + 1 * u);
  }
  ctx.textAlign = 'left';
}
