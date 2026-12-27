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

    // Экран выбора серии: слева кадр и описание серии, на которой стоит фокус, справа список, сверху сезоны.
    // Строки - это те же элементы, что сделала Lampa (на них висит запуск и меню), меняется только вид.
    var episodes = { show: function () {}, hide: function () {} };

    block('episodes', function () {
        $('head').append('<style>' + [
            'body.my-direct .modal{visibility:hidden}',
            '.modal.my-ep{padding:0;background:#0c0e13}',
            '.my-ep .modal__content{width:100%;max-width:none;height:100%;margin:0;padding:0;border-radius:0;background:none;box-shadow:none;transform:none}',
            '.my-ep .modal__head{display:none}',
            '.my-ep .modal__body{height:100%}',
            '.my-ep__frame,.my-ep__shade{position:absolute;top:0;left:0;bottom:0;right:0}',
            '.my-ep__frame{right:30%;background-size:cover;background-position:center;opacity:0;transition:opacity .35s}',
            '.my-ep__frame.on{opacity:1}',
            '.my-ep__shade{background:linear-gradient(90deg,rgba(12,14,19,.1) 0%,rgba(12,14,19,.3) 36%,#0c0e13 62%),linear-gradient(0deg,rgba(12,14,19,.96) 8%,rgba(12,14,19,.72) 34%,rgba(12,14,19,0) 68%)}',
            '.my-ep__info{position:absolute;left:3.4em;bottom:3em;width:40%;color:#fff}',
            '.my-ep__show{font-size:1.35em;opacity:.75;margin-bottom:.5em}',
            '.my-ep__name{font-size:2.9em;line-height:1.12;font-weight:600;max-height:3.36em;overflow:hidden}',
            '.my-ep__meta{font-size:1.25em;margin-top:.8em;opacity:.8}',
            '.my-ep__meta span+span{margin-left:1.4em}',
            '.my-ep__text{font-size:1.25em;line-height:1.45;margin-top:.8em;opacity:.8;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden}',
            '.my-ep__left{font-size:1.25em;margin-top:1em;color:#ffd54a}',
            '.my-ep .scroll{position:absolute;top:7em;right:0;bottom:0;width:47%;padding:0;overflow:visible;-webkit-mask-image:none!important;mask-image:none!important}',
            '.my-ep .scroll__content{max-height:none!important;height:100%;padding:0;overflow:hidden}',
            '.my-ep .scroll__body{padding:0 3.4em 3em 1em}',
            '.my-ep__seasons{position:absolute;top:-4.4em;left:1em;right:3.4em;height:3em;white-space:nowrap;overflow:hidden}',
            '.my-ep__season{display:inline-block;font-size:1.25em;line-height:2.2em;padding:0 1em;margin-right:.4em;border-radius:.5em;color:rgba(255,255,255,.65)}',
            '.my-ep__season.active{color:#fff;box-shadow:inset 0 -.16em 0 #fff;border-radius:0}',
            '.my-ep__arrow{position:absolute;top:-4.4em;width:1.1em;height:3em;padding:.85em 0;color:#fff;opacity:.75;box-sizing:border-box}',
            '.my-ep__arrow.off{opacity:.15}',
            '.my-ep__arrow.prev{left:0}.my-ep__arrow.next{right:3.4em}',
            '.my-ep__arrow svg{display:block;width:.8em;height:1.3em}',
            '.my-ep.many .my-ep__seasons{left:1.8em;right:5.2em}',
            '.my-ep .torrent-files>*{margin:0 0 .5em}',
            // Lampa прячет строки дальше двух экранов и сама их уже не вернёт
            '.my-ep .my-row{visibility:visible!important;display:flex;align-items:center;background:none;border-radius:.7em;padding:.6em;color:#fff}',
            '.my-ep .my-row::after{display:none}',
            '.my-ep .my-row.focus{background:#fff;color:#0c0e13}',
            '.my-row__pic{position:relative;flex:none;width:11.2em;height:6.3em;border-radius:.45em;overflow:hidden;background:#232732 center/cover}',
            '.my-row__pic .time-line{position:absolute;left:0;right:0;bottom:0;margin:0;height:.35em;border-radius:0;background:rgba(0,0,0,.55)}',
            '.my-row__pic .time-line>div{height:100%;border-radius:0;background:#ffd54a}',
            '.my-row__body{min-width:0;flex:1;padding:0 1.1em}',
            '.my-row__name{font-size:1.45em;line-height:1.25;max-height:2.5em;overflow:hidden}',
            '.my-row__date{font-size:1.1em;opacity:.65;margin-top:.35em}',
            '.my-row.seen .my-row__pic{opacity:.45}',
            '.my-row.seen .my-row__name{opacity:.6}',
            '.my-row.seen.focus .my-row__pic,.my-row.seen.focus .my-row__name{opacity:1}',
            '.my-ep .modal-loading{display:none}',
            '.my-wait__rows{position:absolute;top:7em;right:3.4em;width:calc(47% - 4.4em)}',
            '.my-wait__row{display:flex;align-items:center;padding:.6em;margin-bottom:.5em;animation:my-pulse 1.6s ease-in-out infinite}',
            '.my-wait__row:nth-child(2){animation-delay:.15s}.my-wait__row:nth-child(3){animation-delay:.3s}.my-wait__row:nth-child(4){animation-delay:.45s}.my-wait__row:nth-child(5){animation-delay:.6s}',
            '.my-wait__pic{flex:none;width:11.2em;height:6.3em;border-radius:.45em;background:#2b303c}',
            '.my-wait__lines{flex:1;padding:0 1.1em}',
            '.my-wait__lines i{display:block;height:1.1em;border-radius:.3em;background:#2b303c;width:62%}',
            '.my-wait__lines i+i{height:.8em;width:34%;margin-top:.7em}',
            '.my-wait__bar{position:relative;height:.25em;width:16em;margin-top:1.3em;border-radius:1em;background:rgba(255,255,255,.18);overflow:hidden}',
            '.my-wait__bar i{position:absolute;top:0;bottom:0;left:0;width:35%;border-radius:1em;background:#ffd54a;animation:my-run 1.4s ease-in-out infinite}',
            '@keyframes my-pulse{0%,100%{opacity:.35}50%{opacity:.8}}',
            '@keyframes my-run{0%{transform:translateX(-100%)}100%{transform:translateX(290%)}}',
            '.my-row__seen{flex:none;font-size:1.1em;opacity:.65;padding-right:.6em;display:none}',
            '.my-row.seen .my-row__seen{display:block}'
        ].join('') + '</style>');

        var MONTHS = 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
        var details = {}; // серии с TMDB: {сезон: {episodes: []}}
        var timer = null;
        var refresh = null; // обновить описание серии под фокусом
        var rekey = null;   // вернуть свои кнопки влево-вправо

        // Запомнить описания серий: Lampa запрашивает их сама перед показом окна
        var seasons = Lampa.Api.seasons;

        Lampa.Api.seasons = function (tv, from, done) {
            details = {};

            return seasons(tv, from, function (data) {
                details = data || {};
                done(data);
            });
        };

        function date(text) {
            var part = /^(\d{4})-(\d\d)-(\d\d)/.exec(text || '');

            return part ? parseInt(part[3]) + ' ' + MONTHS[part[2] - 1] + ' ' + part[1] : '';
        }

        function minutes(count) {
            var hours = Math.floor(count / 60);

            return (hours ? hours + ' ч ' : '') + (count % 60 || !hours ? count % 60 + ' мин' : '');
        }

        function picture(path, size) {
            return path ? Lampa.TMDB.image('t/p/' + size + path) : '';
        }

        function describe(file) {
            var element = file.element;
            var list = (details[element.season] || {}).episodes || [];
            var episode = list.filter(function (one) {
                return one.episode_number == element.episode;
            })[0] || {};

            return {
                season: element.season || 0,
                number: element.episode || 0,
                label: (/^(\d{1,3}\s*[-–]\s*\d{1,3})(?=\D)/.exec((element.path || '').split('/').pop()) || [])[1] || element.episode || 0, // «01-02» - две серии в файле
                plain: !episode.name || /^((серия|эпизод|episode)\s*\d+|\d+(-я)? (серия|эпизод))$/i.test(episode.name.trim()), // названия нет, только номер
                name: episode.name || (element.episode ? 'Серия ' + element.episode : element.path_human || element.title || ''),
                date: date(episode.air_date),
                time: episode.runtime || 0,
                text: episode.overview || '',
                still: episode.still_path || '',
                size: (element.size || '').replace('.', ','),
                view: element.timeline || {}
            };
        }

        function percent(file) {
            return file.info.view.hash ? Lampa.Timeline.view(file.info.view.hash).percent : 0;
        }

        // С какой серии продолжать: начатая, иначе первая после досмотренных
        function next(files) {
            var last = -1;

            files.forEach(function (file, i) {
                if (percent(file) > 0) last = i;
            });

            if (last < 0) return files[0];

            return percent(files[last]) < 90 ? files[last] : files[last + 1] || files[last];
        }

        episodes.show = function (files, params) {
            var modal = $('.modal').last();
            var scroll = modal.find('.scroll').first();
            var holder = modal.find('.torrent-files');
            var movie = params.movie || {};

            if (!modal.length || !holder.length) return;

            files.forEach(function (file) {
                file.info = describe(file);
            });

            var order = [];

            files.forEach(function (file) {
                if (order.indexOf(file.info.season) < 0) order.push(file.info.season);
            });

            var frame = $('<div class="my-ep__frame"></div>');
            var info = $('<div class="my-ep__info"><div class="my-ep__show"></div><div class="my-ep__name"></div><div class="my-ep__meta"></div><div class="my-ep__text"></div><div class="my-ep__left"></div></div>');
            var tabs = $('<div class="my-ep__seasons"></div>');

            function background(file) {
                var url = picture(file.info.still, 'w1280') || picture(movie.backdrop_path, 'w1280');

                clearTimeout(timer);
                frame.removeClass('on');

                if (!url) return;

                timer = setTimeout(function () {
                    var image = new Image();

                    image.onload = function () {
                        if (frame.data('url') == url) frame.css('background-image', 'url("' + url + '")').addClass('on');
                    };

                    frame.data('url', url);
                    image.src = url;
                }, 200);
            }

            function about(file, same) {
                var one = file.info;
                var view = one.view.hash ? Lampa.Timeline.view(one.view.hash) : {};
                var meta = [];

                if (one.number) meta.push('Сезон ' + one.season + (one.plain ? '' : (one.label == one.number ? ', серия ' : ', серии ') + one.label));
                if (one.time) meta.push(minutes(one.time));
                if (one.size) meta.push(one.size);

                info.find('.my-ep__show').text(movie.title || movie.name || '');
                info.find('.my-ep__name').text(one.name);
                info.find('.my-ep__meta').empty().append(meta.map(function (text) {
                    return $('<span></span>').text(text);
                }));
                info.find('.my-ep__text').text(one.text);
                info.find('.my-ep__left').text(view.percent > 0 && view.percent < 90 && view.duration ? 'Осталось ' + minutes(Math.max(1, Math.round((view.duration - view.time) / 60))) : '');

                if (!same) background(file);
            }

            refresh = function () {
                files.forEach(function (file) {
                    file.item.toggleClass('seen', percent(file) >= 90);

                    if (file.item.hasClass('focus')) about(file, true);
                });
            };

            function row(file) {
                var one = file.info;
                var line = file.item.find('.time-line').detach();
                var pic = $('<div class="my-row__pic"></div>');
                var url = picture(one.still, 'w300') || picture(movie.backdrop_path, 'w300');

                if (url) pic.css('background-image', 'url("' + url + '")');

                file.item.empty().off('visible').removeClass('torrent-serial torrent-file layer--visible layer--render').addClass('my-row').append(
                    pic.append(line),
                    $('<div class="my-row__body"></div>').append(
                        $('<div class="my-row__name"></div>').text((one.number && !one.plain ? one.label + '. ' : '') + one.name),
                        $('<div class="my-row__date"></div>').text(one.date || one.size)
                    ),
                    $('<div class="my-row__seen">Просмотрено</div>')
                );

                file.item.toggleClass('seen', percent(file) >= 90).on('hover:focus', safe('episodes', function () {
                    file.item.toggleClass('seen', percent(file) >= 90);
                    Lampa.Modal.scroll().update(file.item, true);
                    about(file);
                }));
            }

            var current = null; // открытый сезон
            var places = {};    // на какой серии стояли в каждом сезоне

            function list(number) {
                return files.filter(function (file) {
                    return file.info.season == number;
                });
            }

            // Показать сезон и поставить фокус на серию, где остановились
            function open(number, target) {
                var rows = list(number);
                var scroller = Lampa.Modal.scroll();

                current = number;
                target = target || places[number] || next(rows);

                holder.children().detach();
                holder.append(rows.map(function (file) {
                    return file.item[0];
                }));

                tabs.children().each(function () {
                    var tab = $(this);
                    var active = tab.data('season') == number;

                    tab.toggleClass('active', active);

                    // Сезонов бывает больше, чем помещается
                    if (active) tabs[0].scrollLeft = this.offsetLeft - (tabs[0].clientWidth - this.offsetWidth) / 2;
                });

                modal.find('.my-ep__arrow.prev').toggleClass('off', order.indexOf(number) == 0);
                modal.find('.my-ep__arrow.next').toggleClass('off', order.indexOf(number) == order.length - 1);

                scroller.immediate(rows[0].item); // без анимации: список сразу на месте, а не приезжает из старой позиции
                Lampa.Controller.collectionSet(scroll);
                Lampa.Controller.collectionFocus(target.item, scroll);
            }

            // Влево-вправо из любого места списка листают сезоны
            function step(shift) {
                var number = order[order.indexOf(current) + shift];

                if (typeof number != 'undefined') open(number);
            }

            function keys() {
                var enabled = Lampa.Controller.enabled();

                if (enabled.name != 'modal' || !document.body.contains(modal[0]) || !modal.hasClass('my-ep')) return;

                enabled.controller.left = safe('episodes', function () {
                    step(-1);
                });
                enabled.controller.right = safe('episodes', function () {
                    step(1);
                });
            }

            files.forEach(row);

            order.sort(function (a, b) {
                return (a || 1000) - (b || 1000);
            });

            order.forEach(function (number) {
                var tab = $('<div class="my-ep__season"></div>').data('season', number);

                tab.text(number ? 'Сезон ' + number : order.length > 1 ? 'Другое' : 'Файлы').on('click', safe('episodes', function () {
                    open(number);
                }));

                tabs.append(tab);
            });

            files.forEach(function (file) {
                file.item.on('hover:focus', function () {
                    places[file.info.season] = file;
                });
            });

            modal.addClass('my-ep').toggleClass('many', order.length > 1).prepend(frame, '<div class="my-ep__shade"></div>', info);
            scroll.append(tabs);

            if (order.length > 1) {
                scroll.append(
                    '<div class="my-ep__arrow prev"><svg viewBox="0 0 8 13" fill="none"><path d="M6.8 1.2 1.6 6.5l5.2 5.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div>',
                    '<div class="my-ep__arrow next"><svg viewBox="0 0 8 13" fill="none"><path d="m1.2 1.2 5.2 5.3-5.2 5.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div>'
                );
            }

            rekey = keys;
            keys();

            var start = next(files);

            open(start.info.season, start);
        };

        episodes.hide = function () {
            clearTimeout(timer);
            clearInterval(poll);
            refresh = null;
            rekey = null;
        };

        // Пока раздача отвечает: тот же экран с заготовками строк и числом подключённых раздающих
        var poll = null;

        function wait(modal) {
            var movie = episodes.movie || (Lampa.Activity.active() || {}).movie || {};
            var frame = $('<div class="my-ep__frame"></div>');
            var info = $('<div class="my-ep__info"><div class="my-ep__name"></div><div class="my-ep__meta"><span></span></div><div class="my-wait__bar"><i></i></div></div>');
            var status = info.find('.my-ep__meta span').text('Подключаемся к раздаче');
            var url = picture(movie.backdrop_path, 'w1280');
            var rows = '';

            info.find('.my-ep__name').text(movie.title || movie.name || '');

            if (movie.number_of_seasons || movie.first_air_date) {
                for (var i = 0; i < 5; i++) rows += '<div class="my-wait__row"><div class="my-wait__pic"></div><div class="my-wait__lines"><i></i><i></i></div></div>';
            }

            modal.addClass('my-ep my-wait').prepend(frame, '<div class="my-ep__shade"></div>', info, '<div class="my-wait__rows">' + rows + '</div>');

            if (url) {
                var image = new Image();

                image.onload = function () {
                    frame.css('background-image', 'url("' + url + '")').addClass('on');
                };
                image.src = url;
            }

            clearInterval(poll);

            poll = setInterval(safe('wait', function () {
                if (!modal.hasClass('my-wait') || !document.body.contains(modal[0])) return clearInterval(poll);

                // Ссылка раздачи становится известна чуть позже, чем открывается окно
                var hash = (/btih:([a-f0-9]{40})/i.exec(episodes.link || '') || [])[1];

                if (!hash || !Lampa.Torserver.url()) return;

                var network = new Lampa.Reguest();

                network.timeout(1500);
                network.silent(Lampa.Torserver.url() + '/torrents', function (json) {
                    if (json && json.active_peers) status.text('Подключено раздающих: ' + json.active_peers);
                }, function () {}, JSON.stringify({ action: 'get', hash: hash.toLowerCase() }));
            }), 1000);
        }

        function ready(modal) {
            clearInterval(poll);
            modal.removeClass('my-ep my-wait').children('.my-ep__frame,.my-ep__shade,.my-ep__info,.my-wait__rows').remove();
        }

        // Lampa заново назначает кнопки окну, когда поверх него закрывается другое
        Lampa.Modal.listener.follow('toggle', safe('episodes', function () {
            if (rekey) setTimeout(safe('episodes', function () {
                if (rekey) rekey();
            }), 0);
        }));

        Lampa.Modal.listener.follow('fullshow', safe('wait', function (e) {
            if (e.html.find('.modal-loading').length) wait(e.html);
        }));

        // Вместо загрузки пришло другое содержимое: список файлов или ошибка
        Lampa.Modal.listener.follow('update', safe('wait', function (e) {
            if (e.html.hasClass('my-wait')) ready(e.html);
        }));

        Lampa.Modal.listener.follow('close', function () {
            clearInterval(poll);
        });

        Lampa.Timeline.listener.follow('update', safe('episodes', function () {
            if (refresh) refresh();
        }));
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
        var launch = null; // запуск без окна файлов: {started: плеер уже открыт}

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
            episodes.link = item.link;
            episodes.movie = item.card;

            Lampa.Torrent.start(picked, item.card);
        }

        // Сезон из названия раздачи: «3 сезон: 1-8 серии», «Сезон: 3», «S03». Несколько сезонов - 0
        function seasonOf(title) {
            title = title || '';

            if (/\d+\s*[-–,]\s*\d+\s*(?:-?й\s*)?сезон/i.test(title)) return 0; // «1-2 сезоны»

            var found = /(\d+)\s*(?:-?й\s*)?сезон/i.exec(title); // «3 сезон: 1-8 серии»

            if (!found) {
                if (/сезоны?:?\s*\d+\s*[-–,]\s*\d+|\bs\d+\s*[-–]\s*s?\d+/i.test(title)) return 0; // «Сезон: 1-3», «S01-S05»

                found = /сезон:?\s*(\d+)/i.exec(title) || /season\s*(\d+)/i.exec(title) || /\bs(\d{1,2})(?:e\d+.*)?\b/i.exec(title);
            }

            return found ? parseInt(found[1]) : 0;
        }

        // Если в именах файлов сезона нет, Lampa считает его первым: путаются и серии, и отметки о просмотре.
        // Подставляем сезон из названия раздачи.
        var parse = Lampa.Torserver.parse;

        Lampa.Torserver.parse = function (data) {
            var path = data.path || '';
            var number = 0;
            var parts = path.replace(/_/g, ' ').split('/');
            var folder = /(?:season|сезон)\s*(\d+)|(\d+)\s*(?:season|сезон)|\bs(\d+)\b/i.exec(parts[parts.length - 2] || '');
            var pair = /^(\d{1,3})\s*[-–]\s*\d{1,3}(?=\D)/.exec(parts[parts.length - 1]);

            // «Season 02/01-02. Название» - две серии в одном файле, а не «сезон 1, серия 2»
            if (folder && pair && !data.is_file) {
                var both = {};

                for (var key in data) both[key] = data[key];

                both.path = 's' + parseInt(folder[1] || folder[2] || folder[3]) + 'e' + parseInt(pair[1]);

                return parse(both);
            }

            if (!data.is_file && data.movie && data.movie.number_of_seasons > 1 && !/сезон|season|\bs\d+/i.test(path.replace(/_/g, ' ')) && !/\b\d{1,2}[x-]\d+\b/i.test(path.split('/').pop())) {
                number = seasonOf(picked && picked.title);
            }

            if (number < 2 || number > data.movie.number_of_seasons) return parse(data);

            var copy = {};

            for (var name in data) copy[name] = data[name];

            copy.path = 'season ' + number + '/' + path.split('/').pop();

            return parse(copy);
        };

        // Какой файл включить сам: продолжаемый или единственный. Иначе выбирает человек
        function target(files) {
            if (resume) {
                for (var i = 0; i < files.length; i++) {
                    if (files[i].path == resume.path) {
                        // серия досмотрена - включаем следующую
                        return finished(resume) && files[i + 1] ? files[i + 1] : files[i];
                    }
                }
            }

            return files.length == 1 ? files[0] : null;
        }

        // Окно файлов при таком запуске не показываем: оно нужно Lampa внутри, но человеку там нечего выбирать
        function cover(on) {
            $('body').toggleClass('my-direct', on);
        }

        // Закрыть скрытое окно: вернулись из плеера или отменили загрузку
        function leave() {
            if (!launch) return;

            launch = null;

            if (Lampa.Controller.enabled().name == 'modal') Lampa.Controller.back();

            cover(false);
        }

        Lampa.Modal.listener.follow('toggle', safe('direct', function () {
            if (!launch) return;

            if (launch.started) return setTimeout(safe('direct', leave), 0);

            var current = launch;

            // Загрузка закончилась: либо сейчас откроется плеер, либо её отменили
            setTimeout(safe('direct', function () {
                if (launch === current && !current.started) leave();
            }), 300);
        }));

        // Внешний плеер закрылся, Lampa снова на экране
        function returned() {
            if (launch && launch.started && Date.now() - launch.started > 1500) leave();
        }

        window.addEventListener('focus', safe('direct', returned));
        window.addEventListener('keydown', safe('direct', returned), true);
        document.addEventListener('visibilitychange', safe('direct', function () {
            if (!document.hidden) returned();
        }));

        Lampa.Timeline.listener.follow('update', safe('direct', function () {
            setTimeout(safe('direct', returned), 0);
        }));

        Lampa.Listener.follow('torrent', safe('torrent', function (e) {
            if (e.type == 'onenter') {
                picked = e.element;
                episodes.link = picked.MagnetUri || picked.Link;
                resume = null;
            }
        }));

        Lampa.Listener.follow('torrent_file', safe('torrent_file', function (e) {
            if (e.type == 'list_open') {
                var current = opened = [];

                launch = null;
                cover(Boolean(target(e.items || [])));

                // Список файлов строится сразу после этого события, запускаем, когда он готов
                setTimeout(safe('autoplay', function () {
                    if (current !== opened) return; // раздачу успели закрыть

                    var file = target(opened);

                    resume = null;

                    if (file) {
                        launch = {};
                        file.item.trigger('hover:enter');
                    }
                    else {
                        cover(false);
                        if (opened.length > 1) episodes.show(opened, e.params || {});
                    }
                }), 0);
            }
            else if (e.type == 'render') opened.push({ path: e.element.path, item: e.item, element: e.element });
            else if (e.type == 'onenter') {
                if (launch) launch.started = Date.now();

                remember(e.element, e.params && e.params.movie);
            }
            else if (e.type == 'list_close') {
                opened = [];
                picked = null;
                resume = null;
                launch = null;
                cover(false);
                episodes.hide();
                episodes.movie = null;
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

    // Карточки и списки серий, закрытые сервером CUB (он отвечает {blocked: true}), загружать напрямую с TMDB.
    // Остальное идёт как обычно. Если TMDB недоступен (нет VPN), карточка покажет прежнее окно, а серии останутся без описаний.
    block('unblock', function () {
        var closed = {}; // что сервер закрыл: 'movie/123'
        var api = null;

        function direct(url) {
            var found = /^\/?((movie|tv)\/\d+)/.exec(url || '');

            return found && closed[found[1]] ? 'https://api.themoviedb.org/3/' + url.replace(/^\//, '') : api.apply(this, arguments);
        }

        // Адрес TMDB меняют и другие плагины, поэтому проверяем перед каждым запросом
        function hook() {
            if (Lampa.TMDB.api !== direct) {
                api = Lampa.TMDB.api;
                Lampa.TMDB.api = direct;
            }
        }

        function blocked(data) {
            if (!data) return false;

            for (var name in data) {
                if (data[name] && data[name].blocked === true) return true;
            }

            return false;
        }

        var full = Lampa.Api.full;

        Lampa.Api.full = function (params, done, fail) {
            hook();

            return full(params, function (data) {
                var key = (params.method || 'movie') + '/' + params.id;

                // closed могли отметить раньше, по списку серий, поэтому смотрим, пробовали ли уже TMDB напрямую
                if (!blocked(data) || (closed[key] && params.source == 'tmdb')) return done(data);

                closed[key] = true;
                params.source = 'tmdb';

                full(params, done, function () {
                    if (data.movie && data.movie.blocked) done(data);
                    else fail.apply(null, arguments);
                });
            }, fail);
        };

        var seasons = Lampa.Api.seasons;

        Lampa.Api.seasons = function (tv, from, done) {
            hook();

            // Без списка серий окно файлов Lampa падает с ошибкой «reading 'filter'»
            function clean(data) {
                var result = {};

                for (var season in data) {
                    if (data[season] && Array.isArray(data[season].episodes)) result[season] = data[season];
                }

                done(result);
            }

            return seasons(tv, from, function (data) {
                var key = 'tv/' + tv.id;

                if (!blocked(data)) return clean(data);

                closed[key] = true;
                seasons(tv, from, clean);
            });
        };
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
