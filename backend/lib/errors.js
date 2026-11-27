// Throw this anywhere (even inside a transaction) to produce a clean JSON error.
export class HttpError extends Error {
    constructor(status, code, details = {}) {
        super(code);
        this.status = status;
        this.code = code;
        this.details = details;
    }
}