import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Store } from './store.ts';

// As travas do banco repetem as regras mais importantes: um lançamento por origem e valores com o sinal certo.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, login_enc TEXT NOT NULL, login_mask TEXT NOT NULL,
  password TEXT NOT NULL, adult_at INTEGER NOT NULL, created INTEGER NOT NULL, key_type TEXT, key_enc TEXT, key_mask TEXT) STRICT;
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), at INTEGER NOT NULL, kind TEXT NOT NULL,
  amount INTEGER NOT NULL, note TEXT, ref TEXT NOT NULL, UNIQUE (kind, ref),
  CHECK ((kind IN ('saque', 'entrada') AND amount < 0) OR (kind IN ('deposito', 'premio', 'estorno') AND amount > 0))) STRICT;
CREATE TABLE IF NOT EXISTS charges (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), at INTEGER NOT NULL, amount INTEGER NOT NULL,
  code TEXT NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS payouts (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), request TEXT NOT NULL, at INTEGER NOT NULL,
  amount INTEGER NOT NULL, key_type TEXT NOT NULL, key_enc TEXT NOT NULL, key_mask TEXT NOT NULL, status TEXT NOT NULL, UNIQUE (user, request)) STRICT;
CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), at INTEGER NOT NULL, game TEXT NOT NULL,
  seed TEXT NOT NULL, goal INTEGER NOT NULL, entry INTEGER NOT NULL, paid INTEGER NOT NULL, status TEXT NOT NULL, score INTEGER NOT NULL,
  payout INTEGER NOT NULL, points INTEGER NOT NULL, day INTEGER NOT NULL, log TEXT) STRICT;
CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, at INTEGER NOT NULL, type TEXT NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS ledger_user ON ledger (user);
CREATE INDEX IF NOT EXISTS charges_user ON charges (user);
CREATE INDEX IF NOT EXISTS matches_user ON matches (user, day);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user);`;

/** Os nomes de tabela e coluna vêm só do código; os valores sempre vão como parâmetros. */
export function sqliteStore(path: string): Store & { close(): void } {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  db.exec(SCHEMA);
  const run = (sql: string, values: unknown[]) => db.prepare(sql).run(...(values as SQLInputValue[]));
  const filter = (where: object) => (Object.keys(where).length ? ` WHERE ${Object.keys(where).map((k) => `${k} = ?`).join(' AND ')}` : '');
  const store: Store = {
    tx(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    insert(table, row) {
      const keys = Object.keys(row);
      run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, Object.values(row));
    },
    update(table, id, patch) { run(`UPDATE ${table} SET ${Object.keys(patch).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...Object.values(patch), id]); },
    remove(table, id) { run(`DELETE FROM ${table} WHERE id = ?`, [id]); },
    find: (table, where) => store.list(table, where, 1)[0],
    list: (table, where, limit = 100) =>
      db.prepare(`SELECT * FROM ${table}${filter(where)} ORDER BY rowid DESC LIMIT ?`).all(...(Object.values(where) as SQLInputValue[]), limit) as never,
    sum: (table, column, where) =>
      Number(db.prepare(`SELECT COALESCE(SUM(${String(column)}), 0) AS n FROM ${table}${filter(where)}`).get(...(Object.values(where) as SQLInputValue[]))!.n),
  };
  return { ...store, close: () => db.close() };
}
