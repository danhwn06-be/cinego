// One place that talks to the backend, so error handling is consistent.
export class ApiError extends Error {
    constructor(status, code, fields = []) {
        super(code);
        this.status = status;
        this.code = code;
        this.fields = fields;
    }
};

export async function api(path, { method = 'GET', body } = {}) {
    const res = await fetch(path, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'same-origin', // send the auth cookie
    });

    // 204 and some error responses have no JSON body.
    const data = await res.json().catch(() => null);

    if (!res.ok) {
        throw new ApiError(res.status, data?.error?.code ?? 'UNKNOWN', data?.error?.fields ?? []);
    }
    return data;
}