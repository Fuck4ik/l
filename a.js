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

    // Строка «Новинки в 4К» первой на главной: новые фильмы, которые уже вышли в 4К.
    // Место и видимость меняются в самой Lampa: Настройки - Каналы.
    block('new_4k', function () {
        var title = 'Новинки в 4К';
        var query = '?cat=movie&sort=latest&uhd=true';

        Lampa.ContentRows.add({
            name: 'my_new_4k',
            title: title,
            index: 0,
            screen: 'main',
            call: function () {
                return function (done) {
                    Lampa.Api.sources.cub.list({ url: query, page: 1 }, function (json) {
                        json.title = title;
                        json.url = query; // для кнопки «Ещё»
                        json.source = 'cub';

                        done(json);
                    }, function () {
                        done(); // сервер не ответил: главная открывается без этой строки
                    });
                };
            }
        });
    });
})();
