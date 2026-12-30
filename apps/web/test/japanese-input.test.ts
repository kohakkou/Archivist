import { describe, expect, test } from 'bun:test';
import { fileBase } from '../src/features/export/download';
import { isComposing } from '../src/ui/keyboard';

describe('fileBase (nome do arquivo baixado)', () => {
  test('tira acentos e pontuação', () => {
    expect(fileBase('Coração de Dragão!', 'deck')).toBe('coracao-de-dragao');
  });

  test('mantém o nome em japonês, inclusive dakuten', () => {
    expect(fileBase('大会用 デッキ', 'deck')).toBe('大会用-デッキ');
    expect(fileBase('ガード／バトル', 'deck')).toBe('ガード-バトル');
  });

  test('sem nada aproveitável, usa o nome padrão', () => {
    expect(fileBase('///', 'deck')).toBe('deck');
  });
});

describe('isComposing (teclado japonês)', () => {
  test('Enter que confirma a conversão não vale como Enter do campo', () => {
    expect(isComposing({ isComposing: true, keyCode: 13 })).toBe(true);
    // Safari: a composição já terminou, só o código denuncia.
    expect(isComposing({ isComposing: false, keyCode: 229 })).toBe(true);
    expect(isComposing({ isComposing: false, keyCode: 13 })).toBe(false);
  });
});
