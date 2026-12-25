/**
 * Tipos das respostas da API oficial (DTOs), no formato em que são RECEBIDAS.
 *
 * Fonte: documentação (https://api-docs.gatcg.com/) + respostas reais
 * inspecionadas em 2026-11-13. Divergências entre docs e respostas reais estão
 * registradas em docs/API-INTEGRATION.md. Apenas os campos consumidos (ou úteis
 * para diagnóstico) estão tipados; demais campos são ignorados pelo mapper.
 *
 * Estes tipos NÃO devem vazar para a UI: use os modelos de `@ga-deckbuilder/core`.
 */

export interface ApiMetaDto {
  commit_hash: string;
}
