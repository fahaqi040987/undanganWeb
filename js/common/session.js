import { util } from './util.js';
import { storage } from './storage.js';
import { dto } from '../connection/dto.js';
import { request, HTTP_POST, HTTP_GET, HTTP_STATUS_OK } from '../connection/request.js';

export const session = (() => {

    /**
     * @type {ReturnType<typeof storage>|null}
     */
    let ses = null;

    /**
     * Kunci penyimpanan token sesuai mode halaman.
     *
     * Halaman tamu (/u/:slug) dan dashboard bisa terbuka bersamaan pada origin
     * yang sama (mis. pratinjau tema memakai iframe), sehingga localStorage
     * dipakai bersama. Bila keduanya memakai kunci yang sama, access key tamu
     * akan MENIMPA JWT penyewa dan penyewa ter-logout.
     *
     * - 'token'       → JWT penyewa/super admin (halaman dashboard & console)
     * - 'guest_token' → access key undangan (halaman tamu)
     *
     * @type {'token'|'guest_token'}
     */
    let tokenKey = 'token';

    /**
     * @returns {string|null}
     */
    const getToken = () => ses.get(tokenKey);

    /**
     * Token admin (JWT) — tidak terpengaruh mode halaman.
     * @returns {string|null}
     */
    const getAdminToken = () => ses.get('token');

    /**
     * @param {string} token
     * @returns {void}
     */
    const setToken = (token) => ses.set(tokenKey, token);

    /**
     * @param {object} body
     * @returns {Promise<boolean>}
     */
    const login = (body) => {
        return request(HTTP_POST, '/api/session')
            .body(body)
            .send(dto.tokenResponse)
            .then((res) => {
                if (res.code === HTTP_STATUS_OK) {
                    setToken(res.data.token);
                }

                return res.code === HTTP_STATUS_OK;
            });
    };

    /**
     * @returns {void}
     */
    const logout = () => ses.unset(tokenKey);

    /**
     * @returns {boolean}
     */
    const isAdmin = () => String(getAdminToken() ?? '.').split('.').length === 3;

    /**
     * @param {{ name: string, email: string, password: string }} body
     * @returns {Promise<object>}
     */
    const register = (body) => request(HTTP_POST, '/api/auth/register').body(body).send();

    /**
     * @param {string} token
     * @returns {Promise<object>}
     */
    const verifyEmail = (token) => request(HTTP_GET, `/api/auth/verify?token=${encodeURIComponent(token)}`).send();

    /**
     * @param {{ email: string }} body
     * @returns {Promise<object>}
     */
    const resendVerification = (body) => request(HTTP_POST, '/api/auth/resend').body(body).send();

    /**
     * @param {{ email: string }} body
     * @returns {Promise<object>}
     */
    const forgotPassword = (body) => request(HTTP_POST, '/api/auth/forgot').body(body).send();

    /**
     * @param {{ token: string, password: string }} body
     * @returns {Promise<object>}
     */
    const resetPassword = (body) => request(HTTP_POST, '/api/auth/reset').body(body).send();

    /**
     * @param {string} token
     * @returns {Promise<object>}
     */
    const guest = (token) => {
        return request(HTTP_GET, '/api/v2/config')
            .withCache(1000 * 60 * 30)
            .withForceCache()
            .token(token)
            .send()
            .then((res) => {
                if (res.code !== HTTP_STATUS_OK) {
                    throw new Error('failed to get config.');
                }

                const config = storage('config');
                for (const [k, v] of Object.entries(res.data)) {
                    config.set(k, v);
                }

                setToken(token);
                return res;
            });
    };

    /**
     * @returns {object|null}
     */
    const decode = () => {
        if (!isAdmin()) {
            return null;
        }

        try {
            return JSON.parse(util.base64Decode(getAdminToken().split('.')[1]));
        } catch {
            return null;
        }
    };

    /**
     * @returns {boolean}
     */
    const isValid = () => {
        if (!isAdmin()) {
            return false;
        }

        return (decode()?.exp ?? 0) > (Date.now() / 1000);
    };

    /**
     * Role dari payload JWT ('super_admin' | 'tenant' | null).
     * @returns {string|null}
     */
    const getRole = () => decode()?.role ?? null;

    /**
     * @returns {boolean}
     */
    const isSuperAdmin = () => getRole() === 'super_admin';

    /**
     * @returns {boolean}
     */
    const isTenant = () => getRole() === 'tenant';

    /**
     * @param {'admin'|'guest'} [mode='admin']
     * @returns {void}
     */
    const init = (mode = 'admin') => {
        ses = storage('session');
        tokenKey = mode === 'guest' ? 'guest_token' : 'token';
    };

    return {
        init,
        guest,
        isValid,
        login,
        logout,
        decode,
        isAdmin,
        isTenant,
        getRole,
        isSuperAdmin,
        register,
        verifyEmail,
        resendVerification,
        forgotPassword,
        resetPassword,
        setToken,
        getToken,
        getAdminToken,
    };
})();