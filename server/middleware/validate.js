/**
 * Validasi request dengan zod.
 *
 * Hasil parsing disimpan di `req.validated[source]`, bukan menimpa `req.query`
 * (di Express 5 `req.query` adalah getter sehingga tidak bisa di-assign).
 *
 * @param {import('zod').ZodTypeAny} schema
 * @param {'body'|'query'|'params'} [source='body']
 * @returns {import('express').RequestHandler}
 */
export const validate = (schema, source = 'body') => (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});

    if (!result.success) {
        return next(result.error);
    }

    req.validated ??= {};
    req.validated[source] = result.data;

    return next();
};

/**
 * Ambil data yang sudah divalidasi.
 * @param {import('express').Request} req
 * @param {'body'|'query'|'params'} [source='body']
 * @returns {any}
 */
export const validated = (req, source = 'body') => req.validated?.[source] ?? {};
