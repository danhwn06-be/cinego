import express from 'express';
import cookieParser from 'cookie-parser';
import { pool } from './db.js'

import authRoutes from './routes/auth.js';

// Fail fast: a missing or weak secret would make every token forgeable.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    console.error('JWT_SECRET is missing or shorter than 32 characters. Check your .env file.');
    process.exit(1);
}

const app = express();

app.use(express.json());                // parse JSON request bodies
app.use(cookieParser());
app.use(express.static('frontend'));    // serve HTML/CSS/JS files from the frontend directory

app.use('/api/auth', authRoutes);

// Health check endpoint.
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ server: 'ok', db: 'ok'})
    } catch (err) {
        console.error(err); // details stay in the server log
        res.status(503).json({ server: 'ok', db: 'down' });
    }
});

// Unknown API paths get a JSON 404 instead of an HTML page.
app.use('/api', (req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND' } });
});

// Central error handler (must be registered LAST, has 4 parameters).
app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: { code: 'INVALID_JSON' } });
    }
    console.error(err); // details go to the server log, never to the client
    res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
    console.log(`CineGo is running at http://localhost:${port}`);
});