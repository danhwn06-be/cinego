import { Router } from "express";
import { z } from "zod";
import { pool, withTransaction } from '../db.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { HttpError } from "../lib/errors.js";
import { parseOrThrow } from "../lib/validate.js";
import { priceBreakdown } from "../services/pricing.js";

const router = Router();

const HOLD_MINUTES = Number(process.env.HOLD_MINUTES ?? 10);
const MAX_SEATS_PER_HOLD = 8;

const holdSchema = z.object({
    seatIds: z
        .array(z.number().int().positive())
        .min(1)
        .max(MAX_SEATS_PER_HOLD)
        .refine((ids) => new Set(ids).size === ids.length), // no duplicates
});

function parseShowtimeId(raw) {
    const id = Number(raw);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'NOT_FOUND');
    return id;
}

// GET /api/showtimes/:id/seats
// Public. If the caller is logged in, their own held seats are marked "mine".
router.get('/:id/seats', optionalAuth, async (req, res) => {
    const showtimeId = parseShowtimeId(req.params.id);

    const [infoRows] = await pool.execute(
        `SELECT st.id, st.format, st.audio, st.price_vnd,
                DATE_FORMAT(st.starts_at, '%Y-%m-%dT%H:%i:%s+07:00') AS starts_at,
                m.title AS movie_title, c.name AS cinema_name, a.name AS auditorium_name
        FROM showtimes st
        JOIN movies m ON m.id = st.movie_id
        JOIN auditoriums a ON a.id = st.auditorium_id
        JOIN cinemas c ON c.id = a.cinema_id
        WHERE st.id = ?`,
        [showtimeId],
    );
    const info = infoRows[0];
    if (!info) throw new HttpError(404, 'NOT_FOUND');

    // The expires_at condition lives in the JOIN, so expired holds count as free seats
    // even if the cleanup job has not deleted them yet (lazy expiry).
    const [seatRows] = await pool.execute(
        `SELECT s.id, s.row_label, s.seat_number, s.seat_type,
                h.user_id AS holder_id,
                TIMESTAMPDIFF(SECOND, NOW(), h.expires_at) AS seconds_left
        FROM showtimes st
        JOIN seats s ON s.auditorium_id = st.auditorium_id
        LEFT JOIN seat_holds h
            ON h.seat_id = s.id AND h.showtime_id = st.id AND h.expires_at > NOW()
        WHERE st.id = ?
        ORDER BY s.row_label, s.seat_number`,
        [showtimeId],
    );

    const seats = seatRows.map((row) => {
        let status = 'available';
        if (row.holder_id !== null) status = row.holder_id === req.userId ? 'mine' : 'held';
        return { id: row.id, row: row.row_label, number: row.seat_number, type: row.seat_type, status };
    });

    // We expose only "held", never WHO holds a seat (privacy).
    const mine = seatRows.filter((row) => row.holder_id === req.userId);
    const myHold = mine.length
        ? {
            seatIds: mine.map((row) => row.id),
            secondsLeft: Math.min(...mine.map((row) => Number(row.seconds_left))),
            pricing: priceBreakdown(info.price_vnd, mine.map((row) => row.seat_type)),
        }
        : null;

    res.json({
        showtime: {
            id: info.id,
            movieTitle: info.movie_title,
            cinemaName: info.cinema_name,
            auditoriumName: info.auditorium_name,
            startsAt: info.starts_at,
            format: info.format,
            audio: info.audio,
            basePriceVnd: info.price_vnd,
        },
        seats,
        myHold,
    });
});

// POST /api/showtimes/:id/holds    body: { seatIds: [...] }
// Replaces the caller's holds for this showtime with the given seats, atomically.
router.post('/:id/holds', requireAuth, async (req, res) => {
    const showtimeId = parseShowtimeId(req.params.id);
    const { seatIds } = parseOrThrow(holdSchema, req.body);

    const myHold = await withTransaction(async (conn) => {
        // Layer 1: lock the showtime row. Concurrent hold requests for the same showtime
        // queue up here, so the steps bolow never interleave with each other.
        const [showtimeRows] = await conn.execute(
            `SELECT auditorium_id, price_vnd, starts_at > NOW() AS upcoming
                FROM showtimes WHERE id = ? FOR UPDATE`,
            [showtimeId],
        );
        const showtime = showtimeRows[0];
        if (!showtime) throw new HttpError(404, 'NOT_FOUND');
        if (!showtime.upcoming) throw new HttpError(409, 'SHOWTIME_STARTED');

        // Every requested seat must exist AND belong to this showtime's auditorium.
        // (query, not execute: we need the array expanded into IN (?, ?, ...))
        const [seatRows] = await conn.query(
            'SELECT id, seat_type FROM seats WHERE auditorium_id = ? AND id IN (?)',
            [showtime.auditorium_id, seatIds],
        );
        if (seatRows.length !== seatIds.length) throw new HttpError(400, 'INVALID_SEATS');

        // Replace semantics: drop my previous holds, plus anything already expired.
        await conn.execute('DELETE FROM seat_holds WHERE showtime_id = ? AND user_id = ?', [
            showtimeId,
            req.userId,
        ]);
        await conn.execute('DELETE FROM seat_holds WHERE showtime_id = ? AND expires_at <= NOW()', [
            showtimeId,
        ]);

        // Layer 2: explicit conflict check, so we can tell the client which seats were lost.
        const [taken] = await conn.query(
            'SELECT seat_id FROM seat_holds WHERE showtime_id = ? AND seat_id IN (?)',
            [showtimeId, seatIds],
        );
        if (taken.length > 0) {
            // Throwing triggers ROLLBACK: the caller's previous holds come back untouched.
            throw new HttpError(409, 'SEATS_UNAVAILABLE', { seatIds: taken.map((row) => row.seat_id) });
        }

        // Layer 3: the UNIQUE(showtime_id, seat_id) constraint is the last line of defense.
        try {
            for (const seatId of seatIds) {
                // query with literal values is fine here: all inputs are validated integers.
                await conn.query(
                    `INSERT INTO seat_holds (showtime_id, seat_id, user_id, expires_at)
                    VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
                    [showtimeId, seatId, req.userId, HOLD_MINUTES],
                );
            }
        } catch (err) {
            if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'SEATS_UNAVAILABLE');
            throw err;
        }

        return {
            seatIds,
            secondsLeft: HOLD_MINUTES * 60,
            pricing: priceBreakdown(showtime.price_vnd, seatRows.map((row) => row.seat_type)),
        };
    });

    res.status(201).json({ myHold });
});

// DELETE /api/showtimes/:id/holds: release all of my holds for this showtimes.
router.delete('/:id/holds', requireAuth, async (req, res) => {
    const showtimeId = parseShowtimeId(req.params.id);
    await pool.execute('DELETE FROM seat_holds WHERE showtimes_id = ? AND user_id = ?', [
        showtimeId,
        req.userId,
    ]);
    res.status(204).end();
});

export default router;