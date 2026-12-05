import { bs } from '../../libs/bootstrap.js';

export const navbar = (() => {

    /**
     * @param {HTMLElement} btn
     * @param {string} id
     * @returns {void}
     */
    const showActiveTab = (btn, id) => {
        document.querySelectorAll('.navbar button').forEach((b) => {
            if (b.classList.contains('active')) {
                b.classList.remove('active');
            }
        });

        bs.tab(id).show();
        btn.classList.add('active');
    };

    /**
     * @param {HTMLElement} btn
     * @returns {void}
     */
    const buttonNavHome = (btn) => {
        showActiveTab(btn, 'button-home');
    };

    /**
     * @param {HTMLElement} btn
     * @returns {void}
     */
    const buttonNavSetting = (btn) => {
        showActiveTab(btn, 'button-setting');
    };

    /**
     * @param {HTMLElement} btn
     * @returns {void}
     */
    const buttonNavInvitation = (btn) => {
        showActiveTab(btn, 'button-invitation');
    };

    /**
     * @param {HTMLElement} btn
     * @returns {void}
     */
    const buttonNavTheme = (btn) => {
        showActiveTab(btn, 'button-theme');
    };

    /**
     * @param {HTMLElement} btn
     * @returns {void}
     */
    const buttonNavSubscription = (btn) => {
        showActiveTab(btn, 'button-subscription');
    };

    /**
     * @param {HTMLElement} btn
     * @returns {void}
     */
    const buttonNavShare = (btn) => {
        showActiveTab(btn, 'button-share');
    };

    return {
        buttonNavHome,
        buttonNavInvitation,
        buttonNavSubscription,
        buttonNavShare,
        buttonNavSetting,
        buttonNavTheme,
    };
})();