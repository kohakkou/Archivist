import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/store';
import { ErrorAlert } from '../../ui/ErrorAlert';
import { download } from './download';
import { currentImageFonts, showCanvas, type ImageFonts } from './image-kit';

/**
 * Prévia em canvas de uma imagem exportada, com o PNG para baixar e compartilhar. Memorize
 * `draw`: a prévia é refeita quando ela muda.
 */
export function useCanvasExport<R extends { readonly missingImages: readonly string[] }>(
  draw: (canvas: HTMLCanvasElement, fonts: ImageFonts) => Promise<R>,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<
    | { readonly phase: 'rendering' }
    | { readonly phase: 'ready'; readonly result: R }
    | { readonly phase: 'error'; readonly message: string }
  >({ phase: 'rendering' });
  const t = useI18n().m.exporter;

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let cancelled = false;
    setState({ phase: 'rendering' });
    // Cada geração desenha no próprio canvas: uma já cancelada não pinta por cima da nova.
    const draft = document.createElement('canvas');
    const fonts = currentImageFonts();
    document.fonts.ready
      .then(() => draw(draft, fonts))
      .then(
        (result) => {
          if (cancelled) return;
          showCanvas(draft, element);
          setState({ phase: 'ready', result });
        },
        (error: unknown) => {
          if (!cancelled) {
            setState({
              phase: 'error',
              message: error instanceof Error ? error.message : t.imageError,
            });
          }
        },
      );
    return () => {
      cancelled = true;
    };
  }, [draw, t]);

  return { canvas, state, result: state.phase === 'ready' ? state.result : null };
}

type CanvasExport = ReturnType<typeof useCanvasExport>;

/** Avisos da prévia: sem catálogo, erro ao desenhar e imagens que faltaram. */
export function CanvasAlerts({
  state,
  catalogLoaded,
}: Pick<CanvasExport, 'state'> & { readonly catalogLoaded: boolean }) {
  const t = useI18n().m.exporter;
  return (
    <>
      {!catalogLoaded && <p className="alert small">{t.noCatalog}</p>}
      <ErrorAlert message={state.phase === 'error' && state.message} />
      {state.phase === 'ready' && state.result.missingImages.length > 0 && (
        <p className="alert small" role="status">
          {t.missingImages(state.result.missingImages)}
        </p>
      )}
    </>
  );
}

/** Botões de baixar e compartilhar o PNG do canvas. */
export function CanvasActions({
  canvas,
  ready,
  name,
  fileName,
  shareFirst = false,
  onDownload,
}: Pick<CanvasExport, 'canvas'> & {
  readonly ready: boolean;
  /** Título do compartilhamento. */
  readonly name: string;
  readonly fileName: string;
  /** Compartilhar como ação principal, antes de baixar. */
  readonly shareFirst?: boolean;
  readonly onDownload?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const t = useI18n().m.exporter;
  const toBlob = () =>
    new Promise<Blob>((resolve, reject) => {
      const element = canvas.current;
      if (!element) return reject(new Error(t.imageUnavailable));
      element.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error(t.pngFailed))),
        'image/png',
      );
    });
  const canShare =
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] });
  const share = canShare && (
    <button
      type="button"
      className={shareFirst ? 'button' : 'button button--secondary'}
      disabled={!ready}
      onClick={() => {
        setError(null);
        void toBlob()
          .then((blob) =>
            navigator.share({
              files: [new File([blob], fileName, { type: 'image/png' })],
              title: name,
            }),
          )
          .catch((reason: unknown) => {
            if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
              setError(t.shareFailed);
            }
          });
      }}
    >
      {t.share}
    </button>
  );
  return (
    <>
      <div className="export-actions">
        {shareFirst && share}
        <button
          type="button"
          className={shareFirst && canShare ? 'button button--secondary' : 'button'}
          disabled={!ready}
          onClick={() => {
            setError(null);
            void toBlob().then(
              (blob) => {
                onDownload?.();
                download(blob, fileName);
              },
              (reason: unknown) => {
                console.error(reason);
                setError(t.downloadFailed);
              },
            );
          }}
        >
          {t.downloadImage}
        </button>
        {!shareFirst && share}
      </div>
      {error && <p className="alert small">{error}</p>}
    </>
  );
}
