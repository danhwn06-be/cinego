import express from 'express';
import mysql from 'mysql2/promise';

const app = express();

// Pool = reusable connection cache: reuse DB connections instead of opening/closing one per request
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
});

app.use(express.json());    // parse JSON request bodies
app.use(express.static('frontend'));    // serve HTML/CSS/JS files from the frontend directory

// Health check endpoint
app.get('/api/health', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT 1 AS ok');
        res.json({ server: 'ok', db: rows[0].ok === 1 ? 'ok' : 'fail' });
    } catch (err) {
        res.status(500).json({ server: 'ok', db: 'down', error: err.message });
    }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
    console.log(`CineGo is running at http://localhost:${port}`);
});