/* Личный плагин для Lampa. Каждая функция - отдельный блок: ошибка в одном не ломает остальные. */
(function () {
    'use strict';

    // Плагин может прийти дважды (сеть и кеш Lampa), второй запуск не нужен
    if (window.my_lampa_plugin) return;
    window.my_lampa_plugin = true;

    function log(name, e) {
        console.log('MyLampa', name, 'error:', e && e.message);
    }

    function block(name, run) {
        try {
            run();
        } catch (e) {
            log(name, e);
        }
    }

    // Обёртка для обработчиков: ошибка внутри не должна мешать самой Lampa
    function safe(name, call) {
        return function () {
            try {
                return call.apply(this, arguments);
            } catch (e) {
                log(name, e);
            }
        };
    }

    // Не загружать списки Кинопоиска и правообладателей.
    // Выполняется сразу: Lampa читает эти флаги до события готовности (Lampa.Listener 'app').
    block('lists', function () {
        var features = window.lampa_settings.disable_features;

        features.dmca = true;
        features.kinopoisk = true;
    });

    // Строки главной. Встроенные строки Lampa регистрируются позже плагина и вставляются на место 1,
    // поэтому свои добавляем перед самой сборкой главной: тогда они встают ровно на свои места.
    // Порядок добавления важен: сначала место 0, потом место 1.
    // Место и видимость меняются в самой Lampa: Настройки - Каналы.
    var rows = [];

    block('rows', function () {
        var added = false;

        function add() {
            if (added) return;
            added = true;

            rows.forEach(function (row) {
                Lampa.ContentRows.add(row);
            });
        }

        if (window.appready) setTimeout(safe('rows', add), 0);
        else Lampa.Listener.follow('activity', safe('rows', function (e) {
            if (e.type == 'init' && e.component == 'main') add();
        }));
    });

    // Место 0: «Новинки в 4К» - новые фильмы, которые уже вышли в 4К
    block('new_4k', function () {
        var title = 'Новинки в 4К';
        var query = '?cat=movie&sort=latest&uhd=true';

        rows.push({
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

    // Раздачи: быстрый запуск и место 1 «Продолжить торрент» - сразу та же раздача и тот же файл
    block('torrents', function () {
        var KEY = 'my_continue_torrents';
        var LIMIT = 20;
        var title = 'Продолжить торрент'; // «Продолжить просмотр» в Lampa уже есть, она открывает карточку, а не раздачу

        var picked = null; // раздача, которую открыли последней: {title, MagnetUri, Link, poster}
        var resume = null; // что продолжаем: запись из списка
        var opened = [];   // файлы открытой раздачи
        var changed = false;

        function read() {
            var list = Lampa.Storage.get(KEY, '[]');

            return Array.isArray(list) ? list : [];
        }

        function write(list) {
            Lampa.Storage.set(KEY, list.slice(0, LIMIT));
            changed = true;
        }

        function same(a, b) {
            return a.card.id == b.card.id && Boolean(a.card.name) == Boolean(b.card.name);
        }

        function finished(item) {
            return item.view && Lampa.Timeline.view(item.view).percent >= 95;
        }

        // Ссылка раздачи. Хеш сверяем, чтобы не записать ссылку от другой раздачи
        function source(hash) {
            var link = picked && (picked.MagnetUri || picked.Link);
            var btih = /btih:([a-f0-9]{40})/i.exec(link || '');

            if (link && (!btih || btih[1].toLowerCase() == hash.toLowerCase())) return link;

            return 'magnet:?xt=urn:btih:' + hash;
        }

        function remember(element, card) {
            if (!card || !card.id || !element.torrent_hash) return;

            var item = {
                card: Lampa.Utils.clearCard(card),
                title: (picked && picked.title) || card.title || card.name || '',
                link: source(element.torrent_hash),
                path: element.path,
                view: element.timeline && element.timeline.hash,
                last: opened.length < 2 || opened[opened.length - 1].path == element.path
            };

            item.card.source = card.source || 'tmdb';

            write([item].concat(read().filter(function (old) {
                return !same(old, item);
            })));
        }

        function forget(item) {
            write(read().filter(function (old) {
                return !same(old, item);
            }));
        }

        function play(item) {
            resume = item;
            picked = { title: item.title, MagnetUri: item.link, poster: item.card.img };

            Lampa.Torrent.start(picked, item.card);
        }

        // Какой файл включить сам: продолжаемый или единственный. Иначе выбирает человек
        function target() {
            if (resume) {
                for (var i = 0; i < opened.length; i++) {
                    if (opened[i].path == resume.path) {
                        // серия досмотрена - включаем следующую
                        return finished(resume) && opened[i + 1] ? opened[i + 1] : opened[i];
                    }
                }
            }

            return opened.length == 1 ? opened[0] : null;
        }

        Lampa.Listener.follow('torrent', safe('torrent', function (e) {
            if (e.type == 'onenter') {
                picked = e.element;
                resume = null;
            }
        }));

        Lampa.Listener.follow('torrent_file', safe('torrent_file', function (e) {
            if (e.type == 'list_open') {
                var current = opened = [];

                // Список файлов строится сразу после этого события, запускаем, когда он готов
                setTimeout(safe('autoplay', function () {
                    if (current !== opened) return; // раздачу успели закрыть

                    var file = target();

                    resume = null;

                    if (file) file.item.trigger('hover:enter');
                }), 0);
            }
            else if (e.type == 'render') opened.push({ path: e.element.path, item: e.item });
            else if (e.type == 'onenter') remember(e.element, e.params && e.params.movie);
            else if (e.type == 'list_close') {
                opened = [];
                picked = null;
                resume = null;
            }
        }));

        // Вернулись на главную после просмотра: перестроить её, чтобы строка обновилась
        Lampa.Listener.follow('activity', safe('refresh', function (e) {
            if (e.component != 'main') return;

            if (e.type == 'init') changed = false;
            else if (e.type == 'start' && changed) {
                changed = false;
                Lampa.Activity.refresh();
            }
        }));

        rows.push({
            name: 'my_continue',
            title: title,
            index: 1,
            screen: 'main',
            call: function () {
                var list = read().filter(function (item) {
                    return item && item.card && item.link && !(item.last && finished(item));
                });

                if (!list.length) return;

                return function (done) {
                    done({
                        title: title,
                        results: list.map(function (item) {
                            var card = JSON.parse(JSON.stringify(item.card));

                            card.params = {
                                emit: {
                                    onlyEnter: safe('continue', function () {
                                        play(item);
                                    }),
                                    onMenu: safe('continue_menu', function (menu) {
                                        menu.unshift({
                                            title: 'Открыть карточку',
                                            onSelect: function () {
                                                Lampa.Router.call('full', item.card);
                                            }
                                        }, {
                                            title: 'Убрать из «' + title + '»',
                                            onSelect: function () {
                                                forget(item);
                                                changed = false;
                                                Lampa.Activity.refresh();
                                            }
                                        });
                                    })
                                }
                            };

                            return card;
                        })
                    });
                };
            }
        });
    });

    // Микрофон в шапке: нажал, сказал, сразу открылся поиск с результатами
    block('voice', function () {
        var icon = '<svg viewBox="0 0 24 31" fill="none"><rect x="5" width="14" height="23" rx="7" fill="currentColor"/><path d="M3.39 18.44a1.5 1.5 0 0 0-2.78 1.12C2.86 25.18 7.45 27.5 12 27.5s9.14-2.32 11.39-7.94a1.5 1.5 0 0 0-2.78-1.12C18.86 22.82 15.45 24.5 12 24.5s-6.86-1.68-8.61-6.06Z" fill="currentColor"/><rect x="10" y="25" width="4" height="6" rx="2" fill="currentColor"/></svg>';
        var waiting = false; // ждём результаты голосового поиска

        function search(text) {
            text = ((text || '') + '').trim();

            if (!text) return;

            waiting = true;

            Lampa.Search.open({ input: text });
        }

        function listen() {
            // Язык распознавания приложение берёт из своих настроек, отдаём ему язык Lampa
            block('voice_lang', function () {
                AndroidJS.storageChange(JSON.stringify({ name: 'language', value: Lampa.Storage.get('language', 'ru') || 'ru' }));
            });

            window.voiceResult = safe('voice_result', search);

            Lampa.Android.voiceStart();
        }

        // После голоса фокус сразу на найденных фильмах, а не на клавиатуре
        Lampa.Search.listener.follow('sources', safe('voice_sources', function (e) {
            if (!waiting) return;

            e.sources.listener.follow('finded', safe('voice_finded', function (found) {
                if (!waiting || !found.count || !found.result.render(true).parentNode) return;

                waiting = false;

                setTimeout(safe('voice_focus', function () {
                    if ($('body').hasClass('search--open')) found.result.toggle();
                }), 0);
            }));
        }));

        Lampa.Search.listener.follow('close', function () {
            waiting = false;
        });

        function add() {
            if (Lampa.Platform.is('android')) Lampa.Head.addIcon(icon, safe('voice', listen)).addClass('my-voice');
        }

        if (window.appready) add();
        else Lampa.Listener.follow('app', safe('voice', function (e) {
            if (e.type == 'ready') add();
        }));
    });
})();
