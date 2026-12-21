/**
 * Geração da imagem da decklist com o `<canvas>` nativo (sem dependências).
 * As imagens oficiais vêm de api.gatcg.com, que responde com
 * `Access-Control-Allow-Origin: *`; carregadas com `crossOrigin = 'anonymous'`,
 * o canvas não fica "contaminado" e pode ser exportado como PNG.
 *
 * Cabeçalho com a carta principal, grade por zona com ×N, contagens e elementos do Main Deck
 * e rodapé, na linguagem do site (peças comuns em `image-kit.ts`), com variante clara.
 *
 * Qualidade (2026-11-24): o canvas sai sempre em 2× (`IMAGE_SCALE`), com o
 * layout em unidades lógicas; as cartas são reduzidas em etapas com suavização
 * alta (`image-resample.ts`).
 */

import { elementColor } from '../stats/element-colors';
import {
  CARD_RATIO,
  IMAGE_SCALE,
  PALETTES,
  SECTION_TITLE_H,
  cardSampler,
  drawBackdrop,
  drawBrandMark,
  drawEyebrow,
  drawFooter,
  drawOrrery,
  drawPageFrame,
  drawRib,
  drawSectionTitle,
  fitText,
  loadImage,
  loadImageFonts,
  roundRect,
  setTracking,
  type ImageFonts,
  type ImageTheme,
  type Palette,
} from './image-kit';
import { prepareNames, type NameLayout } from './image-names';

export type ImagePreset = 'stories' | 'feed' | 'square' | 'wide';

/**
 * Formatos que o desenho aceita: os da exportação e o da prévia de link curto
 * (1200×630, Open Graph; spec 03), que não aparece na escolha do usuário.
 */
export type RenderPreset = ImagePreset | 'link';

/** Dimensões de cada formato; os nomes ficam nas mensagens (`exporter.presets`). */
export const IMAGE_PRESETS: Readonly<
  Record<RenderPreset, { ratio: string; width: number; height: number }>
> = {
  stories: { ratio: '9:16', width: 1080, height: 1920 },
  feed: { ratio: '4:5', width: 1080, height: 1350 },
  square: { ratio: '1:1', width: 1080, height: 1080 },
  wide: { ratio: '16:9', width: 1600, height: 900 },
  link: { ratio: '1.91:1', width: 1200, height: 630 },
};

export const PRESET_ORDER: readonly ImagePreset[] = ['stories', 'feed', 'square', 'wide'];

export interface ImageTile {
  readonly name: string;
  readonly quantity: number;
  readonly imageUrl: string | null;
  /** Linha extra sob o nome (ex.: versão pedida e observação, na wantlist). */
  readonly detail?: string | null;
}

export interface ImageSection {
  readonly label: string;
  readonly count: number;
  /** Informação extra no rótulo (ex.: pontos do sideboard). */
  readonly detail: string | null;
  readonly tiles: readonly ImageTile[];
}

export interface ImageCount {
  readonly label: string;
  readonly count: number;
  readonly note: string | null;
  /** Destaque visual (Floating Memory). */
  readonly highlight: boolean;
}

export interface ImageElement {
  /** Valor da API (ex.: `WATER`), usado para a cor. */
  readonly id: string;
  readonly label: string;
  readonly count: number;
  readonly percent: number;
}

/**
 * Painel no estilo dos sites de resultados competitivos: contagens do Main
 * Deck (Floating Memory e tipos) e elementos com %. A curva de custo fica
 * embaixo das contagens, se houver altura.
 */
export interface ImageStats {
  /** Título do painel já no idioma (ex.: "Main Deck · 60 cards"). */
  readonly title: string;
  /** Título da legenda de elementos ("Elements"). */
  readonly elementsTitle: string;
  /** "Average cost 2.1" (ou só "Cost" sem média), no idioma. */
  readonly averageLabel: string;
  readonly typesHidden: (n: number) => string;
  readonly others: (n: number) => string;
  /** Percentual no formato do idioma, com o sinal (ex.: "37%", "7.5%"). */
  readonly percent: (value: number) => string;
  readonly total: number;
  readonly unknown: number;
  readonly counts: readonly ImageCount[];
  readonly elements: readonly ImageElement[];
  readonly curve: readonly { label: string; count: number }[];
  readonly average: number | null;
}

/**
 * Painel simples de contagens (ex.: raridade na wantlist): título e blocos
 * "número + rótulo", no mesmo visual das contagens do painel de estatísticas.
 */
