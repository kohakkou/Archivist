import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  BINDER_CONDITIONS,
  BINDER_FINISHES,
  BINDER_SCHEMA_VERSION,
  CARD_ID_PATTERN,
  DECK_SCHEMA_VERSION,
  RECORD_KEYS,
  RECORD_LIMITS,
  TIERLIST_SCHEMA_VERSION,
  TOURNAMENT_SCHEMA_VERSION,
  WANTLIST_SCHEMA_VERSION,
  ZONE_IDS,
  createBinder,
  createDeck,
  createTierlist,
  createTournament,
  createWantlist,
  type SyncRemoteError,
} from '@ga-deckbuilder/core';
import { toError } from '../src/account/supabase-remote';
import { en } from '../src/i18n/en';

/**
 * Spec 10 §9.2: os tetos dos registros ficam em `RECORD_LIMITS` (core) e o banco repete os
 * mesmos valores num JSON (`user_records_limits()`). A definição em vigor é a da migração
 * mais nova que a recria (`20261205000000_deck_song_zone.sql`). Este teste lê
 * as migrações e falha se divergirem.
 */
const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const migration = read('supabase/migrations/20261129000000_server_side_validation.sql');
const binderMigration = read('supabase/migrations/20261203000000_user_records_binder.sql');
const songMigration = read('supabase/migrations/20261205000000_deck_song_zone.sql');
const limitsJson = (sql: string) => {
  const literal = /\$limits\$([\s\S]*?)\$limits\$::jsonb/.exec(sql)?.[1];
  expect(literal).toBeDefined();
  return JSON.parse(literal!);
};

describe('tetos dos registros: app × banco', () => {
  it('RECORD_KEYS tem exatamente os campos de cada registro', () => {
    const base = { id: 'x', name: 'X', now: '2026-12-25T00:00:00.000Z' };
    const records = {
      deck: createDeck({ ...base, format: 'STANDARD' }),
      wantlist: createWantlist(base),
      tierlist: createTierlist({
        ...base,
        subject: { kind: 'champions', filter: null },
      }),
      tournament: createTournament({ ...base, date: '2026-12-25', format: 'STANDARD' }),
      binder: createBinder(base),
    };
    for (const [kind, record] of Object.entries(records)) {
      expect(Object.keys(record).sort()).toEqual([...RECORD_KEYS[kind as 'deck']].sort());
    }
  });

  it('o JSON de user_records_limits() em vigor é igual ao do app', () => {
    expect(limitsJson(songMigration)).toEqual({
      ...RECORD_LIMITS,
      cardIdPattern: CARD_ID_PATTERN.source,
      zones: [...ZONE_IDS],
      keys: RECORD_KEYS,
      schemaVersions: {
        deck: DECK_SCHEMA_VERSION,
        wantlist: WANTLIST_SCHEMA_VERSION,
        tierlist: TIERLIST_SCHEMA_VERSION,
        tournament: TOURNAMENT_SCHEMA_VERSION,
        binder: BINDER_SCHEMA_VERSION,
      },
    });
  });

  it('o banco aceita exatamente os acabamentos e condições do app', () => {
    const list = (values: readonly string[]) => values.map((v) => `'${v}'`).join(', ');
    expect(binderMigration).toContain(`ur_one_of(e -> 'finish', array[${list(BINDER_FINISHES)}])`);
    expect(binderMigration).toContain(
      `ur_one_of(e -> 'condition', array[${list(BINDER_CONDITIONS)}])`,
    );
  });

  it('cotas de links e de imagens de prévia iguais às do app (200 por conta)', () => {
    expect(en.shortLinks.errors.limit).toContain('limit of 200 links');
    expect(migration).toContain('from public.shared_links where user_id = new.user_id) >= 200');
    expect(migration).toContain('max_files constant integer := 200;');
  });

  it('os hints novos são os que a sincronização reconhece', () => {
    const kinds = { invalid_record: 'rejected', storage_quota: 'quota', record_limit: 'quota' };
    for (const [hint, kind] of Object.entries(kinds)) {
      expect(migration).toContain(`hint = '${hint}'`);
      expect(toError({ message: 'x', hint }).kind).toBe(kind as SyncRemoteError['kind']);
    }
  });
});
