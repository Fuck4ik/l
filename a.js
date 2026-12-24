/* Личный плагин для Lampa. Каждая функция - отдельный блок: ошибка в одном не ломает остальные. */
(function () {
    'use strict';

    function block(name, run) {
        try {
            run();
        } catch (e) {
            console.log('MyLampa', name, 'error:', e.message);
        }
    }

    // Не загружать списки Кинопоиска и правообладателей.
    // Выполняется сразу: Lampa читает эти флаги до события готовности (Lampa.Listener 'app').
    block('lists', function () {
        var features = window.lampa_settings.disable_features;

        features.dmca = true;
        features.kinopoisk = true;
    });
})();
