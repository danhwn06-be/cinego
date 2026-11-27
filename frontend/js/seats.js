import { api, ApiError } from './api.js';
import { messageFor, NETWORK_ERROR_MESSAGE } from './messages.js';
import { renderAuthNav } from './nav.js';

const MAX_SEATS = 8;    // display-side limit only. The server enforces the real one.
const POLL_MS = 5000;   // we poll for now. Later we can push updates with SSE.

const showtimeId = Number(new URLSearchParams(window.location.search).get('showtime'));

const infoEl = document.getElementById('showtime-info');
const mapEl = document.getElementById('seat-map');
const summaryEl = document.getElementById('summary');
const timerEl = document.getElementById('timer');
const errorEl = document.getElementById('page-error');
const holdButton = document.getElementById('hold-button');
const releaseButton = document.getElementById('release-button');

let data = null;            // last response from the server 
let selected = new Set();   // seat ids the user has clicked (not necessarily held yet)
let deadline = null;        // local timestamp when my hold expires, used for display only

const vnd = (amount) => `${amount.toLocaleString('vi-VN')}đ`;

function showError(err) {
    errorEl.textContent = err instanceof ApiError ? messageFor(err) : NETWORK_ERROR_MESSAGE;
}

// What a seat should look like, combining server status and local selection.
function stateOf(seat) {
    if (seat.status === 'held') return 'held';
    if (selected.has(seat.id)) return seat.status === "mine" ? "mine" : "selected";
    return 'available';
}

function renderInfo() {
    const s = data.showtime;
    const time = new Date(s.startsAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
    infoEl.textContent = `${s.movieTitle} · ${s.cinemaName} · ${s.auditoriumName} · ${s.format} · ${time} · ${vnd(s.basePriceVnd)}/vé`;
}

function renderMap() {
    const rows = new Map(); // row label -> seats
    for (const seat of data.seats) {
        if (!rows.has(seat.row)) rows.set(seat.row, []);
        rows.get(seat.row).push(seat);
    }

    const fragment = document.createDocumentFragment();
    for (const [label, seats] of rows) {
        const rowEl = document.createElement('div');
        rowEl.className = 'seat-row';

        const labelEl = document.createElement('span');
        labelEl.className = 'row-label';
        labelEl.textContent = label;
        rowEl.append(labelEl);

        for (const seat of seats) {
            const state = stateOf(seat);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'seat';
            button.textContent = seat.number;
            button.dataset.seatId = seat.id;
            button.dataset.type = seat.type;
            button.dataset.state = state;
            button.disabled = state === 'held';
            button.setAttribute('aria-label', `Ghế ${seat.row}${seat.number}${seat.type === 'vip' ? 'VIP' : ''}`);
            button.setAttribute('aria-pressed', String(state === 'selected' || state === 'mine'));
            rowEl.append(button);
        }
        fragment.append(rowEl);
    }
    mapEl.replaceChildren(fragment);
}

function renderSummary() {
    summaryEl.replaceChildren();
    const hold = data.myHold;

    if (!hold) {
        summaryEl.textContent = selected.size
            ? `Đã chọn ${selected.size} ghế. Nhấn "Giữ ghế" để giữ chỗ.`
            : 'Hãy chọn ghế bạn muốn ngồi.';
        return;
    }

    // The breakdown comes from the server: the client never computes the final price.
    const p = hold.pricing;
    const list = document.createElement('dl');
    const add = (term, amount) => {
        const dt = document.createElement('dt');
        dt.textContent = term;
        const dd = document.createElement('dd');
        dd.textContent = vnd(amount);
        list.append(dt, dd);
    };
    add('Tiền vé', p.tickets);
    if (p.vipSurcharge > 0) add('Phụ thu ghế VIP', p.vipSurcharge);
    add('Phí dịch vụ', p.serviceFee);
    add('Tổng cộng', p.total);
    summaryEl.append(list);
}

function renderButton() {
    holdButton.disabled = selected.size === 0;
    holdButton.textContent = data?.myHold ? 'Cập nhật ghế đã giữ' : 'Giữ ghế';
    releaseButton.hidden = !data?.myHold;
}

function render({ redrawMap = true } = {}) {
    renderInfo();
    if (redrawMap) renderMap();
    renderSummary();
    renderButton();
}

async function load() {
    let next;
    try {
        next = await api(`/api/showtimes/${showtimeId}/seats`);
    } catch(err) {
        showError(err);
        return;
    }

    const mapChanged = !data || JSON.stringify(next.seats) !== JSON.stringify(data.seats);
    const firstLoad = data === null;
    data = next;

    if (firstLoad && data.myHold) selected = new Set(data.myHold.seatIds);

    // Drop selected seats that someone else has taken in the meantime.
    const heldByOthers = new Set(data.seats.filter((s) => s.status === 'held').map((s) => s.id));
    for (const id of [...selected]) if (heldByOthers.has(id)) selected.delete(id);

    deadline = data.myHold ? Date.now() + data.myHold.secondsLeft * 1000 : null;
    render({ redrawMap: mapChanged });
}

// --- Events ----------------------------------------------------------------------------------------------
mapEl.addEventListener('click', (event) => {
    const button = event.target.closest('.seat');
    if (!button || button.disabled) return;
    errorEl.textContent = '';

    const id = Number(button.dataset.seatId);
    if (selected.has(id)) {
        selected.delete(id);
    } else if (selected.size >= MAX_SEATS) {
        errorEl.textContent = `Bạn chỉ có thể chọn tối đa ${MAX_SEATS} ghế.`;
        return;
    } else {
        selected.add(id);
    }
    render();
});

holdButton.addEventListener('click', async () => {
    errorEl.textContent = '';
    holdButton.disabled = true; // prevent double submits
    try {
        await api(`/api/showtimes/${showtimeId}/holds`, {
            method: 'POST',
            body: { seatIds: [...selected] },
        });
    } catch (err) {
        if (err instanceof ApiError && err.code === 'UNAUTHENTICATED') {
            window.location.href = '/login.html';
            return;
        }
        showError(err);
    }
    await load(); // always refresh: success shows my hold, a 409 shows who took what
});

releaseButton.addEventListener('click', async () => {
    errorEl.textContent = ''
    try {
        await api(`/api/showtimes/${showtimeId}/holds`, { method: 'DELETE' });
        selected.clear();
    } catch (err) {
        showError(err);
    }
    await load();
});

// Countdown is display-only: the server decides when a hold really expires.
setInterval(() => {
    if (!deadline) {
        timerEl.textContent = '';
        return;
    }
    const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, '0');
    const ss = String(left % 60).padStart(2, '0');
    timerEl.textContent = `Ghế được giữ trong ${mm}:${ss}`;
    if (left === 0) {
        deadline = null;
        selected.clear();
        load();
    }
}, 1000);

// --- Start ----------------------------------------------------------------------------------------------
renderAuthNav(document.getElementById('auth-nav'));
if (!Number.isInteger(showtimeId) || showtimeId <= 0) {
    infoEl.textContent = 'Suất chiếu không hợp lệ.';
} else {
    load();
    setInterval(load, POLL_MS);
}