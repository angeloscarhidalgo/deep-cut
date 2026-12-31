// The same small interface PGlite offers (query, exec, transaction, close), over a real Postgres server.
import pg from 'pg';
const types = { getTypeParser: (oid, format) => oid === 20 ? Number : oid === 1082 ? v => new Date(v + 'T00:00:00Z') : pg.types.getTypeParser(oid, format) };

export function connect(url, max = 5) {
  const pool = new pg.Pool({ connectionString: url, max, types, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
  pool.on('error', e => console.error('Idle database connection closed:', e.message));
  return {
    query: (sql, args) => pool.query(sql, args),
    exec: sql => pool.query(sql),
    async transaction(work) {
      const client = await pool.connect();
      let broken;
      try {
        await client.query('BEGIN');
        const result = await work({ query: (sql, args) => client.query(sql, args), exec: sql => client.query(sql) });
        await client.query('COMMIT');
        return result;
      } catch (e) { await client.query('ROLLBACK').catch(x => { broken = x; }); throw e; } finally { client.release(broken); }
    },
    close: () => pool.end(),
  };
}
