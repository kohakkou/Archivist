import { useCallback, useState, type ReactNode } from 'react';
import { useI18n } from '../../i18n/store';
import { track } from '../../usage/usage';
import { currentTheme } from '../../ui/theme';
import {
  IMAGE_PRESETS,
  PRESET_ORDER,
  renderDeckImage,
  type DeckImageInput,
  type DeckImageResult,
  type ImagePreset,
} from './deck-image';
import { CanvasActions, CanvasAlerts, useCanvasExport } from './canvas-export';
import { IMAGE_SCALE, type ImageFonts, type ImageTheme } from './image-kit';

export { CopyButton } from './copy-button';

/**
 * Peças de exportação compartilhadas pelo deck e pela wantlist: copiar texto,
 * baixar arquivo e a prévia/geração da imagem (formatos, tema, aviso de
 * imagens faltando, baixar e compartilhar).
 */

/** Tema em uso no site (`ui/theme.ts`) como padrão da imagem; Nightframe usa a imagem escura. */
function currentSiteTheme(): ImageTheme {
  return currentTheme() === 'light' ? 'light' : 'dark';
}

interface ImageExportViewProps {
  /** Conteúdo da imagem do deck; a prévia é refeita quando muda. */
  readonly input?: DeckImageInput;
  /**
   * Desenho próprio no lugar do deck (ex.: tierlist). Memorize a função: a prévia
   * é refeita quando ela muda.
   */
  readonly render?: (
    canvas: HTMLCanvasElement,
    preset: ImagePreset,
    fonts: ImageFonts,
    theme: ImageTheme,
  ) => Promise<DeckImageResult>;
  /** Nome para o leitor de tela e para o compartilhamento. */
  readonly name: string;
  /** Início do nome do arquivo (sem extensão). */
  readonly fileName: string;
  /** Sem o catálogo, as imagens das cartas não estão disponíveis. */
  readonly catalogLoaded: boolean;
  /** Opções próprias (zonas, estatísticas…), entre o tema e os avisos. */
  readonly children?: ReactNode;
  /** Aviso de cartas pequenas demais (padrão: o do deck, que sugere desmarcar zonas). */
  readonly tooSmallText?: string;
  /** Observações abaixo dos avisos (ex.: "o ✓ só aparece em deck válido"). */
  readonly footnote?: ReactNode;
}

/**
 * Abaixo disto (px lógicos; o arquivo tem o dobro) a tela sugere outro formato. Um deck comum de
 * 60/12/9 sai com 64 px no post do Instagram e segue legível; no quadrado, com 43, não.
 */
const MIN_TILE_WIDTH = 56;

export function ImageExportView({
  input,
  render,
  name,
  fileName: base,
  catalogLoaded,
  children,
  tooSmallText,
  footnote,
}: ImageExportViewProps) {
  const [preset, setPreset] = useState<ImagePreset>('feed');
  const [theme, setTheme] = useState<ImageTheme>(currentSiteTheme);
  const t = useI18n().m.exporter;

  const draw = useCallback(
    (element: HTMLCanvasElement, fonts: ImageFonts) =>
      render
        ? render(element, preset, fonts, theme)
        : renderDeckImage(element, input!, preset, fonts, theme),
    [input, render, preset, theme],
  );
  const { canvas, state, result } = useCanvasExport(draw);
  const fileName = `${base}-${IMAGE_PRESETS[preset].ratio.replace(':', 'x')}.png`;
  // Tamanho real do arquivo: o preset em 2× (`IMAGE_SCALE`).
  const width = IMAGE_PRESETS[preset].width * IMAGE_SCALE;
  const height = IMAGE_PRESETS[preset].height * IMAGE_SCALE;

  return (
    <div className="export-image">
      <div className="export-image__preview">
        <canvas
          ref={canvas}
          className="export-canvas"
          style={{ aspectRatio: `${width} / ${height}` }}
          role="img"
          aria-label={t.previewLabel(name, `${width}×${height}`)}
        />
        {state.phase === 'rendering' && <p className="muted small">{t.rendering}</p>}
      </div>
      <div className="export-image__options">
        <fieldset className="export-presets">
          <legend className="field__label">{t.imageFormat}</legend>
          {PRESET_ORDER.map((p) => (
            <label key={p} className="export-preset">
              <input
                type="radio"
                name="image-preset"
                checked={preset === p}
                onChange={() => setPreset(p)}
              />
              <span>
                {t.presets[p]}
                <span className="muted small"> {IMAGE_PRESETS[p].ratio}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="export-presets">
          <legend className="field__label">{t.imageTheme}</legend>
          {(['dark', 'light'] as const).map((value) => (
            <label key={value} className="export-preset">
              <input
                type="radio"
                name="image-theme"
                checked={theme === value}
                onChange={() => setTheme(value)}
              />
              <span>{value === 'dark' ? t.themeDark : t.themeLight}</span>
            </label>
          ))}
        </fieldset>
        {children}
        <CanvasAlerts state={state} catalogLoaded={catalogLoaded} />
        {result && result.tileWidth < MIN_TILE_WIDTH && (
          <p className="alert small" role="status">
            {tooSmallText ?? t.tooSmall}
          </p>
        )}
        {footnote}
        <CanvasActions
          canvas={canvas}
          ready={result !== null}
          name={name}
          fileName={fileName}
          onDownload={() => track('feature', 'export-image')}
        />
        <p className="muted small">{t.sizeNote(`${width}×${height}`)}</p>
      </div>
    </div>
  );
}
