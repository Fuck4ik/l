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

    // Разбор раздачи: качество, озвучка, сезон и серии, дата, нужная скорость.
    // Из названия и из того, что прислал парсер (info, ffprobe).
    var release = {};

    block('release', function () {
        // Озвучки по порядку предпочтения: [название, как искать]
        var STUDIOS = [
            ['LostFilm', /lost\s?film/i], ['Кубик в Кубе', /кубик\s*в\s*кубе/i], ['HDRezka', /hd\s?rezka/i], ['Red Head Sound', /red head sound|\brhs\b/i],
            ['TVShows', /tv\s?shows/i], ['NewStudio', /new\s?studio/i], ['Jaskier', /jaskier/i], ['AlexFilm', /alex\s?film/i], ['NewComers', /newcomers/i],
            ['ColdFilm', /cold\s?film/i], ['Кураж-Бамбей', /кураж|kurazh/i], ['Амедиа', /амедиа|amedia/i], ['BaibaKo', /baibako/i], ['Пифагор', /пифагор/i],
            ['Невафильм', /нева\s?фильм|nevafilm/i], ['Мосфильм', /мосфильм/i], ['СВ-Дубль', /св[\s-]дубль/i], ['ViruseProject', /viruse/i], ['Ultradox', /ultradox/i],
            ['LE-Production', /le[\s-]production/i], ['IdeaFilm', /idea\s?film/i], ['Дублин', /дублин/i], ['Нетфликс', /netflix.{0,12}(?:дуб|dub)/i], ['AniLibria', /anilibria/i],
            ['AniDUB', /anidub/i], ['SHIZA', /shiza/i], ['Studio Band', /studio\s?band/i], ['DreamCast', /dream\s?cast/i], ['1+1', /1\+1/],
            ['Гаврилов', /гаврилов/i], ['Володарский', /володарск/i], ['Михалёв', /михал[её]в/i], ['Гоблин', /гоблин|пучков/i], ['Сербин', /сербин/i],
            ['Живов', /живов/i], ['Яроцкий', /яроцк/i], ['Кашкин', /кашкин/i], ['Есарев', /есарев/i], ['Немахов', /немахов/i]
        ];
        // Обозначения: Дб, ПМ, MVO и прочие пишут отдельным словом
        function mark(list) {
            return new RegExp('(?:^|[\\s,|(\\[\\]/+])(?:\\d\\s?x\\s?)?(?:' + list + ')(?=$|[\\s,|)\\]\\[/+(])', 'i');
        }
        var TYPES = [
            ['Дубляж', /дублир|дубляж/i, mark('dub|дб|д|d')],
            ['Многоголосый', /многоголос/i, mark('mvo|пм|лм|p|l')],
            ['Двухголосый', /дву[хг]\S*голос|двуголос/i, mark('dvo|пд|лд|p2|l2')],
            ['Одноголосый', /авторск|одноголос/i, mark('avo|vo|ап|ло|по|l1|p1|а')]
        ];

        function number(text) {
            return parseInt(text, 10);
        }

        function normal(text) {
            return (text || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
        }

        release.seasons = function (title) {
            var m = /(\d{1,2})\s*[-–,]\s*(\d{1,2})\s*(?:-?й\s*)?сезон/i.exec(title);

            if (!m && !/\d{1,2}\s*(?:-?й\s*)?сезон/i.test(title)) m = /сезоны?:?\s*(\d{1,2})\s*[-–,]\s*(\d{1,2})(?!\d)/i.exec(title);
            if (!m) m = /\bs(?:easons?\s*)?(\d{1,2})\s*[-–]\s*s?(\d{1,2})\b(?!\s*(?:из|of))/i.exec(title);
            if (m && number(m[2]) > number(m[1])) return [number(m[1]), number(m[2])];

            m = /(\d{1,2})\s*(?:-?й\s*)?сезон/i.exec(title) || /сезон:?\s*(\d{1,2})/i.exec(title) || /season\s*(\d{1,2})/i.exec(title) || /\bs(\d{1,2})(?=e\d|\b)/i.exec(title) || /\b(\d{1,2})x\d{1,3}\b/i.exec(title);

            return m ? [number(m[1]), number(m[1])] : null;
        };

        release.episodes = function (title) {
            var OF = '(?:\\s*(?:сери[яий]*|эпизод\\S*)?\\s*(?:из|of)\\s*(\\d{1,3}|[?x]+))?';
            var list = [
                [new RegExp('s\\d{1,2}\\s?e(\\d{1,3})\\s*[-–]\\s*(?:s\\d{1,2})?e?(\\d{1,3})' + OF, 'i')],
                [new RegExp('(?:сери[ия]|эпизоды?|episodes?):?\\s*(\\d{1,3})\\s*[-–]\\s*(\\d{1,3})(?!\\d)' + OF, 'i')],
                [new RegExp('(?:^|[^\\d.-])(\\d{1,3})\\s*[-–]\\s*(\\d{1,3})\\s*(?:сери[яий]+|эпизод\\S*)' + OF, 'i')],
                [/(?:^|[^\d.-])(\d{1,3})\s*[-–]\s*(\d{1,3})\s*(?:из|of)\s*(\d{1,3}|[?x]+)/i],
                [new RegExp('\\d{1,2}x(\\d{1,3})\\s*[-–]\\s*(\\d{1,3})(?!\\d)' + OF, 'i')],
                [new RegExp('s\\d{1,2}\\s?e(\\d{1,3})' + OF, 'i'), 1],
                [new RegExp('(?:сери[ия]|эпизод|episode):?\\s*(\\d{1,3})(?!\\d)' + OF, 'i'), 1],
                [new RegExp('(?:^|\\D)(\\d{1,3})\\s*(?:-?я\\s*)?серия' + OF, 'i'), 1],
                [/[[(](\d{1,3})\s*(?:из|of)\s*(\d{1,3})[\])]/i, 2]
            ];

            for (var i = 0; i < list.length; i++) {
                var m = list[i][0].exec(title);

                if (!m) continue;

                var kind = list[i][1];
                var from = kind == 2 ? 1 : number(m[1]);
                var to = kind ? number(m[1]) : number(m[2]);
                var total = number(kind ? m[2] : m[3]) || 0;

                if (to >= from) return { from: from, to: to, total: total };
            }

            return null;
        };

        release.voices = function (title, info, probe) {
            var text = title + ' | ' + (info || []).join(' | ') + ' | ' + (probe || []).join(' | ');
            var found = [];
            var types = [];

            TYPES.forEach(function (type) {
                // Короткие обозначения ищем только в названии и вне описания субтитров
                if (type[1].test(text) || type[2].test(title.replace(/(?:sub|ст|субтитр)\S*\s*\([^)]*\)/ig, ' '))) types.push(type[0]);
            });

            STUDIOS.forEach(function (studio) {
                if (studio[1].test(text)) found.push(studio[0]);
            });

            if (types[0] == 'Дубляж') found.unshift('Дубляж');
            else if (!found.length && types.length) found.push(types[0]);

            return found;
        };

        // Название раздачи про этот фильм или сериал
        release.matches = function (title, movie, year) {
            var text = ' ' + normal(title) + ' ';
            var names = [movie.title, movie.name, movie.original_title, movie.original_name].map(normal).filter(Boolean);
            var same = names.some(function (name) {
                return text.indexOf(' ' + name + ' ') >= 0;
            });

            if (!same) return false;

            var own = number((movie.release_date || movie.first_air_date || '') + '') || 0;

            return movie.number_of_seasons || !year || !own || Math.abs(year - own) <= 1;
        };

        release.parse = function (element, movie) {
            var title = element.Title || '';
            var info = element.info || {};
            var probe = element.ffprobe || [];
            var video = probe.filter(function (one) { return one.codec_type == 'video'; })[0] || {};
            var audio = probe.filter(function (one) { return one.codec_type == 'audio'; });
            var langs = audio.map(function (one) { return ((one.tags || {}).language || '').toLowerCase(); });
            var subs = probe.filter(function (one) { return one.codec_type == 'subtitle'; }).map(function (one) { return ((one.tags || {}).language || '').toLowerCase(); });
            var size = parseInt(element.Size) || 0;
            var item = { element: element, title: title, seeds: parseInt(element.Seeders) || 0, size: size, viewed: !!element.viewed };

            // Качество
            var height = parseInt(info.quality) || 0;

            if (video.width >= 3000) height = 2160;
            else if (/2160[pр]|\b4k\b|\buhd\b|ultra\s?hd/i.test(title)) height = 2160;
            else if (/1080[piр]|full\s?hd/i.test(title)) height = 1080;
            else if (/720[pр]/i.test(title)) height = 720;
            else if (!height && video.width) height = video.width >= 1800 ? 1080 : video.width >= 1200 ? 720 : 480;
            else if (!height && /blu-?ray|bdremux/i.test(title)) height = 1080;

            item.quality = height >= 2160 ? '4К' : height >= 1080 ? '1080p' : height >= 720 ? '720p' : 'SD';
            item.note = '';

            if (/\b(?:hd)?cam(?:rip)?\b|\b(?:hd)?ts(?:rip)?\b|telesync|\b(?:hd)?tc\b|telecine|экранк/i.test(title)) item.note = 'Экранка';
            else if (/\b3d\b|\bsbs\b|стереопара/i.test(title)) item.note = '3D';
            else if (/dolby\s?vision|\bdv\b|\bdovi\b/i.test(title)) item.note = 'Dolby Vision';
            else if (/\bhdr(?:10\+?)?\b/i.test(title) || /hdr/i.test(info.videotype || '')) item.note = 'HDR';

            // Озвучка
            item.voices = release.voices(title, info.voices, audio.map(function (one) { return (one.tags || {}).title || ''; }));
            item.native = movie.original_language == 'ru';
            item.russian = item.native || item.voices.length > 0 || langs.indexOf('rus') >= 0 || langs.indexOf('ru') >= 0 || /(?:^|[^a-zа-я])(?:rus?|ру)(?=$|[^a-zа-я])|русск/i.test(title.replace(/(?:sub|ст|субтитр)\S*\s*[([:]?\s*(?:rus?|рус)[^)\]]*/ig, ' '));
            item.voice = item.voices.length ? item.voices.slice(0, 2).join(', ') + (item.voices.length > 2 ? ' и ещё ' + (item.voices.length - 2) : '') : item.native ? 'На русском' : item.russian ? 'Русский звук' : 'Без русского звука';

            // Подробности для панели слева
            var other = [];

            langs.forEach(function (code) {
                var name = { eng: 'английский', ukr: 'украинский', jpn: 'японский', kor: 'корейский', fra: 'французский', fre: 'французский', ger: 'немецкий', deu: 'немецкий', spa: 'испанский', ita: 'итальянский', tur: 'турецкий' }[code];

                if (name && other.indexOf(name) < 0) other.push(name);
            });

            if (!other.length && /original|\beng?\b|оригинал/i.test(title) && !item.native) other.push('оригинал');

            var channels = Math.max.apply(null, [0].concat(audio.map(function (one) { return one.channels || 0; })));

            item.sound = (item.voices.length ? item.voices : item.russian ? ['русский'] : []).concat(other);
            item.channels = channels >= 8 ? '7.1' : channels >= 6 ? '5.1' : '';
            item.subs = [];

            if (subs.indexOf('rus') >= 0 || /(?:sub|ст|субтитр)\S*\s*[([:]?\s*[^)\]|]*(?:rus?|рус)/i.test(title)) item.subs.push('русские');
            if (subs.indexOf('eng') >= 0 || /(?:sub|субтитр)\S*\s*[([:]?\s*[^)\]|]*(?:eng|англ)/i.test(title)) item.subs.push('английские');
            if (!item.subs.length && (subs.length || /(?:^|[\s,|+([])(?:sub|ст|субтитры)(?=$|[\s,|)\]])/i.test(title))) item.subs.push('есть');

            item.frame = video.width ? video.width + '×' + video.height : '';

            // Сезон и серии
            var tv = !!movie.number_of_seasons;
            var year = /(?:^|\D)((?:19|20)\d\d)(?=\D|$)(?!\s*[pр])/.exec(title.replace(/\b\d{3,4}\s?[xх×]\s?\d{3,4}\b/g, ' '));

            item.year = year ? number(year[1]) : 0;

            if (tv) {
                var seasons = release.seasons(title);

                if (!seasons && info.seasons && info.seasons.length) seasons = [Math.min.apply(null, info.seasons), Math.max.apply(null, info.seasons)];

                item.seasons = seasons || [1, 1];
                item.episodes = release.episodes(title);
            }

            item.match = release.matches(title, movie, item.year);

            // Дата публикации
            var time = element.PublisTime || new Date(element.PublishDate).getTime();

            item.time = time > 0 ? time : 0;

            // Нужная скорость, Мбит/с
            var runtime = movie.runtime || 0;

            if (tv) {
                var one = (movie.episode_run_time || [])[0] || (movie.last_episode_to_air || {}).runtime || 0;

                runtime = item.episodes && item.seasons[0] == item.seasons[1] ? one * (item.episodes.to - item.episodes.from + 1) : 0;
            }

            item.speed = runtime && size ? Math.round(size * 8 / (runtime * 60) / 1e6) : 0;

            return item;
        };
    });

    // Экран раздач. Влево-вправо - порядок (лучшие, больше раздают, новые), вверх - фильтры,
    // слева подробности раздачи под фокусом. Прежний экран Lampa: «Ещё фильтры» - «Прежний список».
    block('releases', function () {
        var ORDER = ['Лучшие', 'Больше раздают', 'Новые'];
        var LIMIT = 45;  // Мбит/с: столько уверенно держат раздачи, более тяжёлые могут останавливаться
        var PART = 20;   // сколько строк добавлять за раз
        var DAY = 86400000;
        var MONTHS = 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
        var original = Lampa.Component.get('torrents');

        // Контейнер экрана в Lampa без своей высоты и начинается под шапкой в 4em
        $('head').append('<style>' + [
            '.my-tor{position:absolute;top:-4em;left:0;right:0;height:100vh;overflow:hidden;background:#0c0e13;color:#fff}',
            '.my-tor__frame,.my-tor__shade{position:absolute;top:0;left:0;right:0;bottom:0}',
            '.my-tor__frame{right:34%;background-size:cover;background-position:center 20%;opacity:0;transition:opacity .35s}',
            '.my-tor__frame.on{opacity:1}',
            '.my-tor__shade{background:linear-gradient(90deg,rgba(12,14,19,0) 0%,rgba(12,14,19,.3) 34%,#0c0e13 62%),linear-gradient(0deg,#0c0e13 14%,rgba(12,14,19,.82) 48%,rgba(12,14,19,.25) 82%)}',
            '.my-tor__info{position:absolute;left:3.4em;bottom:2.8em;width:34%}',
            '.my-tor__name{font-size:2.6em;font-weight:600;line-height:1.1;max-height:2.2em;overflow:hidden}',
            '.my-tor__state{font-size:1.15em;margin-top:.6em;color:#ffd54a;min-height:1.3em}',
            '.my-tor__facts{margin-top:1.1em}',
            '.my-tor__fact{display:flex;font-size:1.08em;line-height:1.35;margin-top:.5em}',
            '.my-tor__fact>span{flex:none;width:7.2em;color:rgba(255,255,255,.55)}',
            '.my-tor__orig{font-size:.92em;line-height:1.4;margin-top:1.2em;color:rgba(255,255,255,.45);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;word-break:break-word}',
            '.my-tor__side{position:absolute;top:4.6em;right:3.4em;bottom:0;width:54%}',
            '.my-tor__tabs{display:flex;align-items:center;height:2.9em}',
            '.my-tor__tab{font-size:1.15em;padding:.45em .85em;color:rgba(255,255,255,.62)}',
            '.my-tor__tab.active{color:#fff;box-shadow:inset 0 -.16em 0 #fff}',
            '.my-tor__arrow{width:1.4em}.my-tor__arrow svg{display:block;width:.75em;height:1.2em}.my-tor__arrow.off{opacity:.2}',
            '.my-tor__arrow.next{margin-left:.6em}',
            '.my-tor__chips{display:flex;margin:.7em 0 .7em 1em;height:2.2em;overflow:hidden}',
            '.my-tor__chip{font-size:1em;line-height:2.2em;padding:0 .85em;margin-right:.6em;border-radius:.5em;background:rgba(255,255,255,.1);color:rgba(255,255,255,.75);white-space:nowrap}',
            '.my-tor__chip.set{color:#ffd54a}',
            '.my-tor__chip.focus{background:#fff;color:#0c0e13}',
            '.my-tor__list{position:absolute;top:6.5em;left:0;right:0;bottom:0}',
            '.my-tor__list .scroll{height:100%}',
            '.my-tor__list .scroll__content{height:100%;padding:0}',
            '.my-tor__list .scroll__body{padding-bottom:2.5em}',
            '.my-tor__day{font-size:1.02em;color:rgba(255,255,255,.55);padding:.7em 1em .4em}',
            '.my-rel{display:flex;align-items:center;padding:.65em 1.25em .65em 1em;margin-bottom:.25em;border-radius:.7em;min-height:4.4em;box-sizing:border-box}',
            '.my-rel.focus{background:#fff;color:#0c0e13}',
            '.my-rel__q{flex:none;width:5.9em}',
            '.my-rel__q b{display:block;font-size:1.55em;font-weight:600;line-height:1.05}',
            '.my-rel__q span{display:block;font-size:.88em;opacity:.7;margin-top:.2em}',
            '.my-rel__mid{flex:1;min-width:0;padding-right:1em}',
            '.my-rel__voice{font-size:1.3em;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.my-rel__sub{font-size:1em;line-height:1.35;margin-top:.12em;opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.my-rel__sub.mark{opacity:1}',
            '.my-rel__sub i{font-style:normal}.my-rel__sub .new{color:#ffd54a}.my-rel__sub .warn{color:#ff9d7a}.my-rel__sub.mark em{font-style:normal;opacity:.65}',
            '.my-rel.focus .new{color:#8a6100}.my-rel.focus .warn{color:#b3401a}',
            '.my-rel__end{flex:none;text-align:right;white-space:nowrap}',
            '.my-rel__end b{display:block;font-weight:400;font-size:1.25em}',
            '.my-rel__end span{display:block;font-size:.95em;opacity:.65;margin-top:.25em}',
            '.my-rel.rest{min-height:3.4em;color:rgba(255,255,255,.65)}.my-rel.rest.focus{color:#0c0e13}',
            '.my-rel.rest .my-rel__mid{font-size:1.08em}',
            '.my-tor__wait{height:4.4em;margin-bottom:.25em;padding:.9em 1em;display:flex;align-items:center;box-sizing:border-box;animation:my-pulse 1.6s ease-in-out infinite}',
            '.my-tor__wait i{display:block;height:1.5em;width:4.2em;border-radius:.3em;background:#2b303c;margin-right:1.7em}',
            '.my-tor__wait i+i{flex:1;margin-right:4em;height:1.2em}.my-tor__wait i+i+i{flex:none;width:5em;margin-right:0}',
            '.my-tor__wait:nth-child(2){animation-delay:.15s}.my-tor__wait:nth-child(3){animation-delay:.3s}.my-tor__wait:nth-child(4){animation-delay:.45s}.my-tor__wait:nth-child(5){animation-delay:.6s}',
            '.my-tor__empty{padding:2em 1em;font-size:1.2em;line-height:1.5;color:rgba(255,255,255,.75)}'
        ].join('') + '</style>');

        function plural(count, one, few, many) {
            var ten = count % 10;
            var hundred = count % 100;

            return ten == 1 && hundred != 11 ? one : ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? few : many;
        }

        function bytes(size) {
            var gb = size / 1073741824;

            if (!size) return '';
            if (gb < 1) return Math.round(size / 1048576) + ' МБ';

            return (gb < 100 ? gb.toFixed(1) : Math.round(gb) + '').replace('.', ',') + ' ГБ';
        }

        function seeds(count) {
            return count ? count + ' ' + plural(count, 'раздаёт', 'раздают', 'раздают') : 'никто не раздаёт';
        }

        function midnight(time) {
            var date = new Date(time);

            return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
        }

        function daysAgo(time) {
            return Math.round((midnight(Date.now()) - midnight(time)) / DAY);
        }

        function day(time) {
            var date = new Date(time);
            var ago = daysAgo(time);

            if (ago == 0) return 'сегодня';
            if (ago == 1) return 'вчера';
            if (ago == -1) return 'завтра';

            return date.getDate() + ' ' + MONTHS[date.getMonth()] + (date.getFullYear() != new Date().getFullYear() && Math.abs(ago) > 60 ? ' ' + date.getFullYear() : '');
        }

        function clock(time) {
            var date = new Date(time);

            return ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2);
        }

        function period(time) {
            var ago = time ? daysAgo(time) : 1e6;

            return ago <= 0 ? 'Сегодня' : ago == 1 ? 'Вчера' : ago < 7 ? 'На этой неделе' : ago < 31 ? 'За последний месяц' : 'Раньше';
        }

        function airTime(text) {
            var part = /^(\d{4})-(\d\d)-(\d\d)/.exec(text || '');

            return part ? new Date(+part[1], part[2] - 1, +part[3]).getTime() : 0;
        }

        // Сколько серий сезона уже вышло, 0 - неизвестно
        function aired(movie, number) {
            var last = movie.last_episode_to_air;

            if (last && last.season_number == number) return last.episode_number || 0;
            if (last && last.season_number < number) return 0;

            var season = (movie.seasons || []).filter(function (one) {
                return one.season_number == number;
            })[0];

            return season ? season.episode_count || 0 : 0;
        }

        // Насколько раздача подходит: сезон, озвучка, качество, раздающие
        function score(item, movie) {
            var good = { 'Дубляж': 30, 'LostFilm': 29, 'Кубик в Кубе': 28, 'HDRezka': 27, 'Red Head Sound': 27, 'TVShows': 25, 'NewStudio': 25, 'Jaskier': 25, 'AlexFilm': 25, 'Многоголосый': 16, 'Двухголосый': 9, 'Одноголосый': 5 };
            var sum = item.native ? 28 : item.voices.length ? Math.max.apply(null, item.voices.map(function (name) { return good[name] || 20; })) : 10;

            sum += { '4К': 26, '1080p': 24, '720p': 12, 'SD': 2 }[item.quality];
            sum += item.note == 'HDR' || item.note == 'Dolby Vision' ? 2 : item.note == 'Экранка' ? -70 : item.note == '3D' ? -45 : 0;
            sum += item.seeds ? Math.min(Math.log(item.seeds + 1) / Math.LN2 * 4, 32) : -70;

            if (item.seeds && item.seeds < 3) sum -= 25;
            if (item.speed > LIMIT) sum -= 22;
            if (item.viewed) sum += 60; // эту раздачу уже открывали, скорее всего смотрят её

            if (movie.number_of_seasons) {
                sum += item.seasons[1] * 200 + (item.seasons[1] - item.seasons[0]) * 5;

                if (item.episodes) {
                    // Сколько вышедших серий сезона в раздаче не хватает
                    var lag = aired(movie, item.seasons[1]) - item.episodes.to;

                    if (lag > 0) sum -= 45 + Math.min(lag, 10) * 4;
                    if (item.episodes.from > 1) sum -= 20;
                }
            }

            return sum;
        }

        function Releases(object) {
            var movie = object.movie;
            var tv = !!movie.number_of_seasons;
            var comp = this;
            var last = movie.last_episode_to_air || null;
            var next = movie.next_episode_to_air || null;
            var html = $('<div class="my-tor"><div class="my-tor__frame"></div><div class="my-tor__shade"></div><div class="my-tor__info"><div class="my-tor__name"></div><div class="my-tor__state"></div><div class="my-tor__facts"></div><div class="my-tor__orig"></div></div><div class="my-tor__side"><div class="my-tor__tabs"></div><div class="my-tor__chips"></div><div class="my-tor__list"></div></div></div>');
            var scroll = new Lampa.Scroll({ over: true });
            var tab = Math.max(0, Math.min(2, parseInt(Lampa.Storage.get('my_releases_order', '0')) || 0));
            var filter = {};     // {season, quality, voice, tracker}
            var all = [];        // все раздачи
            var shown = [];      // что показываем сейчас, по порядку
            var hidden = 0;      // сколько свёрнуто
            var unfold = false;  // показать свёрнутые
            var drawn = 0;
            var zone = 'rows';
            var focused = null;  // строка под фокусом
            var ready = false;
            var destroyed = false;

            function chips() {
                return html.find('.my-tor__chip');
            }

            function rows() {
                return html.find('.my-rel,.my-tor__list .my-tor__chip');
            }

            // ---- слева

            function state(item) {
                var text = '';

                if (tv && last && last.air_date) {
                    var there = all.some(function (one) {
                        return one.match && one.russian && has(one, last);
                    });
                    var any = there || all.some(function (one) {
                        return one.match && has(one, last);
                    });
                    var fresh = daysAgo(airTime(last.air_date)) <= 14;

                    if (fresh) text = 'Серия ' + last.episode_number + ' вышла ' + day(airTime(last.air_date)) + ', ' + (there ? 'в раздачах уже есть' : any ? 'в раздачах пока без перевода' : 'раздач пока нет');
                    else if (next && next.air_date) text = 'Серия ' + next.episode_number + (next.season_number != last.season_number ? ' сезона ' + next.season_number : '') + ' выйдет ' + day(airTime(next.air_date));
                    else if (/ended|cancel/i.test(movie.status || '')) text = 'Сериал завершён, ' + movie.number_of_seasons + ' ' + plural(movie.number_of_seasons, 'сезон', 'сезона', 'сезонов');
                }

                if (item && !text) {
                    if (!item.seeds) text = 'Никто не раздаёт, вряд ли запустится';
                    else if (item.seeds < 3) text = 'Мало раздающих, может не загрузиться';
                    else if (item.speed > LIMIT) text = 'Может останавливаться: нужно ' + item.speed + ' Мбит/с';
                    else if (item.speed) text = 'Скорости должно хватить';
                }

                return text;
            }

            function has(item, episode) {
                return item.seasons[1] == episode.season_number && item.episodes && item.episodes.to >= episode.episode_number && (item.seasons[0] != item.seasons[1] || item.episodes.from <= episode.episode_number);
            }

            // Текущий сезон ещё выходит, и раздача про него
            function airing(item) {
                return last && item.seasons[0] == item.seasons[1] && item.seasons[1] == last.season_number && item.episodes;
            }

            function total(item) {
                if (item.episodes && item.episodes.total) return item.episodes.total;

                var season = (movie.seasons || []).filter(function (one) {
                    return one.season_number == item.seasons[1];
                })[0];

                return item.seasons[0] == item.seasons[1] && season ? season.episode_count : 0;
            }

            function range(item) {
                return item.episodes.from == item.episodes.to ? 'Серия ' + item.episodes.to : 'Серии ' + item.episodes.from + '-' + item.episodes.to;
            }

            function info(item) {
                var facts = [];

                html.find('.my-tor__state').text(state(item));

                if (item) {
                    if (tv) {
                        if (last && (movie.seasons || []).length) {
                            var season = movie.seasons.filter(function (one) {
                                return one.season_number == last.season_number;
                            })[0];

                            if (season && season.episode_count > last.episode_number) facts.push(['Сезон ' + last.season_number, 'вышло ' + last.episode_number + ' ' + plural(last.episode_number, 'серия', 'серии', 'серий') + ' из ' + season.episode_count + (next && next.air_date ? ', следующая ' + day(airTime(next.air_date)) : '')]);
                        }

                        facts.push(['В раздаче', (item.seasons[0] == item.seasons[1] ? 'сезон ' + item.seasons[0] : 'сезоны ' + item.seasons.join('-')) + (item.episodes ? ', ' + range(item).toLowerCase() + (total(item) ? ' из ' + total(item) : '') : '')]);
                    }

                    if (item.sound.length) facts.push(['Звук', item.sound.join(', ') + (item.channels ? ' ' + item.channels : '')]);
                    if (item.subs.length) facts.push(['Субтитры', item.subs.join(', ')]);
                    if (item.speed || item.frame) facts.push(['Поток', [item.speed ? item.speed + ' Мбит/с' : '', item.frame].filter(Boolean).join(', ')]);
                    facts.push(['Опубликован', [item.time ? day(item.time) + (daysAgo(item.time) < 2 ? ' в ' + clock(item.time) : '') : '', (item.element.Tracker || '').split(',').slice(0, 3).join(', ')].filter(Boolean).join(', ')]);
                }

                html.find('.my-tor__facts').empty().append(facts.map(function (fact) {
                    return $('<div class="my-tor__fact"></div>').append($('<span></span>').text(fact[0]), $('<div></div>').text(fact[1]));
                }));
                html.find('.my-tor__orig').text(item ? item.title : '');
            }

            // ---- отбор и порядок

            function passes(item) {
                if (filter.season && (item.seasons[0] > filter.season || item.seasons[1] < filter.season)) return false;
                if (filter.quality && item.quality != filter.quality) return false;
                if (filter.voice && item.voices.indexOf(filter.voice) < 0) return false;
                if (filter.tracker && (item.element.Tracker || '').toLowerCase().indexOf(filter.tracker.toLowerCase()) < 0) return false;

                return true;
            }

            function compare(a, b) {
                if (tab == 1) return b.seeds - a.seeds || b.time - a.time;
                if (tab == 2) return b.time - a.time || b.seeds - a.seeds;

                return b.score - a.score || b.seeds - a.seeds;
            }

            function select() {
                var list = all.filter(passes);
                var main = list.filter(function (item) { return item.match && item.russian; });
                var other = list.filter(function (item) { return !(item.match && item.russian); });

                // Ничего подходящего по названию и звуку - показываем всё, что есть
                if (!main.length) {
                    main = other;
                    other = [];
                }

                main.sort(compare);
                other.sort(compare);

                shown = main;
                hidden = other.length;

                if (unfold) {
                    shown = main.concat(other);
                    hidden = 0;
                }
            }

            // ---- строки

            function subline(item) {
                var line = $('<div class="my-rel__sub"></div>');
                var tail = [];
                var badge = '';
                var warn = false;

                if (tv) {
                    var count = total(item);

                    if (item.seasons[0] != item.seasons[1]) tail.push('Сезоны ' + item.seasons.join('-'));
                    else if (item.episodes) {
                        var fresh = airing(item) && has(item, last) && item.time && daysAgo(item.time) < 8 && daysAgo(airTime(last.air_date)) < 11;

                        if (fresh) {
                            badge = 'Новая серия ' + last.episode_number;
                            tail.push(item.episodes.from == item.episodes.to ? 'только она' : 'всего ' + item.episodes.from + '-' + item.episodes.to + (count ? ' из ' + count : ''));
                        }
                        else if (airing(item) && item.episodes.to < last.episode_number) {
                            badge = (item.episodes.from == item.episodes.to ? 'Только серия ' + item.episodes.to : 'Только серии ' + item.episodes.from + '-' + item.episodes.to) + (count ? ' из ' + count : '');
                            warn = true;
                        }
                        else tail.push(range(item) + (count ? ' из ' + count : ''));

                        if (movie.number_of_seasons > 1) tail.push('сезон ' + item.seasons[0]);
                    }
                    else tail.push('Сезон ' + item.seasons[0]);
                }

                if (!badge && item.speed > LIMIT) {
                    badge = 'Может останавливаться: нужно ' + item.speed + ' Мбит/с';
                    warn = true;
                }

                if (tab != 2 && item.time) tail.push(day(item.time));
                if (item.viewed) tail.push('уже открывали');

                if (badge) {
                    line.addClass('mark').append($('<i></i>').addClass(warn ? 'warn' : 'new').text(badge));
                    if (tail.length) line.append($('<em></em>').text(', ' + tail.join(', ')));
                }
                else {
                    var text = tail.join(', ');

                    line.text(text.charAt(0).toUpperCase() + text.slice(1));
                }

                return line;
            }

            function draw(item) {
                var ends = tab == 1 ? [seeds(item.seeds), bytes(item.size)] : tab == 2 ? [item.time ? daysAgo(item.time) < 2 ? clock(item.time) : day(item.time) : 'без даты', [bytes(item.size), seeds(item.seeds)].filter(Boolean).join(', ')] : [bytes(item.size), seeds(item.seeds)];
                var row = $('<div class="my-rel selector"></div>').append(
                    $('<div class="my-rel__q"></div>').append($('<b></b>').text(item.quality), item.note ? $('<span></span>').text(item.note) : ''),
                    $('<div class="my-rel__mid"></div>').append($('<div class="my-rel__voice"></div>').text(item.voice), subline(item)),
                    $('<div class="my-rel__end"></div>').append($('<b></b>').text(ends[0]), $('<span></span>').text(ends[1]))
                );

                row.data('item', item);
                row.on('hover:focus', safe('releases', function () {
                    focus(row, item);
                })).on('hover:hover hover:touch', safe('releases', function () {
                    focused = row[0];
                    Navigator.focused(row[0]);
                    info(item);
                })).on('hover:enter', safe('releases', function () {
                    focused = row[0];
                    start(item, row);
                })).on('hover:long', safe('releases', function () {
                    menu(item, row);
                }));

                return row;
            }

            function focus(row, item) {
                zone = 'rows';
                focused = row[0];
                scroll.update(row, true);
                info(item);

                if (item && shown.indexOf(item) > drawn - 8) more();
            }

            // Добавить следующую часть строк
            function more() {
                var added = [];
                var from = drawn;

                drawn = Math.min(shown.length, drawn + PART);

                for (var i = from; i < drawn; i++) {
                    var item = shown[i];

                    if (tab == 2 && (!i || period(item.time) != period(shown[i - 1].time))) scroll.append($('<div class="my-tor__day"></div>').text(period(item.time)));

                    var row = draw(item);

                    scroll.append(row);
                    added.push(row[0]);
                }

                if (from < shown.length && drawn == shown.length || !shown.length) {
                    if (hidden) added.push(rest()[0]);
                }

                if (from && added.length && Lampa.Controller.enabled().name == 'content') Lampa.Controller.collectionAppend(added);
            }

            // Свёрнутое: без русского звука и с другим названием
            function rest() {
                var row = $('<div class="my-rel rest selector"><div class="my-rel__mid"></div></div>');

                row.find('.my-rel__mid').text('Ещё ' + hidden + ' ' + plural(hidden, 'раздача', 'раздачи', 'раздач') + ': без русского звука или с другим названием');
                row.on('hover:focus', safe('releases', function () {
                    focus(row, null);
                })).on('hover:enter', safe('releases', function () {
                    var place = shown.length;

                    unfold = true;
                    show(place);
                }));
                scroll.append(row);

                return row;
            }

            // Перерисовать список. place - на какую по счёту строку поставить фокус
            function show(place) {
                select();
                scroll.clear();
                drawn = 0;
                focused = null;

                more();
                while (place && drawn <= place && drawn < shown.length) more();

                head();

                if (!shown.length && !hidden) empty(all.length ? 'С такими фильтрами ничего нет.' : 'Раздач не нашлось.', !!all.length);

                var target = html.find('.my-rel').eq(place || 0)[0] || html.find('.my-tor__list .my-tor__chip')[0];

                zone = 'rows';
                focused = target || null;

                if (!target) info(null);

                if (active()) comp.start();
            }

            function active() {
                return !destroyed && comp.activity && Lampa.Activity.active() && Lampa.Activity.active().activity === comp.activity;
            }

            function empty(text, filtered) {
                var box = $('<div class="my-tor__empty"></div>').text(text);
                var line = $('<div class="my-tor__chips"></div>');

                function button(title, action) {
                    line.append($('<div class="my-tor__chip selector"></div>').text(title).on('hover:enter', safe('releases', action)).on('hover:focus', function () {
                        zone = 'rows';
                        focused = this;
                    }));
                }

                if (filtered) button('Сбросить фильтры', function () {
                    filter = {};
                    save();
                    show();
                });

                button('Искать по другому названию', clarify);
                button('Прежний список', classic);

                scroll.append(box);
                scroll.append(line);
                info(null);
            }

            // ---- вкладки и фильтры

            var ARROWS = ['M6.8 1.2 1.6 6.5l5.2 5.3', 'm1.2 1.2 5.2 5.3-5.2 5.3'];

            function head() {
                var tabs = html.find('.my-tor__tabs').empty();

                function arrow(side) {
                    return '<div class="my-tor__arrow ' + (side ? 'next' : 'prev') + ((side ? tab == 2 : !tab) ? ' off' : '') + '"><svg viewBox="0 0 8 13" fill="none"><path d="' + ARROWS[side] + '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div>';
                }

                tabs.append(arrow(0));
                ORDER.forEach(function (title, i) {
                    tabs.append($('<div class="my-tor__tab"></div>').toggleClass('active', i == tab).text(title).on('click', safe('releases', function () {
                        turn(i);
                    })));
                });
                tabs.append(arrow(1));

                var box = html.find('.my-tor__side > .my-tor__chips');
                var place = chips().index(chips().filter('.focus'));

                box.empty();

                function chip(title, set, action) {
                    var one = $('<div class="my-tor__chip selector"></div>').text(title).toggleClass('set', !!set);

                    one.on('hover:enter', safe('releases', action)).on('hover:focus', function () {
                        zone = 'chips';
                    });
                    box.append(one);
                }

                if (tv && seasonList().length > 1) chip(filter.season ? 'Сезон ' + filter.season : 'Все сезоны', filter.season, function () {
                    choose('season', 'Сезон', seasonList(), 'Все сезоны', function (value) { return 'Сезон ' + value; });
                });
                chip(filter.quality || 'Любое качество', filter.quality, function () {
                    choose('quality', 'Качество', ['4К', '1080p', '720p', 'SD'], 'Любое');
                });
                chip(filter.voice || 'Любая озвучка', filter.voice, function () {
                    choose('voice', 'Озвучка', voiceList(), 'Любая');
                });
                chip(filter.tracker || 'Ещё', filter.tracker, extra);

                return place;
            }

            function turn(number) {
                if (number < 0 || number > 2 || number == tab || !ready) return;

                tab = number;
                Lampa.Storage.set('my_releases_order', tab);
                show();
            }

            function seasonList() {
                var list = [];

                all.forEach(function (item) {
                    if (!item.match) return;
                    for (var i = item.seasons[0]; i <= item.seasons[1]; i++) if (list.indexOf(i) < 0) list.push(i);
                });

                return list.sort(function (a, b) { return b - a; });
            }

            function count(key, value) {
                return all.filter(function (item) {
                    if (!item.match || !item.russian) return false;
                    if (key == 'season') return item.seasons[0] <= value && item.seasons[1] >= value;
                    if (key == 'quality') return item.quality == value;
                    if (key == 'voice') return item.voices.indexOf(value) >= 0;

                    return (item.element.Tracker || '').toLowerCase().indexOf(value.toLowerCase()) >= 0;
                }).length;
            }

            function voiceList() {
                var list = [];

                all.forEach(function (item) {
                    if (item.match) item.voices.forEach(function (name) {
                        if (list.indexOf(name) < 0) list.push(name);
                    });
                });

                return list.sort(function (a, b) { return count('voice', b) - count('voice', a); });
            }

            function trackerList() {
                var list = [];

                all.forEach(function (item) {
                    (item.element.Tracker || '').split(',').forEach(function (name) {
                        name = name.trim();
                        if (name && list.indexOf(name) < 0) list.push(name);
                    });
                });

                return list.sort();
            }

            function choose(key, title, values, any, label) {
                var items = [{ title: any, value: null, selected: !filter[key] }];

                values.forEach(function (value) {
                    var found = count(key, value);

                    if (found) items.push({ title: label ? label(value) : value + '', subtitle: found + ' ' + plural(found, 'раздача', 'раздачи', 'раздач'), value: value, selected: filter[key] == value });
                });

                Lampa.Select.show({
                    title: title,
                    items: items,
                    onSelect: function (item) {
                        if (item.value) filter[key] = item.value;
                        else delete filter[key];

                        save();
                        show();
                    },
                    onBack: function () {
                        Lampa.Controller.toggle('content');
                    }
                });
            }

            function extra() {
                Lampa.Select.show({
                    title: 'Ещё',
                    items: [
                        { title: 'Трекер', subtitle: filter.tracker || 'Любой', tracker: true },
                        { title: 'Искать по другому названию', subtitle: object.search, clarify: true },
                        { title: 'Сбросить фильтры', reset: true },
                        { title: 'Прежний список', subtitle: 'Экран раздач Lampa со всеми фильтрами', classic: true }
                    ],
                    onSelect: function (item) {
                        if (item.tracker) return choose('tracker', 'Трекер', trackerList(), 'Любой');

                        if (item.clarify) return clarify();
                        if (item.classic) return classic();

                        filter = {};
                        save();
                        show();
                    },
                    onBack: function () {
                        Lampa.Controller.toggle('content');
                    }
                });
            }

            function clarify() {
                Lampa.Input.edit({ title: 'Название для поиска', value: object.search, free: true, nosave: true }, function (value) {
                    if (value && value != object.search) Lampa.Activity.replace({ search: value, clarification: true });
                    else Lampa.Controller.toggle('content');
                });
            }

            function classic() {
                Lampa.Activity.replace({ my_classic: true });
            }

            function id() {
                return (tv ? 'tv' : 'movie') + movie.id;
            }

            function save() {
                var saved = Lampa.Storage.cache('my_releases_filter', 100, {});

                saved[id()] = filter;
                Lampa.Storage.set('my_releases_filter', saved);
            }

            // ---- запуск и меню

            function viewed(item, on) {
                var list = Lampa.Storage.cache('torrents_view', 5000, []);
                var hash = item.element.hash;
                var place = list.indexOf(hash);

                if (on && place < 0) list.push(hash);
                if (!on && place >= 0) list.splice(place, 1);

                Lampa.Storage.set('torrents_view', list);
                item.viewed = item.element.viewed = on;
            }

            function redraw(item, row) {
                row.find('.my-rel__sub').replaceWith(subline(item));
            }

            function start(item, row) {
                item.element.poster = movie.img;

                Lampa.Torrent.opened(safe('releases', function () {
                    viewed(item, true);
                    redraw(item, row);
                }));
                Lampa.Torrent.start(item.element, movie);
                Lampa.Listener.send('torrent', { type: 'onenter', element: item.element, item: row });
            }

            function menu(item, row) {
                var items = [
                    { title: 'Добавить в «Мои торренты»', add: true },
                    { title: item.viewed ? 'Снять отметку «уже открывали»' : 'Отметить «уже открывали»', mark: true }
                ];

                Lampa.Listener.send('torrent', { type: 'onlong', element: item.element, item: row, menu: items });

                Lampa.Select.show({
                    title: 'Действие',
                    items: items,
                    onSelect: function (choice) {
                        if (choice.add) {
                            Lampa.Torserver.add({ poster: movie.img, title: movie.title + ' / ' + movie.original_title, link: item.element.MagnetUri || item.element.Link, data: { lampa: true, movie: movie } }, function () {
                                Lampa.Noty.show('Добавлено в «Мои торренты»');
                            }, function () {
                                Lampa.Noty.show('Не удалось добавить: TorrServer не ответил');
                            });
                        }
                        else if (choice.mark) {
                            viewed(item, !item.viewed);
                            redraw(item, row);
                        }

                        Lampa.Controller.toggle('content');
                    },
                    onBack: function () {
                        Lampa.Controller.toggle('content');
                    }
                });
            }

            // ---- загрузка

            function load() {
                if (!movie.genres) movie.genres = []; // без жанров запрос Lampa падает

                Lampa.Parser.get(object, safe('releases', function (data) {
                    if (destroyed) return;

                    all = ((data && data.Results) || []).map(function (element) {
                        var item = release.parse(element, movie);

                        item.score = score(item, movie);

                        return item;
                    });

                    ready = true;

                    // Сохранённый фильтр мог остаться без раздач
                    if (all.length && !all.some(passes)) filter = {};

                    show();
                }), safe('releases', function (text) {
                    if (destroyed) return;

                    ready = true;
                    head();
                    scroll.clear();
                    empty('Не удалось получить раздачи: ' + text, false);
                    focused = html.find('.my-tor__list .my-tor__chip')[0];
                    if (active()) comp.start();
                }));
            }

            this.create = function () {
                var url = movie.backdrop_path ? Lampa.TMDB.image('t/p/w1280' + movie.backdrop_path) : '';
                var saved = Lampa.Storage.cache('my_releases_filter', 100, {})[id()];

                if (saved && typeof saved == 'object') filter = saved;

                html.find('.my-tor__name').text(movie.title || movie.name || object.search || '');
                html.find('.my-tor__state').text('Ищем раздачи');
                html.find('.my-tor__list').append(scroll.render());

                for (var i = 0; i < 6; i++) scroll.append($('<div class="my-tor__wait"><i></i><i></i><i></i></div>'));

                if (url) {
                    var image = new Image();

                    image.onload = function () {
                        html.find('.my-tor__frame').css('background-image', 'url("' + url + '")').addClass('on');
                    };
                    image.src = url;
                }

                load();

                return this.render();
            };

            this.render = function (js) {
                return js ? html[0] : html;
            };

            function enter(where) {
                zone = where;

                if (where == 'chips') {
                    var box = html.find('.my-tor__side > .my-tor__chips');

                    Lampa.Controller.collectionSet(box);
                    Lampa.Controller.collectionFocus(box.find('.my-tor__chip')[0], box);
                }
                else {
                    var list = html.find('.my-tor__list');

                    Lampa.Controller.collectionSet(list);
                    Lampa.Controller.collectionFocus(focused && document.body.contains(focused) ? focused : rows()[0], list);
                }
            }

            function first() {
                return !focused || html.find('.my-tor__list .selector')[0] === focused;
            }

            this.start = function () {
                if (!active()) return;

                Lampa.Controller.add('content', {
                    invisible: true,
                    toggle: safe('releases', function () {
                        enter(zone);
                    }),
                    update: function () {},
                    up: safe('releases', function () {
                        if (zone == 'chips' || !ready) Lampa.Controller.toggle('head');
                        else if (first()) enter('chips');
                        else Navigator.move('up');
                    }),
                    down: safe('releases', function () {
                        if (zone == 'chips') enter('rows');
                        else Navigator.move('down');
                    }),
                    left: safe('releases', function () {
                        if (zone == 'chips' || html.find('.my-tor__list .my-tor__chip.focus').length) {
                            if (Navigator.canmove('left')) Navigator.move('left');
                            else Lampa.Controller.toggle('menu');
                        }
                        else if (tab && ready) turn(tab - 1);
                        else Lampa.Controller.toggle('menu');
                    }),
                    right: safe('releases', function () {
                        if (zone == 'chips' || html.find('.my-tor__list .my-tor__chip.focus').length) {
                            if (Navigator.canmove('right')) Navigator.move('right');
                        }
                        else turn(tab + 1);
                    }),
                    back: function () {
                        Lampa.Activity.backward();
                    }
                });

                Lampa.Controller.toggle('content');
            };

            this.back = function () {
                Lampa.Activity.backward();
            };
            this.pause = function () {};
            this.stop = function () {};
            this.destroy = function () {
                destroyed = true;
                Lampa.Parser.clear();
                scroll.destroy();
                html.remove();
            };
        }

        Lampa.Component.add('torrents', function (object) {
            // Поиск раздач без карточки фильма и просьба открыть прежний экран
            if (object.my_classic || object.from_search || !object.movie || !object.movie.id) return new original(object);

            try {
                return new Releases(object);
            } catch (e) {
                log('releases', e);

                return new original(object);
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
