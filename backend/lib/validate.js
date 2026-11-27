import { HttpError } from "./errors.js";

// Returns parsed data, or throws a 400 VALIDATION_ERROR listing the bad fields.
export function parseOrThrow(schema, input) {
    const result = schema.safeParse(input);
    if (result.success) return result.data;

    const fields = [...new Set(result.error.issues.map((i) => String(i.path[0] ?? 'body')))];
    throw new HttpError(400, 'VALIDATION_ERROR', { fields });
}