import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { pool } from '../db.js';
import { signToken, setAuthCookie, clearAuthCookie, requireAuth } from '../middleware/auth.js';

const router = Router();

const BCRYPT_ROUNDS = 12;
// Used to keep login timing similar when the email does not exist (see /login).
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-password', BCRYPT_ROUNDS);

// --- Validation schemas -----------------------------------------------------------------
const email = z.string().trim().toLowerCase().email().max(254);

const registerSchema = z.object({
    email,
    // bcrypt only uses the first 72 BYTES, so we cap by bytes, not characters.
    // Vietnamese characters can take more than one byte each.
    password: z
        .string()
        .min(8)
        .refine((p) => Buffer.byteLength(p, 'utf8') <= 72),
    displayName: z.string().trim().min(1).max(60),
});

const loginSchema = z.object({
    email,
    password: z.string().min(1).max(200),
});

// Returns parsed data, or sends a 400 and returns null.
function validate(schema, body, res) {
    const result = schema.safeParse(body);
    if (result.success) return result.data;

    const fields = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', fields } });
    return null;
}

const toPublicUser = (row) => ({
    id: row.id,
    email: row.email,
    displayName: row.display_name,
});

// Brute-force protection: limit attempts per IP on register/login only.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'TOO_MANY_REQUESTS' } },
});

// --- Routes -----------------------------------------------------------------------------
router.post('/register', authLimiter, async (req, res) => {
    const data = validate(registerSchema, req.body, res);
    if (!data) return;

    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);

    try {
        const [result] = await pool.execute(
            'INSERT INTO users (email, password_hash, display_name) VALUES (?, ?, ?)',
            [data.email, passwordHash, data.displayName],
        );
        setAuthCookie(res, signToken(result.insertId));
        res.status(201).json({
            user: { id: result.insertId, email: data.email, displayName: data.displayName },
        });
    } catch (err) {
        // We do NOT "SELECT first, then INSERT": two simultaneous requests could both
        // pass the check. Instead we let UNIQUE constraint decide, then handle the error.
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: { code: 'EMAIL_TAKEN' } });
        }
        throw err;
    }
});

router.post('/login', authLimiter, async (req, res) => {
    const data = validate(loginSchema, req.body, res);
    if (!data) return;

    const [rows] = await pool.execute(
        'SELECT id, email, password_hash, display_name FROM users WHERE email = ?',
        [data.email],
    );
    const user = rows[0];

    // Always run bcrypt.compare, even for unknown emails. Otherwise a fast response
    // reveals that the email does not exist (a "timing attack" on account enumeration).
    const passwordOk = await bcrypt.compare(data.password, user ? user.password_hash : DUMMY_HASH);

    // Same error for "no such user" and "wrong password" on purpose.
    if (!user || !passwordOk) {
        return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS' } });
    }

    setAuthCookie(res, signToken(user.id));
    res.json({ user: toPublicUser(user) });
});

router.post('/logout', (req, res) => {
    clearAuthCookie(res);
    res.status(204).end();
});

// Protected route: requireAuth runs first and fills req.userId.
router.get('/me', requireAuth, async (req, res) => {
    const [rows] = await pool.execute(
        'SELECT id, email, display_name FROM users WHERE id = ?',
        [req.userId],
    );
    if (!rows[0]) {
        // Valid token but the user no longer exists.
        return res.status(401).json({ error: { code: 'UNAUTHENTICATED' } });
    }
    res.json({ user: toPublicUser(rows[0]) });
});

export default router;