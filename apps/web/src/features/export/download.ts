/*
 * Arquivo próprio (e não em export-ui.tsx): baixar um arquivo não deve carregar junto o
 * gerador de imagem da exportação.
 */

export function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Nome de arquivo seguro a partir de um nome (deck, wantlist), em qualquer alfabeto. */
export function fileBase(name: string, fallback: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return base || fallback;
}