export interface ImageSummary {
  /** Título já no idioma (ex.: "Raridade"). */
  readonly title: string;
  readonly items: readonly ImageCount[];
  /** Rótulo do bloco "+N" quando nem todos os itens cabem. */
  readonly hidden: (n: number) => string;
}

export interface DeckImageInput {
  readonly title: string;
  /** Champion de destaque e classe (ex.: "Silvie, Slime Sovereign · Tamer"). */
  readonly subtitle: string | null;
  readonly cardCount: string;
  /** Texto do selo do cabeçalho: o formato do deck, ou "Wantlist". */
  readonly badge: string;
  /** `true` só quando a validação completa deu "válido" (selo com ✓). */
  readonly valid: boolean;
  readonly date: string;
  readonly hero: ImageTile | null;
  readonly sections: readonly ImageSection[];
  readonly stats: ImageStats | null;
  /** Painel de contagens no lugar das estatísticas (usado quando `stats` é `null`). */
  readonly summary?: ImageSummary | null;
  /** Rodapé (créditos) no idioma. */
  readonly footer: string;
  /**
   * Número de chamada do deck (`features/decks/call-number.ts`). Com ele, a marca do rodapé
   * vira um ex-libris: plaquinha de filete duplo com a marca, o nome do site e o número.
   */
  readonly callNumber?: string;
  readonly canvasUnavailable: string;
}

export interface DeckImageResult {
  /** Cartas cuja imagem não pôde ser carregada (desenhadas com o nome). */
  readonly missingImages: readonly string[];
  /** Largura final das cartas na grade, em px lógicos (para avisar se ficou pequena). */
  readonly tileWidth: number;
}

type NameFitter = ReturnType<typeof prepareNames>;

interface GridLayout {
  readonly tileW: number;
  readonly cols: number;
  readonly gapX: number;
  readonly names: NameLayout;
  /** Largura disponível para o nome sob cada carta. */
  readonly nameW: number;
  /** Altura de cada fileira por seção: a carta, os nomes daquela fileira e o vão até a próxima. */
  readonly rows: readonly (readonly number[])[];
  readonly height: number;
}

const NAME_LINE = 1.22;
const DETAIL_SCALE = 0.88;

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** Maior largura de carta que faz todas as seções caberem na área. */
function fitGrid(
  sections: readonly ImageSection[],
  fitNames: NameFitter,
  areaW: number,
  areaH: number,
  u: number,
): GridLayout {
  const layoutFor = (tileW: number, oneLine: boolean): GridLayout => {
    const gap = Math.min(12 * u, Math.max(7 * u, tileW * 0.17));
    const cols = Math.max(1, Math.floor((areaW + gap) / (tileW + gap)));
    // A sobra de largura vai para o vão entre as colunas (até 1,6× o vão normal), para a grade
    // ocupar a largura do filete. Com poucas cartas, ela fica à esquerda, sob o título.
    const spread = cols > 1 ? (areaW - cols * tileW) / (cols - 1) : gap;
    const gapX = spread <= gap * 1.6 ? spread : gap;
    const nameW = tileW + gapX - 4 * u;
    const names = oneLine
      ? { size: 9 * u, lines: new Map<string, readonly string[]>() }
      : fitNames(nameW, Math.max(13 * u, tileW * 0.1), 10.5 * u, 8 * u);
    const rows = sections.map(({ tiles }) =>
      Array.from({ length: Math.ceil(tiles.length / cols) }, (_, row) => {
        const lines = tiles
          .slice(row * cols, (row + 1) * cols)
          .map((t) => (names.lines.get(t.name)?.length ?? 1) + (t.detail ? DETAIL_SCALE : 0));
        return tileW * CARD_RATIO + 6 * u + Math.max(...lines) * names.size * NAME_LINE + gap * 0.8;
      }),
    );
    const height = sum(rows.flat()) + sections.length * SECTION_TITLE_H * u;
    return { tileW, cols, gapX, names, nameW, rows, height };
  };
  // Do maior para o menor: a altura não cresce sempre com a carta (menos colunas podem pedir uma
  // fileira a mais, e mais largura junta nomes numa linha só).
  // Com cartas demais para o formato, os nomes ficam em uma linha (cortada) para dar lugar a elas.
  const max = Math.floor(Math.min(areaW / 3, 240 * u));
  const search = (min: number, oneLine: boolean) => {
    let tileW = max;
    let layout = layoutFor(tileW, oneLine);
    while (layout.height > areaH && tileW > min) layout = layoutFor(--tileW, oneLine);
    return layout;
  };
  const layout = search(Math.floor(38 * u), false);
  return layout.height <= areaH ? layout : search(Math.floor(18 * u), true);
}

