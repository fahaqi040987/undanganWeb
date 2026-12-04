import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { dto } from '../../connection/dto.js';
import { storage } from '../../common/storage.js';
import { session } from '../../common/session.js';
import { pool, cacheRequest, request, HTTP_GET, HTTP_STATUS_OK } from '../../connection/request.js';

export const auth = (() => {

    /**
     * @type {ReturnType<typeof storage>|null}
     */
    let user = null;

    /**
     * Tampilkan salah satu panel autentikasi di dalam modal.
     * @param {'login'|'register'|'forgot'|'reset'} name
     * @returns {void}
     */
    const switchPane = (name) => {
        const button = document.getElementById(`auth-tab-${name}`);

        if (button) {
            bs.tab(button.id).show();
        }
    };

    /**
     * @param {string} id
     * @returns {string}
     */
    const value = (id) => document.getElementById(id)?.value ?? '';

    /**
     * @param {string} id
     * @param {string} text
     * @returns {void}
     */
    const fill = (id, text) => {
        const el = document.getElementById(id);

        if (el) {
            el.value = text;
        }
    };

    /**
     * Jalankan aksi yang mungkin melempar error SECARA SINKRON.
     *
     * `util.disableButton()` mengganti isi tombol dengan spinner. Bila aksi
     * melempar sinkron (mis. URL dasar tidak valid), rantai promise tidak
     * pernah terbentuk sehingga `.finally` tidak jalan dan tombol tertahan
     * di "Loading" selamanya. Membungkus dengan Promise.resolve() memastikan
     * pemulihan tombol selalu terjadi.
     *
     * @param {() => any} action
     * @returns {Promise<any>}
     */
    const runSafely = (action) => Promise.resolve().then(action);

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const login = (button) => {
        const btn = util.disableButton(button);

        const formEmail = document.getElementById('loginEmail');
        const formPassword = document.getElementById('loginPassword');

        formEmail.disabled = true;
        formPassword.disabled = true;

        runSafely(() => session.login(dto.postSessionRequest(formEmail.value, formPassword.value)))
            .then((ok) => {
                if (!ok) {
                    return;
                }

                formEmail.value = null;
                formPassword.value = null;
                bs.modal('mainModal').hide();
            })
            .catch(() => {
                // pesan error sudah ditampilkan oleh request.js
            })
            .finally(() => {
                btn.restore();
                formEmail.disabled = false;
                formPassword.disabled = false;
            });
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const register = (button) => {
        const name = value('registerName').trim();
        const email = value('registerEmail').trim();
        const password = value('registerPassword');
        const confirm = value('registerPasswordConfirm');

        if (name.length < 2) {
            util.notify('Nama minimal 2 karakter').warning();
            return;
        }

        if (email.length < 5) {
            util.notify('Email tidak valid').warning();
            return;
        }

        if (password.length < 8) {
            util.notify('Password minimal 8 karakter').warning();
            return;
        }

        if (password !== confirm) {
            util.notify('Konfirmasi password tidak sama').warning();
            return;
        }

        const btn = util.disableButton(button);

        runSafely(() => session.register({ name, email, password }))
            .then((res) => {
                util.notify(res.message ?? 'Akun berhasil dibuat').success();

                fill('loginEmail', email);
                fill('registerName', '');
                fill('registerEmail', '');
                fill('registerPassword', '');
                fill('registerPasswordConfirm', '');

                switchPane('login');
            })
            .catch(() => {
                // pesan error sudah ditampilkan oleh request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const forgot = (button) => {
        const email = value('forgotEmail').trim();

        if (email.length < 5) {
            util.notify('Email tidak valid').warning();
            return;
        }

        const btn = util.disableButton(button);

        runSafely(() => session.forgotPassword({ email }))
            .then((res) => {
                util.notify(res.message ?? 'Tautan reset telah dikirim').info();
                fill('forgotEmail', '');
                switchPane('login');
            })
            .catch(() => {
                // pesan error sudah ditampilkan oleh request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const reset = (button) => {
        const token = value('resetToken');
        const password = value('resetPassword');
        const confirm = value('resetPasswordConfirm');

        if (password.length < 8) {
            util.notify('Password minimal 8 karakter').warning();
            return;
        }

        if (password !== confirm) {
            util.notify('Konfirmasi password tidak sama').warning();
            return;
        }

        const btn = util.disableButton(button);

        runSafely(() => session.resetPassword({ token, password }))
            .then((res) => {
                util.notify(res.message ?? 'Password berhasil diperbarui').success();

                fill('resetToken', '');
                fill('resetPassword', '');
                fill('resetPasswordConfirm', '');

                switchPane('login');
            })
            .catch(() => {
                // pesan error sudah ditampilkan oleh request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * Tangani ?verify=<token> dan ?reset=<token> dari tautan email.
     * @returns {Promise<void>}
     */
    const handleUrlAuth = async () => {
        const params = new URLSearchParams(window.location.search);
        const verifyToken = params.get('verify');
        const resetToken = params.get('reset');

        if (!verifyToken && !resetToken) {
            return;
        }

        window.history.replaceState({}, document.title, window.location.pathname);

        if (verifyToken) {
            try {
                await session.verifyEmail(verifyToken);
                util.notify('Email berhasil diverifikasi. Silakan masuk.').success();
            } catch (err) {
                util.notify(err?.message ?? 'Verifikasi gagal').error();
            }

            switchPane('login');
        }

        if (resetToken) {
            fill('resetToken', resetToken);
            switchPane('reset');
        }

        bs.modal('mainModal').show();
    };

    /**
     * @returns {Promise<void>}
     */
    const clearSession = async () => {
        await pool.restart(cacheRequest);

        user.clear();
        session.logout();
        switchPane('login');
        bs.modal('mainModal').show();
    };

    /**
     * @returns {Promise<object>}
     */
    const getDetailUser = () => {
        return request(HTTP_GET, '/api/user').token(session.getToken()).send().then((res) => {
            if (res.code !== HTTP_STATUS_OK) {
                throw new Error('failed to get user.');
            }

            Object.entries(res.data).forEach(([k, v]) => user.set(k, v));

            return res;
        }).catch((err) => {
            clearSession();
            return err;
        });
    };

    /**
     * @returns {ReturnType<typeof storage>|null}
     */
    const getUserStorage = () => user;

    /**
     * @returns {void}
     */
    const init = () => {
        user = storage('user');
    };

    return {
        init,
        login,
        register,
        forgot,
        reset,
        handleUrlAuth,
        clearSession,
        getDetailUser,
        getUserStorage,
    };
})();
