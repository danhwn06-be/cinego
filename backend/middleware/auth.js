import jwt from 'jsonwebtoken';

export const COOKIE_NAME = "cinego_token";
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

const cookieOptions = {
    httpOnly: true,                                 // JS cannot read it (XSS protection)
    sameSite: 'lax',                                // not sent on cross-site POSTs (CSRF protection)
    secure: process.env.NODE_ENV === 'production',  // HTTPS only in production
};

export function signToken(userId) {
    return jwt.sign({ sub: String(userId) }, process.env.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: TOKEN_TTL_SECONDS,
    });
}

export function setAuthCookie(res, token) {
    res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: TOKEN_TTL_SECONDS * 1000 });
}

export function clearAuthCookie(res) {
    res.clearCookie(COOKIE_NAME, cookieOptions);
}

// Middleware: rejects the request unless it carries a valid token.
// On success it sets req.userId and passes control to the next handler.
export function requireAuth(req, res, next) {
    const token = req.cookies[COOKIE_NAME];
    if (!token) {
        return res.status(401).json({ error: { code: 'UNAUTHENTICATED'} });
    }
    try {
        // Pin the algorithm so an attacker cannot downgrade it (e.g. to "none").
        const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        req.userId = Number(payload.sub);
        next();
    } catch {
        return res.status(401).json({ error: { code: 'INVALID_TOKEN' } });
    }
}

// Like requireAuth, but anonymous requests are allowed through (req.userId stays undefined).
export function optionalAuth(req, res, next) {
    const token = req.cookies[COOKIE_NAME];
    if (token) {
        try {
            const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
            req.userId = Number(payload.sub)
        } catch {
            // An invalid token is treated as "not logged in".
        }
    }
    next();
}