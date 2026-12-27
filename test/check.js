/* Проверки плагина на стенде: window.check() проходит сценарии так, как это делает пульт. */
window.check = async function (only) {
    const W = ms => new Promise(r => setTimeout(r, ms));
    const until = async (f, ms = 12000) => { for (let t = 0; t < ms; t += 50) { if (f()) return true; await W(50); } return false; };
    const bad = [], done = [], fails = [];
    let name = '';
    const ok = (value, text) => { if (!value) bad.push(name + ': ' + text); };
    const root = () => $(Lampa.Activity.active().activity.render());
    const key = async (k, wait = 130) => { Lampa.Controller.move(k); await W(wait); };
    const press = (e, type) => { const el = e instanceof jQuery ? e[0] : e; el.closest('.modal') ? $(el).trigger(type || 'hover:enter') : Lampa.Utils.trigger(el, type || 'hover:enter'); };
    const ctrl = () => Lampa.Controller.enabled().name;
    const magnet = n => 'magnet:?xt=urn:btih:' + String(n).repeat(40);
    const robot = { id: 62560, name: 'Мистер Робот', original_name: 'Mr. Robot', original_title: 'Mr. Robot', first_air_date: '2015-06-24', number_of_seasons: 4, source: 'cub' };
    const metod = { id: 64446, name: 'Метод', original_name: 'Метод', original_title: 'Метод', first_air_date: '2015-10-18', number_of_seasons: 3, source: 'cub' };
    const film = { id: 27205, title: 'Начало', original_title: 'Inception', release_date: '2010-07-15', source: 'cub' };
    const start = (n, title, card) => { const el = { title, MagnetUri: magnet(n) }; Lampa.Torrent.start(el, card); Lampa.Listener.send('torrent', { type: 'onenter', element: el, item: $('<div>') }); };
    const modal = () => $('.modal').length ? getComputedStyle($('.modal')[0]).visibility : 'нет';
    const rowText = () => $('.my-row.focus .my-row__name').text();
    const season = () => $('.my-ep__season.active').text();
    // Экран серий цел: фокус один, строка под ним видна целиком, на экране не пусто
    const whole = () => { const f = $('.my-row.focus')[0], b = $('.my-ep .scroll__content')[0]; if (!f || !b) return false; const r = f.getBoundingClientRect(), c = b.getBoundingClientRect(); return r.top >= c.top - 2 && r.bottom <= c.bottom + 2; };
    const healthy = async text => {
        await until(whole, 1200); // прокрутка анимируется
        const f = $('.modal .focus');
        ok(f.length == 1 && f.hasClass('my-row'), text + ' - фокус: ' + f.length);
        ok($('.my-ep__season.active').length == 1, text + ' - активных сезонов ' + $('.my-ep__season.active').length);
        const box = $('.my-ep .scroll__content')[0].getBoundingClientRect();
        const seen = $('.my-row').filter((i, e) => { const r = e.getBoundingClientRect(); return getComputedStyle(e).visibility == 'visible' && r.height > 40 && r.top >= box.top - 2 && r.bottom <= box.bottom + 2; });
        ok(seen.length >= Math.min(3, $('.my-row').length), text + ' - видно строк ' + seen.length);
        ok(f.length && seen.is(f[0]), text + ' - строка под фокусом не видна целиком');
    };
    const tests = {
        async основа() {
            ok(window.my_lampa_plugin, 'плагин не загрузился');
            const f = lampa_settings.disable_features;
            ok(f.dmca && f.kinopoisk && f.trailers, 'флаги');
            ok($('.items-line__title').eq(0).text().trim() == 'Новинки в 4К', 'первая строка: ' + $('.items-line__title').eq(0).text());
            ok($('.my-voice').length == 1, 'микрофон');
            ok(!Lampa.Component.get('shots_card'), 'Shots загрузился');
        },
        async сезоны() {
            start(5, 'Мистер Робот (1-4 сезоны: 1-45 серии из 45)', robot);
            ok(await until(() => $('.my-row').length), 'список не открылся');
            await W(500);
            const counts = { 'Сезон 1': 10, 'Сезон 2': 11, 'Сезон 3': 10, 'Сезон 4': 13 };
            ok($('.my-ep__season').map((i, e) => $(e).text()).get().join() == Object.keys(counts).join(), 'вкладки');
            await healthy('старт');
            for (const s of ['Сезон 1', 'Сезон 2', 'Сезон 3', 'Сезон 4']) {
                ok(season() == s, 'ждали ' + s + ', открыт ' + season());
                ok($('.my-row').length == counts[s], s + ': строк ' + $('.my-row').length);
                await healthy(s);
                for (let i = 0; i < 14; i++) await key('down', 60);
                await W(450);
                await healthy(s + ', конец списка');
                ok($('.my-row').last().hasClass('focus'), s + ': не дошли до конца, ' + rowText());
                if (s != 'Сезон 4') await key('right', 450);
            }
            await key('right', 300);
            ok(season() == 'Сезон 4', 'за последний сезон ушли: ' + season());
            const last = rowText();
            await key('left', 400);
            ok(season() == 'Сезон 3', 'назад: ' + season());
            await key('right', 400);
            ok(rowText() == last, 'место в сезоне не запомнилось: ' + rowText());
            await healthy('возврат в сезон 4');
            for (let i = 0; i < 6; i++) Lampa.Controller.move('left');
            await W(500);
            ok(season() == 'Сезон 1', 'быстрые нажатия: ' + season());
            await healthy('быстрые нажатия');
            for (let i = 0; i < 20; i++) await key('up', 40);
            await W(300);
            await healthy('верх списка');
            ok($('.my-row').first().hasClass('focus'), 'верх: ' + rowText());
            await key('right', 400);
            for (let i = 0; i < 20; i++) await key('up', 40);
            ok(/^0?1\s*[-–]\s*0?2\./.test(rowText()), 'двойная серия: ' + rowText());
            press($('.my-row.focus'), 'hover:long');
            await W(500);
            ok($('.selectbox-item').length > 2, 'меню серии');
            Lampa.Controller.back();
            await W(400);
            await key('right', 400);
            ok(season() == 'Сезон 3', 'после меню кнопки не листают сезоны: ' + season());
            await healthy('после меню');
            T.player = [];
            press($('.my-row.focus'));
            ok(await until(() => T.player.length), 'серия не запустилась');
            ok(/S03|Season|index=/.test(T.player[0] && T.player[0][0]) && T.player[0][1].season == 3, 'не тот сезон в плеере');
            Lampa.Controller.toggle('modal');
            await W(300);
            await key('left', 400);
            ok(season() == 'Сезон 2', 'после плеера: ' + season());
            await healthy('после плеера');
            Lampa.Controller.back();
            await W(500);
            ok(modal() == 'нет' && ctrl() != 'modal', 'экран не закрылся');
        },
        async сезон_из_названия() {
            start(3, 'Метод (3 сезон: 1-8 серии из 8) / 2025', metod);
            ok(await until(() => $('.my-row').length), 'список не открылся');
            await W(400);
            ok(season() == 'Сезон 3', season());
            ok(/Зверь/.test($('.my-row__name').eq(0).text()), 'серия: ' + $('.my-row__name').eq(0).text());
            await healthy('один сезон');
            await key('right', 200);
            await healthy('вправо при одном сезоне');
            Lampa.Controller.back();
            await W(400);
        },
        async фильм_без_окна() {
            Lampa.Storage.set('torrserver_preload', true);
            T.player = [];
            start(1, 'Начало', film);
            let shown = false;
            ok(await until(() => { if (modal() == 'visible' && $('.torrent-files').length) shown = true; return T.player.length; }, 30000), 'фильм не запустился');
            ok(!shown, 'показалось окно файлов');
            await W(1800);
            window.dispatchEvent(new Event('focus'));
            await W(500);
            ok(modal() == 'нет' && ctrl() != 'modal' && !$('body').hasClass('my-direct'), 'после плеера окно не закрылось');
            T.player = [];
            start(1, 'Начало', film);
            ok(await until(() => $('.media-loading').length && ctrl() == 'loading', 20000), 'нет экрана загрузки');
            Lampa.Controller.back();
            await W(900);
            ok(modal() == 'нет' && !T.player.length, 'отмена загрузки');
            start(1, 'Начало', film);
            await W(1200);
            ok($('.my-wait').length, 'нет лоадера');
            Lampa.Controller.back();
            await W(500);
            ok(modal() == 'нет', 'отмена лоадера');
        },
        async продолжить() {
            const list = Lampa.Storage.get('my_continue_torrents', '[]');
            ok(list.length && list[0].card.id == 27205, 'фильм не запомнился');
            ok(list.some(x => x.card.id == 62560), 'сериал не запомнился');
        },
        async карточки() {
            const open = async card => { Lampa.Router.call('full', card); await W(400); await until(() => root().find('.full-start-new__title').text() || root().find('.empty__title').text(), 15000); await W(1800); };
            for (const [source, card, title] of [['cub', metod, 'Метод'], ['tmdb', { id: 1161438, title: 'x', original_title: 'x' }, 'Бернаки'], ['cub', { id: 438631, title: 'Дюна', original_title: 'Dune' }, 'Дюна']]) {
                await open(Object.assign({}, card, { source }));
                ok(root().find('.full-start-new__title').text() == title, title + ': ' + root().find('.empty__title').text());
                ok(root().find('.full-start-new__buttons .my-trailer').length == 1, title + ': кнопка трейлера');
            }
            T.player = []; T.yt = null;
            press(root().find('.my-trailer'));
            ok(await until(() => T.player.length, 10000), 'трейлер не запустился');
            ok(/strm\.yandex/.test(T.player[0] && T.player[0][0]), 'трейлер не с Кинопоиска');
            press(root().find('.my-trailer'), 'hover:long');
            await W(800);
            ok($('.selectbox-item').length > 1, 'список трейлеров');
            Lampa.Controller.back();
            await W(400);
            press(root().find('.button--play'));
            await W(1500);
            ok(Lampa.Activity.active().component == 'torrents', '«Смотреть» открыло ' + Lampa.Activity.active().component);
        },
        async голос() {
            T.voice = 'дюна';
            press($('.my-voice'));
            ok(await until(() => $('.main-search .card').length && ctrl() == 'items_line', 12000), 'поиск: ' + ctrl());
            Lampa.Controller.back();
            await W(500);
            ok(!$('body').hasClass('search--open'), 'поиск не закрылся');
        }
    };
    const log = console.log, note = $('.noty');
    console.log = function () { if (arguments[0] == 'MyLampa') fails.push([].join.call(arguments, ' ')); log.apply(console, arguments); };
    for (name in tests) {
        if (only && only.indexOf(name) < 0) continue;
        try { await tests[name](); } catch (e) { bad.push(name + ': исключение ' + e.message); }
        done.push(name);
    }
    console.log = log;
    if (fails.length) bad.push('ошибки плагина: ' + fails.join('; '));
    if (/Error/.test(note.text())) bad.push('ошибка Lampa: ' + note.text().slice(0, 200));
    return { пройдено: done, ошибки: bad };
};
