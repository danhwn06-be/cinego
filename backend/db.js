import mysql from 'mysql2/promise';

// A pool reuses connections instead of opening a new one per request.
export const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
});

// Run `work(conn)` inside one transaction on a dedicated connection.
// Commits if it resolves, rolls back if it throws
export async function withTransaction(work) {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const result = await work(conn);
        await conn.commit();
        return result;
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release(); // always return the connection to the pool
    }
}