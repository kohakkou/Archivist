import { submitRpc, type SupabaseRpcOptions } from '../feedback/destinations';
import type { UsageStore } from './handler';

const TIMEOUT_MS = 5000;

/** Grava com `record_usage` (migração `20261128000000_usage_and_admin.sql`). */
export function createSupabaseUsageStore(options: SupabaseRpcOptions): UsageStore {
  return {
    record: (batch) =>
      submitRpc(
        options,
        'record_usage',
        { p_origin: batch.origin, p_visitor: batch.visitor, p_events: batch.events },
        TIMEOUT_MS,
      ),
  };
}