export async function renderDeckImage(
  canvas: HTMLCanvasElement,
  input: DeckImageInput,
  preset: RenderPreset,
  fonts: ImageFonts,
  theme: ImageTheme = 'dark',
  scale: number = IMAGE_SCALE,
): Promise<DeckImageResult> {
  const { width: W, height: H } = IMAGE_PRESETS[preset];
  const colors = PALETTES[theme];
  // A prévia de link (1200×630) usa o layout largo, em escala menor.
  const wide = preset === 'wide' || preset === 'link';
  const u = wide ? H / 900 : W / 1080;
  const pad = Math.round(56 * u);
  const { body: family, heading } = fonts;
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(input.canvasUnavailable);
  // Mudar width/height zera o estado do contexto: escala e suavização vêm depois.
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  await loadImageFonts(
    fonts,
    [input.title, input.stats?.title, input.summary?.title, ...input.sections.map((s) => s.label)]
      .filter(Boolean)
      .join(' '),
  );

  // Carrega todas as imagens antes de desenhar (falhas viram placeholders).
  const urls = new Set<string>();
  if (input.hero?.imageUrl) urls.add(input.hero.imageUrl);
  for (const s of input.sections) for (const t of s.tiles) if (t.imageUrl) urls.add(t.imageUrl);
  const images = new Map<string, HTMLImageElement | null>();
  await Promise.all([...urls].map(async (url) => images.set(url, await loadImage(url))));
  const missing = new Set<string>();
  const sharp = cardSampler(scale);

  // ---------- Medidas do cabeçalho ----------
  // No 16:9 o cabeçalho ocupa só a coluna da esquerda.
  const columnRight = wide ? 520 * u : W - pad;
  const heroH = Math.round((preset === 'stories' ? 330 : preset === 'square' ? 190 : 214) * u);
  const heroW = input.hero ? Math.round(heroH / CARD_RATIO) : 0;
  const textX = pad + heroW + (input.hero ? 34 * u : 0);
  const textMax = columnRight - textX;
  const titleSize = (wide ? 46 : preset === 'square' ? 50 : 62) * u;
  const eyebrowH = 32 * u;
  // Nome comprido: em vez de encolher até sumir, quebra em linhas.
  ctx.font = `400 100px ${heading}`;
  const measureTitle = (text: string) => (ctx.measureText(text).width / 100) * 1.01;
  const title = prepareNames([input.title], measureTitle)(
    textMax,
    measureTitle(input.title) * 40 * u <= textMax ? titleSize : 34 * u,
    26 * u,
    20 * u,
  );
  const titleLines = title.lines.get(input.title)!;
  const titleH = Math.max(titleSize * 1.2, titleLines.length * title.size * 1.16);
  const subtitleH = input.subtitle ? 38 * u : 0;
  const counts = layoutCounts(ctx, input.cardCount, textMax, u, family);
  const countsH = (18 + 26 * counts.rows.length) * u;
  const badgeH = 36 * u;
  // Selo do formato como na lista de decks (✓ só se a validação completa deu "válido").
  const badge = (input.valid ? '✓ ' : '') + input.badge.toUpperCase();
  const badgeFont = `700 ${16 * u}px ${family}`;
  ctx.font = badgeFont;
  setTracking(ctx, 1.2 * u);
  const badgeW = ctx.measureText(badge).width + 32 * u;
  setTracking(ctx, 0);
  const dateFont = `400 ${20 * u}px ${family}`;
  ctx.font = dateFont;
  // A data fica ao lado do selo; na coluna estreita do 16:9 pode precisar descer.
  const dateBelow = badgeW + 18 * u + ctx.measureText(input.date).width > textMax;
  const blockH = eyebrowH + titleH + subtitleH + countsH + badgeH + (dateBelow ? 40 * u : 0);
  const textTop = pad + Math.max(0, (heroH - blockH) / 2);
  const headerBottom = Math.max(pad + (input.hero ? heroH : 0), textTop + blockH);

  // ---------- Fundo ----------
  drawBackdrop(ctx, W, H, colors);
  // O atlas da página inicial: no alto à direita, como a prancha de um frontispício; no 16:9
  // (a grade ocupa a direita), atrás da carta de destaque.
  const orreryR = (preset === 'stories' ? 290 : 235) * u;
  drawOrrery(
    ctx,
    wide
      ? {
          cx: pad + heroW / 2,
          cy: pad + heroH / 2,
          radius: 190 * u,
          from: [-60, -120],
          to: [40, 170],
          opacity: 0.5,
        }
      : {
          // Termina acima do título da primeira zona.
          cx: W - 130 * u,
          cy: headerBottom + 16 * u - orreryR,
          radius: orreryR,
          from: [120, -90],
          to: [-150, 110],
          opacity: 0.55,
        },
    { width: W, height: H, u },
    colors,
  );
  drawPageFrame(ctx, W, H, u, colors);

  const cardRadius = (w: number) => Math.max(4, w * 0.045);

  const drawCard = (tile: ImageTile, x: number, y: number, w: number, featured = false) => {
    const h = w * CARD_RATIO;
    const img = tile.imageUrl ? images.get(tile.imageUrl) : null;
    if (featured) {
      ctx.save();
      ctx.shadowColor = colors.shadow;
      ctx.shadowBlur = 32 * u;
      ctx.shadowOffsetY = 12 * u;
      roundRect(ctx, x, y, w, h, cardRadius(w));
      ctx.fillStyle = colors.surface;
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    roundRect(ctx, x, y, w, h, cardRadius(w));
    ctx.clip();
    if (img && tile.imageUrl) ctx.drawImage(sharp(tile.imageUrl, img, w, h), x, y, w, h);
    else {
      missing.add(tile.name);
      ctx.fillStyle = colors.surface3;
      ctx.fillRect(x, y, w, h);
      drawBrandMark(ctx, x + w * 0.3, y + h * (featured ? 0.2 : 0.3), w * 0.4, colors.accentLine);
      // Na grade o nome já vem embaixo da carta.
      if (featured) {
        ctx.fillStyle = colors.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const name = fitText(ctx, tile.name, w * 0.9, w * 0.1, 600, family);
        ctx.fillText(name, x + w / 2, y + h * 0.66);
      }
    }
    ctx.restore();
    roundRect(ctx, x, y, w, h, cardRadius(w));
    ctx.strokeStyle = featured ? colors.accentLine : colors.border;
    ctx.lineWidth = Math.max(1, featured ? 1.5 * u : u);
    ctx.stroke();
  };

  // Quantidade como no editor (`.deck-tile__qty`): fundo da superfície, borda dourada.
  const drawQuantity = (n: number, x: number, y: number, w: number) => {
    const size = Math.max(18 * u, w * 0.2);
    ctx.font = `700 ${size * 0.62}px ${family}`;
    const text = `×${n}`;
    const bw = Math.max(size, ctx.measureText(text).width + size * 0.45);
    const bx = x + w - bw - w * 0.05;
    const by = y + w * CARD_RATIO - size - w * 0.05;
    roundRect(ctx, bx, by, bw, size, size * 0.2);
    ctx.fillStyle = colors.surface;
    ctx.fill();
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = Math.max(1, 1.25 * u);
    ctx.stroke();
    ctx.fillStyle = colors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw / 2, by + size / 2 + 1);
  };

  // ---------- Cabeçalho ----------
  if (input.hero) drawCard(input.hero, pad, pad, heroW, true);
  let ty = textTop;
  drawEyebrow(ctx, 'Grand Archive TCG', textX, ty + 10 * u, u, fonts, colors);
  ty += eyebrowH;
  ctx.fillStyle = colors.text;
  titleLines.forEach((line, i) => {
    const lineY = ty + titleH / 2 + (i - (titleLines.length - 1) / 2) * title.size * 1.16;
    ctx.fillText(fitText(ctx, line, textMax, title.size, 400, heading, title.size), textX, lineY);
  });
  ty += titleH;
  if (input.subtitle) {
    ctx.fillStyle = colors.text;
    const line = fitText(ctx, input.subtitle, textMax, 25 * u, 500, family, 18 * u);
    ctx.fillText(line, textX, ty + subtitleH / 2);
    ty += subtitleH;
  }
  drawCounts(ctx, counts, textX, ty + 17 * u, u, family, colors);
  ty += countsH;

  ctx.textAlign = 'left';
  ctx.font = badgeFont;
  setTracking(ctx, 1.2 * u);
  roundRect(ctx, textX, ty, badgeW, badgeH, badgeH / 2);
  ctx.fillStyle = input.valid ? colors.okSoft : colors.surface;
  ctx.fill();
  ctx.strokeStyle = input.valid ? colors.ok : colors.borderStrong;
  ctx.lineWidth = Math.max(1, u);
  ctx.stroke();
  ctx.fillStyle = input.valid ? colors.ok : colors.text;
  ctx.textBaseline = 'middle';
  ctx.fillText(badge, textX + 16 * u, ty + badgeH / 2 + 1);
  setTracking(ctx, 0);
  ctx.font = dateFont;
  ctx.fillStyle = colors.muted;
  if (dateBelow) ctx.fillText(input.date, textX, ty + badgeH + 28 * u);
  else ctx.fillText(input.date, textX + badgeW + 18 * u, ty + badgeH / 2 + 1);

  // ---------- Rodapé ----------
  // No 16:9 a coluna é estreita: crédito numa segunda linha.
  const footerMid = wide ? H - pad - 58 * u : H - pad - 26 * u;
  drawFooter(
    ctx,
    {
      x: pad,
      right: columnRight,
      midY: footerMid,
      credits: input.footer,
      callNumber: input.callNumber,
      stacked: wide,
    },
    u,
    fonts,
    colors,
  );

  // ---------- Painel (estatísticas ou contagens) ----------
  const panelW = columnRight - pad;
  let gridBottom = footerMid - 52 * u;
  // No 16:9 o painel fica na coluna, entre o cabeçalho (que cresce com o nome) e o rodapé.
  const columnFree = footerMid - 46 * u - (headerBottom + 34 * u);
  const panelTop = (h: number) => {
    if (wide) return headerBottom + 34 * u;
    gridBottom -= h + 18 * u;
    return footerMid - 52 * u - h;
  };
  if (input.stats) {
    const h = Math.round(
      wide ? Math.min(384 * u, columnFree) : (preset === 'square' ? 172 : 196) * u,
    );
    drawStats(ctx, input.stats, { x: pad, y: panelTop(h), w: panelW, h }, u, fonts, colors, wide);
  } else if (input.summary && input.summary.items.length > 0) {
    const maxRows = wide
      ? Math.max(1, Math.min(6, Math.floor((columnFree / u - SECTION_TITLE_H) / TILE_ROW)))
      : 2;
    const { title, items, hidden } = input.summary;
    const placed = layoutCountTiles(ctx, items, panelW, maxRows, hidden, u, fonts);
    const h = SECTION_TITLE_H * u + rowsOf(placed) * TILE_ROW * u;
    const y = panelTop(h);
    drawSectionTitle(ctx, { x: pad, y, w: panelW, label: title }, u, fonts, colors);
    drawCountTiles(ctx, placed, pad, y + SECTION_TITLE_H * u, u, fonts, colors);
  }

  // ---------- Grade de cartas por zona ----------
  const gridX = wide ? 564 * u : pad;
  const gridY = wide ? pad - 6 * u : headerBottom + 26 * u;
  const gridW = W - pad - gridX;
  const gridH = (wide ? H - pad + 10 * u : gridBottom) - gridY;
  ctx.font = `500 100px ${family}`;
  const fitNames = prepareNames(
    input.sections.flatMap((s) => s.tiles.map((t) => t.name)),
    // 1% de folga: a largura não escala exatamente com o tamanho da fonte.
    (text) => (ctx.measureText(text).width / 100) * 1.01,
  );
  const layout = fitGrid(input.sections, fitNames, gridW, gridH, u);
  const { tileW, cols, gapX, names, nameW } = layout;
  // A sobra de altura vai para os vãos entre as zonas, até um limite; o resto fica embaixo.
  const slack = Math.max(0, gridH - layout.height) / Math.max(1, input.sections.length);
  const between = Math.min(slack, 28 * u);
  let y = gridY;
  input.sections.forEach((section, index) => {
    drawSectionTitle(
      ctx,
      {
        x: gridX,
        y,
        w: gridW,
        label: section.label,
        count: section.detail ? `${section.count} · ${section.detail}` : String(section.count),
      },
      u,
      fonts,
      colors,
    );
    const rows = layout.rows[index]!;
    const top = y + SECTION_TITLE_H * u;
    section.tiles.forEach((tile, i) => {
      const x = gridX + (i % cols) * (tileW + gapX);
      const cardY = top + sum(rows.slice(0, Math.floor(i / cols)));
      drawCard(tile, x, cardY, tileW);
      drawQuantity(tile.quantity, x, cardY, tileW);
      const center = x + tileW / 2;
      let textY = cardY + tileW * CARD_RATIO + 6 * u;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = colors.text;
      for (const line of names.lines.get(tile.name) ?? [tile.name]) {
        ctx.fillText(fitText(ctx, line, nameW, names.size, 500, family, names.size), center, textY);
        textY += names.size * NAME_LINE;
      }
      if (tile.detail) {
        const size = names.size * DETAIL_SCALE;
        ctx.fillStyle = colors.muted;
        ctx.fillText(
          fitText(ctx, tile.detail, nameW, size, 500, family, size * 0.75),
          center,
          textY,
        );
      }
    });
    y = top + sum(rows) + between;
  });

  return { missingImages: [...missing], tileWidth: tileW };
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface CountsLayout {
  readonly size: number;
  readonly rows: readonly (readonly string[])[];
}

/** Vão entre duas contagens, onde fica a nervura. */
const COUNTS_GAP = 26;

/** Contagens por zona ("12 Material · 60 Main") numa linha; se não couberem, em mais de uma. */
function layoutCounts(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  u: number,
  family: string,
): CountsLayout {
  const parts = text.split(' · ');
  const width = (items: readonly string[], size: number) => {
    ctx.font = `400 ${size}px ${family}`;
    return (
      sum(items.map((item) => ctx.measureText(item).width)) + COUNTS_GAP * u * (items.length - 1)
    );
  };
  let size = 22 * u;
  while (width(parts, size) > maxW && size > 16 * u) size -= 0.5 * u;
  const rows: string[][] = [[]];
  for (const part of parts) {
    const row = rows.at(-1)!;
    if (row.length > 0 && width([...row, part], size) > maxW) rows.push([part]);
    else row.push(part);
  }
  return { size, rows };
}

/** Desenha as contagens separadas por nervuras, como na ficha do deck. */
function drawCounts(
  ctx: CanvasRenderingContext2D,
  { size, rows }: CountsLayout,
  x: number,
  midY: number,
  u: number,
  family: string,
  colors: Palette,
) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${size}px ${family}`;
  rows.forEach((row, line) => {
    const y = midY + line * 26 * u;
    let cx = x;
    row.forEach((part, i) => {
      if (i > 0) {
        drawRib(ctx, cx + (COUNTS_GAP / 2) * u, y - 1 * u, 20 * u, u, colors);
        cx += COUNTS_GAP * u;
      }
      ctx.fillStyle = colors.muted;
      ctx.fillText(part, cx, y);
      cx += ctx.measureText(part).width;
    });
  });
}

/** Painel do Main Deck: seção com filete (como as zonas), contagens, elementos e a curva. */
function drawStats(
  ctx: CanvasRenderingContext2D,
  stats: ImageStats,
  { x: left, y, w, h }: Box,
  u: number,
  fonts: ImageFonts,
  colors: Palette,
  stacked: boolean,
) {
  const { body: family } = fonts;
  const right = left + w;
  drawSectionTitle(ctx, { x: left, y, w, label: stats.title }, u, fonts, colors);
  const bodyTop = y + (SECTION_TITLE_H + 2) * u;
  const bodyBottom = y + h;

  // Contagens (Floating Memory + tipos): "37 Ally" entre nervuras, quebrando linha; o que não
  // couber vira "+N". Embaixo delas (no 16:9, embaixo de tudo), a curva de custo.
  const countsW = stacked ? w : w * 0.5;
  // No 16:9 sobra altura para o título, a barra e até três linhas de legenda dos elementos.
  const legendH = 67 + 24 * Math.min(3, Math.ceil(stats.elements.length / 3));
  const reserved = (stacked ? legendH + CURVE_H : 0) * u;
  const maxRows = Math.max(1, Math.floor((bodyBottom - bodyTop - reserved) / (TILE_ROW * u)));
  const placed = layoutCountTiles(
    ctx,
    stats.counts,
    countsW,
    Math.min(3, maxRows),
    stats.typesHidden,
    u,
    fonts,
  );
  drawCountTiles(ctx, placed, left, bodyTop, u, fonts, colors);
  const countsBottom = bodyTop + rowsOf(placed) * TILE_ROW * u;
  const curveH = stacked ? CURVE_H * u : Math.min(CURVE_H * u, bodyBottom - countsBottom);
  const curveTop = bodyBottom - curveH;
  // Com mais de uma linha de contagens pode não sobrar altura para a curva fora do 16:9.
  if (curveH >= 60 * u)
    drawCurve(ctx, stats, { x: left, y: curveTop, w: countsW, h: curveH }, u, family, colors);
  const legendBottom = stacked ? curveTop - 12 * u : bodyBottom;

  // Elementos: barra empilhada + legenda com contagem e %.
  const ex = stacked ? left : left + countsW + 28 * u;
  const ey = stacked ? countsBottom + 8 * u : bodyTop + 4 * u;
  const ew = right - ex;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${15 * u}px ${family}`;
  ctx.fillStyle = colors.muted;
  ctx.fillText(stats.elementsTitle, ex, ey);
  const barY = ey + 25 * u;
  const barH = 10 * u;
  const totalElements = stats.elements.reduce((s, e) => s + e.count, 0);
  if (totalElements > 0) {
    ctx.save();
    roundRect(ctx, ex, barY, ew, barH, 2 * u);
    ctx.clip();
    let bx = ex;
    for (const element of stats.elements) {
      const segment = (ew * element.count) / totalElements;
      ctx.fillStyle = elementColor(element.id);
      ctx.fillRect(bx, barY, segment, barH);
      bx += segment;
    }
    ctx.restore();
  }
  // Legenda: "● Nome  N · %" por elemento, em colunas se faltar altura; o que
  // não couber vira "+N outros".
  const legendTop = barY + barH + 12 * u;
  const legendRows = Math.max(1, Math.floor((legendBottom - legendTop + 4 * u) / (24 * u)));
  const legendCols = Math.max(1, Math.min(3, Math.ceil(stats.elements.length / legendRows)));
  // Com a legenda ocupando todas as linhas, a sobra do arredondamento vira entrelinha (até
  // 32 px), para o painel não ficar com o dobro de folga embaixo.
  const usedRows = Math.min(legendRows, Math.ceil(stats.elements.length / legendCols));
  const lineH =
    usedRows === legendRows && legendRows > 1
      ? Math.min(32 * u, (legendBottom - legendTop + 4 * u) / legendRows)
      : 24 * u;
  const capacity = legendRows * legendCols;
  const overflow = stats.elements.length > capacity;
  const legend = overflow ? stats.elements.slice(0, capacity - 1) : stats.elements;
  const colW = ew / legendCols;
  const slot = (i: number) => ({
    lx: ex + Math.floor(i / legendRows) * colW,
    ly: legendTop + (i % legendRows) * lineH,
  });
  legend.forEach((element, i) => {
    const { lx, ly } = slot(i);
    ctx.fillStyle = elementColor(element.id);
    ctx.beginPath();
    ctx.arc(lx + 6 * u, ly + 9 * u, 6 * u, 0, Math.PI * 2);
    ctx.fill();
    // Contorno para as cores claras (ex.: Exalted) não sumirem no tema claro.
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = Math.max(1, u);
    ctx.stroke();
    const pct = stats.percent(element.percent);
    const numbers = `${element.count} · ${pct}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `500 ${15 * u}px ${family}`;
    const numbersW = ctx.measureText(numbers).width;
    const labelMax = colW - 18 * u - numbersW - 18 * u;
    ctx.fillStyle = colors.text;
    const label = fitText(ctx, element.label, labelMax, 15 * u, 600, family, 12 * u);
    ctx.fillText(label, lx + 18 * u, ly);
    const labelW = ctx.measureText(label).width;
    ctx.font = `500 ${15 * u}px ${family}`;
    ctx.fillStyle = colors.muted;
    ctx.fillText(numbers, lx + 18 * u + labelW + 8 * u, ly);
  });
  if (overflow) {
    const { lx, ly } = slot(capacity - 1);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `500 ${15 * u}px ${family}`;
    ctx.fillStyle = colors.muted;
    ctx.fillText(stats.others(stats.elements.length - legend.length), lx + 18 * u, ly);
  }
}

/** Altura (máxima) da curva de custo no painel, com o título e os rótulos. */
const CURVE_H = 86;

/** Curva de custo: barras douradas sobre uma grade fina, como no painel do site. */
function drawCurve(
  ctx: CanvasRenderingContext2D,
  stats: ImageStats,
  { x, y, w, h }: Box,
  u: number,
  family: string,
  colors: Palette,
) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${15 * u}px ${family}`;
  ctx.fillStyle = colors.muted;
  ctx.fillText(stats.averageLabel, x, y);
  const top = y + 25 * u;
  const baseline = y + h - 17 * u;
  const line = Math.max(1, u);
  ctx.fillStyle = colors.border;
  for (let i = 0; i <= 2; i++) ctx.fillRect(x, top + ((baseline - top) * i) / 2, w, line);
  const max = Math.max(1, ...stats.curve.map((b) => b.count));
  const slot = w / Math.max(1, stats.curve.length);
  stats.curve.forEach((b, i) => {
    const center = x + (i + 0.5) * slot;
    const bh = ((baseline - top) * b.count) / max;
    if (b.count > 0) {
      ctx.fillStyle = colors.accent;
      ctx.fillRect(center - slot * 0.31, baseline - bh, slot * 0.62, Math.max(2 * u, bh));
    }
    ctx.textAlign = 'center';
    ctx.font = `500 ${12 * u}px ${family}`;
    ctx.fillStyle = colors.muted;
    ctx.fillText(b.label, center, baseline + 5 * u);
  });
}

// ---------- Contagens ("37 Ally"), compartilhadas pelos painéis ----------

/** Altura de uma linha de contagens e o vão entre duas, onde fica a nervura. */
const TILE_ROW = 46;
const TILE_GAP = 30;

interface PlacedTile {
  readonly item: ImageCount;
  readonly x: number;
  readonly row: number;
  readonly width: number;
  readonly numberW: number;
}

const rowsOf = (placed: readonly PlacedTile[]) => Math.max(1, (placed.at(-1)?.row ?? 0) + 1);

/**
 * Contagens de largura variável, quebrando linha dentro de `width`; o que não couber
 * em `maxRows` linhas vira "+N" (`hidden`).
 */
function layoutCountTiles(
  ctx: CanvasRenderingContext2D,
  items: readonly ImageCount[],
  width: number,
  maxRows: number,
  hidden: (n: number) => string,
  u: number,
  { body, heading }: ImageFonts,
): PlacedTile[] {
  const measure = (item: ImageCount) => {
    ctx.font = `400 ${32 * u}px ${heading}`;
    const numberW = ctx.measureText(String(item.count)).width;
    ctx.font = `500 ${16 * u}px ${body}`;
    let textW = ctx.measureText(item.label).width;
    if (item.note) {
      ctx.font = `500 ${13 * u}px ${body}`;
      textW = Math.max(textW, ctx.measureText(item.note).width);
    }
    return { numberW, width: Math.min(width, numberW + 9 * u + textW) };
  };
  const tryLayout = (list: readonly ImageCount[]): PlacedTile[] | null => {
    const out: PlacedTile[] = [];
    let cx = 0;
    let row = 0;
    for (const item of list) {
      const m = measure(item);
      if (cx > 0 && cx + m.width > width) {
        cx = 0;
        row += 1;
      }
      if (row >= maxRows) return null;
      out.push({ item, x: cx, row, width: m.width, numberW: m.numberW });
      cx += m.width + TILE_GAP * u;
    }
    return out;
  };
  let placed = tryLayout(items);
  for (let keep = items.length - 1; !placed && keep >= 0; keep--) {
    const rest = items.length - keep;
    placed = tryLayout([
      ...items.slice(0, keep),
      { label: hidden(rest), count: rest, note: null, highlight: false },
    ]);
  }
  return placed ?? [];
}

/** Desenha as contagens a partir de (`left`, `top`). */
function drawCountTiles(
  ctx: CanvasRenderingContext2D,
  placed: readonly PlacedTile[],
  left: number,
  top: number,
  u: number,
  { body, heading }: ImageFonts,
  colors: Palette,
) {
  for (const { item, x, row, width, numberW } of placed) {
    const tx = left + x;
    const midY = top + (row + 0.5) * TILE_ROW * u - 4 * u;
    if (x > 0) drawRib(ctx, tx - (TILE_GAP / 2) * u, midY, 26 * u, u, colors);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${32 * u}px ${heading}`;
    ctx.fillStyle = item.highlight ? colors.accent : colors.text;
    ctx.fillText(String(item.count), tx, midY);
    const textX = tx + numberW + 9 * u;
    const textMax = tx + width - textX + 1;
    ctx.fillStyle = item.highlight ? colors.text : colors.muted;
    const labelY = item.note ? midY - 9 * u : midY + 2 * u;
    ctx.fillText(fitText(ctx, item.label, textMax, 16 * u, 500, body), textX, labelY);
    if (item.note) {
      ctx.fillStyle = colors.muted;
      ctx.fillText(fitText(ctx, item.note, textMax, 13 * u, 500, body), textX, midY + 11 * u);
    }
  }
}
