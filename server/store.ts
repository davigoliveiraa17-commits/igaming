// Armazenamento em tabelas simples. O mesmo código de regras usa SQLite no servidor e memória na demonstração.
type Row<T> = T & { id: string };
export interface Tables {
  users: Row<{ login: string; login_enc: string; login_mask: string; password: string; adult_at: number; created: number; key_type: string | null; key_enc: string | null; key_mask: string | null }>;
  sessions: Row<{ user: string; expires: number }>;
  ledger: Row<{ user: string; at: number; kind: string; amount: number; note: string | null; ref: string }>;
  charges: Row<{ user: string; at: number; amount: number; code: string; expires: number; status: 'pending' | 'paid' }>;
  payouts: Row<{ user: string; request: string; at: number; amount: number; key_type: string; key_enc: string; key_mask: string; status: 'processing' | 'paid' | 'failed' }>;
  matches: Row<{ user: string; at: number; game: string; seed: string; goal: number; entry: number; paid: number; status: 'open' | 'done' | 'invalid' | 'abandoned'; score: number; payout: number; points: number; day: number; log: string | null }>;
  events: Row<{ at: number; type: string }>;
}
export type Table = keyof Tables;

export interface Store {
  /** Tudo ou nada: se `fn` falhar, nenhuma mudança fica. `fn` não pode ser assíncrona. */
  tx<R>(fn: () => R): R;
  insert<T extends Table>(table: T, row: Tables[T]): void;
  update<T extends Table>(table: T, id: string, patch: Partial<Tables[T]>): void;
  remove(table: Table, id: string): void;
  find<T extends Table>(table: T, where: Partial<Tables[T]>): Tables[T] | undefined;
  /** Mais recentes primeiro. */
  list<T extends Table>(table: T, where: Partial<Tables[T]>, limit?: number): Tables[T][];
  sum<T extends Table>(table: T, column: keyof Tables[T], where: Partial<Tables[T]>): number;
}

/** Em memória, com uma cópia opcional a cada mudança. Usada na demonstração e nos testes. */
export function memoryStore(saved?: string | null, keep?: (data: string) => void): Store {
  type Data = Record<Table, Record<string, unknown>[]>;
  let data: Data = { users: [], sessions: [], ledger: [], charges: [], payouts: [], matches: [], events: [], ...(saved ? JSON.parse(saved) : {}) };
  let deep = false;
  const save = () => { if (!deep) keep?.(JSON.stringify(data)); };
  const fits = (where: object) => (row: Record<string, unknown>) => Object.entries(where).every(([k, v]) => row[k] === v);
  const store: Store = {
    tx(fn) {
      const before = structuredClone(data);
      deep = true;
      try { return fn(); } catch (e) { data = before; throw e; } finally { deep = false; save(); }
    },
    insert(table, row) {
      const same = data[table].some((r) => r.id === row.id || (table === 'users' && r.login === (row as Tables['users']).login)
        || (table === 'ledger' && r.kind === (row as Tables['ledger']).kind && r.ref === (row as Tables['ledger']).ref));
      if (same) throw new Error(`registro repetido em ${table}`);
      data[table].push({ ...row }); save();
    },
    update(table, id, patch) { Object.assign(data[table].find((r) => r.id === id) ?? {}, patch); save(); },
    remove(table, id) { data[table] = data[table].filter((r) => r.id !== id); save(); },
    find: (table, where) => store.list(table, where, 1)[0],
    list: (table, where, limit = 100) => data[table].filter(fits(where)).reverse().slice(0, limit).map((r) => ({ ...r })) as never,
    sum: (table, column, where) => data[table].filter(fits(where)).reduce((n, r) => n + (r[column as string] as number), 0),
  };
  return store;
}
