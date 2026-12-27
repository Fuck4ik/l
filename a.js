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

    // Убрать Shots целиком: Lampa сама подгружает этот плагин, а с этим флагом он считает себя запущенным
    block('no_shots', function () {
        window.plugin_shots_ready = true;
    });

    // Кнопки карточки
    var card_buttons = []; // что сделать с карточкой фильма после загрузки: function(событие full)

    block('card', function () {
        Lampa.Listener.follow('full', function (e) {
            if (e.type != 'complite' || !e.link || !e.link.items || !e.link.items[0] || !e.link.items[0].html) return;

            card_buttons.forEach(function (run) {
                safe('card', run)(e, e.link.items[0], $(e.link.items[0].html));
            });
        });
    });

    // «Смотреть» сразу открывает торренты, без окна «Источник».
    // Если появятся другие источники (онлайн-плагины), окно выбора остаётся.
    block('watch', function () {
        card_buttons.push(function (e, start, html) {
            var emit = start.emit;

            start.emit = function (name, context) {
                if (name == 'watch') {
                    var sources = html.find('.buttons--container > .full-start__button').not('.hide');

                    if (sources.length == 1 && sources.hasClass('view--torrent')) return sources.trigger('hover:enter', [context || {}]);
                }

                return emit.apply(this, arguments);
            };
        });
    });

    // Карточки, закрытые сервером CUB («Контент заблокирован»), загружать напрямую с TMDB.
    // Остальные карточки идут как обычно. Если TMDB недоступен (нет VPN), останется прежнее окно.
    block('unblock', function () {
        var closed = {}; // какие карточки сервер закрыл: 'movie/123'
        var api = null;

        function direct(url) {
            var found = /^\/?((movie|tv)\/\d+)/.exec(url || '');

            return found && closed[found[1]] ? 'https://api.themoviedb.org/3/' + url.replace(/^\//, '') : api.apply(this, arguments);
        }

        Lampa.Listener.follow('activity', safe('unblock', function (e) {
            if (e.type != 'init' || e.component != 'full') return;

            var object = e.object;
            var comp = object.activity && object.activity.component;

            if (!comp || typeof comp.emit != 'function') return;

            // Адрес TMDB меняют и другие плагины, поэтому проверяем перед каждой карточкой
            if (Lampa.TMDB.api !== direct) {
                api = Lampa.TMDB.api;
                Lampa.TMDB.api = direct;
            }

            var emit = comp.emit;

            comp.emit = function (name, status) {
                var key = (object.method || (object.card && object.card.name ? 'tv' : 'movie')) + '/' + object.id;

                if (name == 'error' && status && status.blocked && !status.lgbt && !closed[key]) {
                    closed[key] = true;
                    object.source = 'tmdb';

                    return emit.call(comp, 'loadFull');
                }

                return emit.apply(this, arguments);
            };
        }));
    });

    // Кнопка «Трейлер»: официальный трейлер Кинопоиска, запасные - русские с Rutube. Долгое нажатие - выбор из нескольких.
    // Встроенную кнопку убираем: она показывает список роликов YouTube, которые на телевизоре почти не играют.
    block('trailer', function () {
        window.lampa_settings.disable_features.trailers = true;

        var BAD = /обзор|реакци|разбор|пароди|фанат|fan.?made|концепт|concept|нейросет|геймплей|gameplay|отрыв|фрагмент|клип|саундтрек|озвучка трейлера|переозвуч|гоблин|прикол|мнение|новости|как снимали|за кадром|интервью|подкаст|стрим/i;
        var COMMON = 'трейлер трейлеры тизер trailer teaser русский русская русском официальный официальная official дублированный дублированная дубляж дублир финальный финальная новый первый второй фильм фильма фильмы сериал сериала сезон мультфильм кино год года г на в и к с от the a of hd full uhd 4k 4к 2k 1080p 1080 720p озвучка рус rus ru субтитры премьера смотреть онлайн дата выхода 1 2 3 film show series season russian'.split(' ');
        var cache = {};

        function words(text) {
            return (text || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim().split(' ').filter(Boolean);
        }

        // Из выдачи Rutube оставить трейлеры именно этого фильма, лучшие первыми
        function pick(results, movie) {
            var ru = words(movie.title);
            var original = words(movie.original);
            var known = COMMON.concat(ru, original);

            return results.map(function (video) {
                var name = video.title || '';
                var list = words(name);
                var time = video.duration || 0;

                function has(title) {
                    return title.length && title.every(function (word) {
                        return list.indexOf(word) >= 0;
                    });
                }

                if (time < 40 || time > 330) return null; // полные фильмы и нарезки
                if (video.is_paid || video.is_adult || video.is_deleted || video.is_hidden || video.is_livestream) return null;
                if (!/трейлер|тизер|trailer|teaser/i.test(name) || BAD.test(name)) return null;
                if (!has(ru) && !has(original)) return null;

                var years = (name.match(/\b(19|20)\d\d\b/g) || []).filter(function (year) {
                    return ru.indexOf(year) < 0 && original.indexOf(year) < 0;
                });
                var near = years.some(function (year) {
                    return Math.abs(year - movie.year) <= 1;
                });

                if (years.length && !near && !movie.tv) return null; // другая часть или ремейк

                var extra = list.filter(function (word) {
                    return known.indexOf(word) < 0 && !/^(19|20)\d\d$/.test(word);
                }).length;

                var score = Math.min(Math.log((video.hits || 0) + 1) / Math.LN10, 5) * 0.6 - Math.min(extra, 6) * 1.2;

                if (has(ru)) score += 3;
                if (has(ru) && has(original)) score += 2;
                if (near) score += 4;
                if (/русск|дубл|на рус/i.test(name)) score += 4;
                if (/финальн|официальн/i.test(name)) score += 1;
                if (/тизер|teaser/i.test(name) && !/трейлер|trailer/i.test(name)) score -= 3;
                if (/субтитр|в оригинале|original|англ/i.test(name)) score -= 3;
                if (time < 60) score -= 1;

                return { id: video.id, title: name, time: time, score: score };
            }).filter(function (video) {
                return video && video.score >= 3;
            }).sort(function (a, b) {
                return b.score - a.score;
            }).slice(0, 8);
        }

        // Запросы идут через приложение: Rutube и Кинопоиск не разрешают их со страницы
        function get(url, done, fail, params) {
            var network = new Lampa.Reguest();

            network.timeout(8000);
            network.native(url, safe('trailer_get', done), safe('trailer_get', fail), false, params);
        }

        // Номер фильма на Кинопоиске по номеру TMDB или IMDb - из открытой базы Wikidata
        function kinopoiskId(card, tv, done) {
            var ready = parseInt(card.kinopoisk_id || card.kp_id);

            if (ready) return done(ready);

            var parts = ['{ ?film wdt:' + (tv ? 'P4983' : 'P4947') + ' "' + parseInt(card.id) + '" }'];

            if (/^tt\d+$/.test(card.imdb_id || '')) parts.push('{ ?film wdt:P345 "' + card.imdb_id + '" }');

            var query = 'SELECT ?kp WHERE { ' + parts.join(' UNION ') + ' ?film wdt:P2603 ?kp } LIMIT 1';
            var network = new Lampa.Reguest();

            network.timeout(6000);
            network.silent('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query), safe('trailer_id', function (json) {
                var row = json && json.results && json.results.bindings && json.results.bindings[0];

                done(row ? parseInt(row.kp.value) : 0);
            }), function () {
                done(0);
            });
        }

        // Официальный трейлер из виджета Кинопоиска для сайтов: done({url, english}) или done(null)
        function kinopoisk(kpid, done) {
            get('https://widgets.kinopoisk.ru/discovery/film/' + kpid + '?noAd=1&onlyPlayer=1', function (page) {
                var found = /streamUrl(?:%22|"):(?:%22|")(https?:.+?)(?:%22|")/.exec(page || '');

                if (!found) return done(null);

                var url = decodeURIComponent(found[1]);

                // У старых фильмов дорожка бывает только английской, это видно в плейлисте
                get(url, function (text) {
                    done({ url: url, english: /LANGUAGE="en"/.test(text) && !/LANGUAGE="ru"/.test(text) });
                }, function () {
                    done({ url: url });
                }, { dataType: 'text' });
            }, function () {
                done(null);
            }, { dataType: 'text' });
        }

        // done([]) - ничего не нашлось, done(null) - источники не ответили
        function find(card, done) {
            var movie = {
                title: card.title || card.name,
                original: card.original_title || card.original_name,
                year: parseInt(card.release_date || card.first_air_date) || 0,
                tv: Boolean(card.name)
            };
            var key = (movie.tv ? 'tv' : 'movie') + card.id;
            var entry = cache[key];

            // Ссылки Кинопоиска живут ограниченное время
            if (entry && entry.ready && Date.now() - entry.time > 1000 * 60 * 30) entry = null;

            if (entry) return entry.ready ? done(entry.list) : entry.wait.push(done);

            entry = cache[key] = { wait: [done] };

            var left = 2;
            var official = null;
            var others = null;

            function part() {
                if (--left) return;

                var list = others || [];

                if (official) {
                    var video = { title: 'Кинопоиск - официальный трейлер' + (official.english ? ' (английский)' : ''), url: official.url };

                    list = official.english ? list.concat(video) : [video].concat(list);
                }

                entry.ready = true;
                entry.time = Date.now();
                entry.list = list;

                if (!list.length && !others) {
                    delete cache[key]; // сбой сети: в следующий раз спросить снова
                    list = null;
                }

                entry.wait.forEach(function (call) {
                    call(list);
                });
            }

            kinopoiskId(card, movie.tv, function (kpid) {
                if (!kpid) return part();

                kinopoisk(kpid, function (video) {
                    official = video;
                    part();
                });
            });

            var query = [movie.title, movie.tv ? 'сериал' : movie.year || '', 'русский трейлер'].join(' ');

            get('https://rutube.ru/api/search/video/?format=json&query=' + encodeURIComponent(query), function (json) {
                others = pick((json && json.results) || [], movie);
                part();
            }, part);
        }

        // Лучшее качество до 1080p из общего плейлиста
        function best(playlist) {
            var found = null;
            var height = 0;
            var lines = (playlist + '').split('\n');

            lines.forEach(function (line, i) {
                var size = /RESOLUTION=\d+x(\d+)/.exec(line);
                var link = (lines[i + 1] || '').trim();

                if (size && +size[1] > height && +size[1] <= 1080 && /^https?:/.test(link)) {
                    height = +size[1];
                    found = link;
                }
            });

            return found;
        }

        function error() {
            Lampa.Noty.show('Не удалось открыть трейлер');
        }

        function play(video) {
            if (video.url) return Lampa.Android.openPlayer(video.url, { url: video.url, title: video.title });

            get('https://rutube.ru/api/play/options/' + video.id + '/?no_404=true&format=json', function (json) {
                var master = json && json.video_balancer && (json.video_balancer.m3u8 || json.video_balancer.default);

                if (!master) return error();

                function open(link) {
                    Lampa.Android.openPlayer(link, { url: link, title: video.title });
                }

                get(master, function (text) {
                    open(best(text) || master);
                }, function () {
                    open(master);
                }, { dataType: 'text' });
            }, error);
        }

        // Запасной вариант: официальный ролик из базы TMDB в приложении YouTube
        function youtube(videos) {
            var list = ((videos && videos.results) || []).filter(function (video) {
                return video.key && (!video.site || video.site == 'YouTube') && (!video.type || /Trailer|Teaser/.test(video.type));
            }).sort(function (a, b) {
                return (b.iso_639_1 == 'ru') - (a.iso_639_1 == 'ru') || (b.type == 'Trailer') - (a.type == 'Trailer') || (b.official ? 1 : 0) - (a.official ? 1 : 0);
            });

            if (list.length) Lampa.Android.openYoutube(list[0].key);
            else Lampa.Noty.show('Трейлер не найден');
        }

        function choose(list) {
            var enabled = Lampa.Controller.enabled().name;

            Lampa.Select.show({
                title: 'Трейлеры',
                items: list.map(function (video) {
                    return {
                        title: video.title,
                        subtitle: video.time ? Math.floor(video.time / 60) + ':' + ('0' + video.time % 60).slice(-2) : '',
                        video: video
                    };
                }),
                onSelect: function (item) {
                    Lampa.Controller.toggle(enabled);
                    play(item.video);
                },
                onBack: function () {
                    Lampa.Controller.toggle(enabled);
                }
            });
        }

        card_buttons.push(function (e, start, html) {
            var card = e.data && e.data.movie;

            if (!card || card.adult || !Lampa.Platform.is('android') || html.find('.my-trailer').length) return;

            var button = $('<div class="full-start__button selector my-trailer"><svg><use xlink:href="#sprite-trailer"></use></svg><span>Трейлер</span></div>');
            var busy = false;

            function run(call) {
                if (busy) return;
                busy = true;

                find(card, function (list) {
                    busy = false;

                    if (list && list.length) call(list);
                    else youtube(e.data.videos);
                });
            }

            button.on('hover:enter', safe('trailer', function () {
                run(function (list) {
                    play(list[0]);
                });
            })).on('hover:long', safe('trailer', function () {
                run(choose);
            })).on('hover:focus', function () {
                start.last = button[0];
            });

            html.find('.full-start-new__buttons .button--play').after(button);

            find(card, function () {}); // ищем заранее, чтобы по нажатию трейлер открылся сразу
        });
    });
})();
