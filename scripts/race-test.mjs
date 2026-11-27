// Usage: node scripts/race-test.mjs <showtimeId> <seatId>
// Registers N throwaway users, then makes them all hold the same seat at once.
const [showtimeId, seatId] = process.argv.slice(2).map(Number);
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const CONTENDERS = 10;  // the register route allows 30 attempts per 15 minutes per IP

async function registerUser(i) {
    const res = await fetch(`${BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email: `racer${Date.now()}_${i}@example.com`,
            password:'race-test-password',
            displayName: `Racer ${i}`,
        }),
    });
    if (!res.ok) throw new Error(`register failed with status ${res.status}`);
    // Keep only "name=value" of each Set-Cookie header, like a browser would send back.
    return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

async function hold(cookie) {
    const res = await fetch(`${BASE}/api/showtimes/${showtimeId}/holds`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ seatIds: [ seatId ] }),
    });
    return res.status;
}

const cookies = [];
for (let i = 0; i < CONTENDERS; i++) cookies.push(await registerUser(i));

// All requests are fired together, without waiting for each other.
const statuses = await Promise.all(cookies.map(hold));

const winners = statuses.filter((s) => s === 201).length;
const losers = statuses.filter((s) => s === 409).length;
console.log("statuses: ", statuses.join(' '));
console.log(`winners: ${winners}, losers: ${losers}`);
console.log(winners === 1 && losers === CONTENDERS - 1 ? 'PASS' : 'FAIL');