import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { mkdirSync } from "node:fs";
import type { Sql } from "./contracts.js";

export class Database implements Sql {
  private pool?: Pool;
  private local?: PGlite;
  constructor(options: {
    databaseUrl?: string;
    dataDir?: string;
    name: string;
  }) {
    if (options.databaseUrl) {
      this.pool = new Pool({
        connectionString: options.databaseUrl,
        max: 10,
        connectionTimeoutMillis: 3000,
        statement_timeout: 10000,
      });
      this.pool.on("error", () =>
        console.warn("PostgreSQL idle connection interrupted"),
      );
    } else {
      if (options.dataDir && options.dataDir !== "memory://")
        mkdirSync(options.dataDir, { recursive: true, mode: 0o700 });
      this.local = new PGlite(options.dataDir ?? "memory://");
    }
  }
  async migrate(name: string, schema: string) {
    const marker =
      "CREATE TABLE IF NOT EXISTS wcp_database_owner (singleton boolean PRIMARY KEY CHECK(singleton), service text NOT NULL);";
    const claim = async (q: Sql) => {
      const [owner] = await q.query(
        "SELECT service FROM wcp_database_owner WHERE singleton=true",
      );
      if (owner) {
        if (owner.service !== name)
          throw new Error("Database belongs to another service");
        return;
      }
      const [other] = await q.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema=current_schema() AND table_type='BASE TABLE' AND table_name<>'wcp_database_owner' LIMIT 1",
      );
      if (other)
        throw new Error(
          "Database is not empty and has no CorePlatform owner marker",
        );
      await q.query(
        "INSERT INTO wcp_database_owner(singleton,service) VALUES(true,$1)",
        [name],
      );
    };
    if (this.pool) {
      const c = await this.pool.connect();
      try {
        await c.query("BEGIN");
        await c.query("SELECT pg_advisory_xact_lock(182742131)");
        await c.query(marker);
        await claim({ query: async (s, p) => (await c.query(s, p)).rows });
        await c.query(schema);
        await c.query("COMMIT");
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    } else {
      await this.local!.transaction(async (t) => {
        await t.exec(marker);
        await claim({
          query: async (s, p) => (await t.query(s, p)).rows as any,
        });
        await t.exec(schema);
      });
    }
  }
  async query<T extends Record<string, any>>(
    sql: string,
    params: any[] = [],
  ): Promise<T[]> {
    return this.pool
      ? (await this.pool.query<T>(sql, params)).rows
      : (await this.local!.query<T>(sql, params)).rows;
  }
  async tx<T>(fn: (q: Sql) => Promise<T>): Promise<T> {
    if (!this.pool)
      return this.local!.transaction((t) =>
        fn({ query: async (s, p) => (await t.query(s, p)).rows as any }),
      );
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      const out = await fn({
        query: async (s, p) => (await c.query(s, p)).rows,
      });
      await c.query("COMMIT");
      return out;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  }
  async onModuleDestroy() {
    await this.pool?.end();
    await this.local?.close();
  }
}
