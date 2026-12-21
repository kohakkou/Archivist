import { tierTextColor } from '@ga-deckbuilder/core';
import { IMAGE_PRESETS, type DeckImageResult, type ImagePreset } from '../export/deck-image';
import {
  CARD_RATIO,
  IMAGE_SCALE,
  PALETTES,
  cardSampler,
  drawBackdrop,
  drawEyebrow,
  drawFooter,
  drawOrrery,
  drawPageFrame,
  fitText,
  loadImage,
  loadImageFonts,
  roundRect,
  type ImageFonts,
  type ImageTheme,
} from '../export/image-kit';

/**
 * Imagem da tierlist (spec 04): mesmos formatos, temas, escala 2× e redução em
 * etapas da imagem do deck. Título, uma linha por tier (rótulo colorido e
 * cartas) e o rodapé do site. Um tier com muitas cartas quebra em várias
 * linhas; o tamanho das cartas diminui até tudo caber (sem cortes).
 */

export interface TierImageRow {
  readonly label: string;
  /** Cor do rótulo (`#rrggbb`); o texto é preto ou branco, o de maior contraste. */
  readonly color: string;
  readonly cards: readonly { readonly name: string; readonly imageUrl: string | null }[];
}

export interface TierlistImageInput {
  readonly title: string;
  /** Linha sob o título (ex.: "Champions · 42 cartas"). */
  readonly subtitle: string;
  readonly eyebrow: string;
  readonly rows: readonly TierImageRow[];
  readonly footer: string;
  readonly canvasUnavailable: string;
}

const MIN_CARD = 18;
const MAX_CARD = 150;

/** Maior largura de carta em que todas as linhas cabem na altura disponível. */
function fitCardWidth(
  counts: readonly number[],
  areaW: number,
  areaH: number,
  gap: number,
  rowGap: number,
): number {
  for (let w = MAX_CARD; w > MIN_CARD; w--) {
    const perRow = Math.max(1, Math.floor((areaW + gap) / (w + gap)));
    const h = w * CARD_RATIO;
    const total = counts.reduce(
      (sum, n) => sum + Math.max(1, Math.ceil(n / perRow)) * (h + gap) - gap,
      rowGap * (counts.length - 1),
    );
    if (total <= areaH) return w;
  }
  return MIN_CARD;
}

export async function renderTierlistImage(
  canvas: HTMLCanvasElement,
  input: TierlistImageInput,
  preset: ImagePreset,
  fonts: ImageFonts,
  theme: ImageTheme = 'dark',
  scale: number = IMAGE_SCALE,
): Promise<DeckImageResult> {
  const { width: W, height: H } = IMAGE_PRESETS[preset];
  const colors = PALETTES[theme];
  const u = preset === 'wide' ? H / 900 : W / 1080;
  const pad = Math.round(56 * u);
  const { body: family, heading } = fonts;
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(input.canvasUnavailable);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  await loadImageFonts(fonts, input.title);

  const urls = new Set(
    input.rows.flatMap((r) => r.cards.flatMap((c) => (c.imageUrl ? [c.imageUrl] : []))),
  );
  const images = new Map<string, HTMLImageElement | null>();
  await Promise.all([...urls].map(async (url) => images.set(url, await loadImage(url))));
  const missing = new Set<string>();
  const sharp = cardSampler(scale);

  // ---------- Fundo e moldura ----------
  drawBackdrop(ctx, W, H, colors);
  drawOrrery(
    ctx,
    {
      cx: W - 130 * u,
      // Termina onde começa a primeira linha.
      cy: 0,
      radius: 208 * u,
      from: [120, -90],
      to: [-150, 110],
      opacity: 0.55,
    },
    { width: W, height: H, u },
    colors,
  );
  drawPageFrame(ctx, W, H, u, colors);

  // ---------- Cabeçalho ----------
  let y = pad;
  drawEyebrow(ctx, input.eyebrow, pad, y + 10 * u, u, fonts, colors);
  y += 32 * u;
  const titleSize = 58 * u;
  ctx.fillStyle = colors.text;
  const title = fitText(ctx, input.title, W - 2 * pad, titleSize, 400, heading);
  ctx.fillText(title, pad, y + titleSize * 0.6);
  y += titleSize * 1.2;
  ctx.fillStyle = colors.muted;
  ctx.fillText(fitText(ctx, input.subtitle, W - 2 * pad, 22 * u, 400, family), pad, y + 14 * u);
  y += 52 * u;

  // ---------- Linhas ----------
  const footerH = 58 * u;
  const areaTop = y;
  const areaH = H - pad - footerH - areaTop;
  const labelW = Math.round(110 * u);
  const labelGap = 14 * u;
  const gap = Math.max(3, 6 * u);
  const rowGap = 12 * u;
  const cardsX = pad + labelW + labelGap;
  const cardsW = W - pad - cardsX;
  const w = fitCardWidth(
    input.rows.map((r) => r.cards.length),
    cardsW,
    areaH,
    gap,
    rowGap,
  );
  const h = w * CARD_RATIO;
  const perRow = Math.max(1, Math.floor((cardsW + gap) / (w + gap)));
  const radius = Math.max(3, w * 0.045);

  for (const row of input.rows) {
    const lines = Math.max(1, Math.ceil(row.cards.length / perRow));
    const rowH = lines * (h + gap) - gap;
    // Rótulo: bloco colorido da altura da linha.
    roundRect(ctx, pad, y, labelW, rowH, 4 * u);
    ctx.fillStyle = row.color;
    ctx.fill();
    ctx.fillStyle = tierTextColor(row.color);
    ctx.textAlign = 'center';
    const labelSize = Math.min(44 * u, rowH * 0.5);
    ctx.fillText(
      fitText(ctx, row.label, labelW - 12 * u, labelSize, 700, family, 12 * u),
      pad + labelW / 2,
      y + rowH / 2,
    );
    // Faixa das cartas.
    roundRect(ctx, cardsX - 6 * u, y, cardsW + 6 * u, rowH, 4 * u);
    ctx.fillStyle = colors.surface;
    ctx.fill();
    row.cards.forEach((card, i) => {
      const cx = cardsX + (i % perRow) * (w + gap);
      const cy = y + Math.floor(i / perRow) * (h + gap);
      const img = card.imageUrl ? images.get(card.imageUrl) : null;
      ctx.save();
      roundRect(ctx, cx, cy, w, h, radius);
      ctx.clip();
      if (img && card.imageUrl) ctx.drawImage(sharp(card.imageUrl, img, w, h), cx, cy, w, h);
      else {
        missing.add(card.name);
        ctx.fillStyle = colors.surface3;
        ctx.fillRect(cx, cy, w, h);
        ctx.fillStyle = colors.muted;
        ctx.textAlign = 'center';
        ctx.fillText(
          fitText(ctx, card.name, w * 0.9, w * 0.14, 600, family),
          cx + w / 2,
          cy + h / 2,
        );
      }
      ctx.restore();
    });
    y += rowH + rowGap;
  }

  // ---------- Rodapé ----------
  drawFooter(
    ctx,
    { x: pad, right: W - pad, midY: H - pad - 14 * u, credits: input.footer },
    u,
    fonts,
    colors,
  );

  return { missingImages: [...missing], tileWidth: w };
}
