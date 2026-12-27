// Проверка разбора названий раздач: node test/parse.js
const fs = require('fs'), src = fs.readFileSync(__dirname + '/' + (process.argv[2] || '../a.js'), 'utf8');
const a = src.indexOf('    var release = {};'), b = src.indexOf('\n    });\n', a) + 9;
const release = new Function('block', src.slice(a, b) + '\nreturn release;')((n, f) => f());
const tv = { title: 'Метод', original_title: 'Метод', name: 'Метод', number_of_seasons: 3, original_language: 'ru', first_air_date: '2015-10-18' };
const hp = { title: 'Гарри Поттер', name: 'Гарри Поттер', original_name: 'Harry Potter', number_of_seasons: 1, original_language: 'en', first_air_date: '2026-12-25', last_episode_to_air: { runtime: 60 } };
const film = { title: 'Начало', original_title: 'Inception', release_date: '2010-07-15', runtime: 148, original_language: 'en' };
const one = (movie, Title, extra) => { const r = release.parse(Object.assign({ Title, Size: 0, Seeders: 1 }, extra), movie); return r; };
const cases = [
    [tv, 'Метод (3 сезон: 1-8 серии из 8) / 2025 / РУ / WEBRip (AVC)', { seasons: '3-3', ep: '1-8/8', quality: 'SD', russian: true, match: true }],
    [tv, 'Метод / Сезон: 3 / Серии: 1-8 из 8 (Юрий Быков) [2025, Детектив, триллер, драма, криминал, WEBRip 1080p] + Sub (Rus)', { seasons: '3-3', ep: '1-8/8', quality: '1080p', subs: 'русские' }],
    [tv, 'Метод (1-2 сезоны: 1-32 серии из 32) / 2015-2020 / РУ / WEB-DLRip', { seasons: '1-2', ep: '1-32/32' }],
    [tv, 'Метод / Сезон: 1 / Серии: 1-16 из 16 (Юрий Быков) [2015, триллер, криминал, драма, WEBRip 720p] Sub Rus, Bul, Eng', { seasons: '1-1', ep: '1-16/16', quality: '720p' }],
    [tv, 'Метод (3 сезон: 1-8 серии из 8) / 2025 / РУ, СТ / ТК / 4K, HEVC, HDR / WEB-DL (2160p)', { quality: '4К', note: 'HDR', seasons: '3-3' }],
    [hp, 'Гарри Поттер / Harry Potter [S01E01-03 из 8] (2026) WEB-DL 1080p | LostFilm', { seasons: '1-1', ep: '1-3/8', voice: 'LostFilm', quality: '1080p', match: true }],
    [hp, 'Гарри Поттер / Harry Potter / Сезон: 1 / Серии: 3 из 8 (2026) WEB-DL 2160p | HDR | HDRezka Studio', { ep: '3-3/8', voice: 'HDRezka', quality: '4К', note: 'HDR' }],
    [hp, 'Гарри Поттер (1 сезон: 1-2 серии из 8) / Harry Potter / 2026 / ДБ, ПМ (LostFilm), СТ / WEB-DLRip', { ep: '1-2/8', voice: 'Дубляж, LostFilm' }],
    [hp, 'Harry.Potter.S01E03.2160p.WEB-DL.DV.HDR.ENG', { seasons: '1-1', ep: '3-3/0', russian: false, note: 'Dolby Vision', match: true }],
    [hp, 'Harry Potter S01E03 1080p WEB h264-ETHEL', { russian: false }],
    [{ title: 'Мистер Робот', original_title: 'Mr. Robot', number_of_seasons: 4 }, 'Мистер Робот (1-4 сезоны: 1-45 серии из 45) / Mr. Robot / 2015-2019 / ДБ (Че), ПМ (LostFilm), ПД (Кубик в Кубе) СТ / HEVC / BDRip (1080p) | LostFilm | Кубик в Кубе | Дубляж', { seasons: '1-4', ep: '1-45/45', voice: 'Дубляж, LostFilm и ещё 1', match: true }],
    [film, 'Начало / Inception (Кристофер Нолан / Christopher Nolan) [2010, США, Великобритания, фантастика, боевик, триллер, драма, детектив, HDRip-AVC] Dub + Sub (Rus)', { quality: 'SD', voice: 'Дубляж', match: true, subs: 'русские' }],
    [film, 'Начало / Inception (Кристофер Нолан / Christopher Nolan) [2010, США, Великобритания, фантастика, боевик, триллер, драма, BDRip 1080p] Dub + 2x DVO + 2x AVO (Гаврилов, Сербин) + Original Eng + Sub Rus, Eng', { quality: '1080p', voice: 'Дубляж, Гаврилов и ещё 1', match: true, subs: 'русские,английские' }],
    [film, 'Начало / Inception / 2010 / ДБ, 2 x ПД, АП (Сербин, Гаврилов), СТ / HEVC, HDR, Dolby Vision / BDRip (1080p) | Дубляж | Кубик в Кубе | BBC Saint-Petersburg | А. Гаврилов | Ю. Сербин | ICTV', { quality: '1080p', note: 'Dolby Vision', voice: 'Дубляж, Кубик в Кубе и ещё 2' }],
    [film, 'Inception 2010 2160p UHD BluRay REMUX HDR HEVC DTS-HD MA 5.1-EPSiLON', { quality: '4К', note: 'HDR', russian: false, match: true }],
    [film, 'Начало пути / The Beginning (2019) WEB-DL 1080p', { match: false }],
    [film, 'Начало (2010) TS', { note: 'Экранка' }],
    [film, 'Начало / Inception (2010) BDRip 720p | D', { voice: 'Дубляж', quality: '720p' }]
];
let bad = 0;
for (const [movie, title, want] of cases) {
    const r = one(movie, title);
    const got = { seasons: r.seasons && r.seasons.join('-'), ep: r.episodes && `${r.episodes.from}-${r.episodes.to}/${r.episodes.total}`, quality: r.quality, note: r.note, voice: r.voice, russian: r.russian, match: !!r.match, subs: r.subs.join() };
    for (const k in want) if (got[k] !== want[k]) { bad++; console.log('НЕТ', k, JSON.stringify(got[k]), 'ждали', JSON.stringify(want[k]), '|', title.slice(0, 90)); }
}
const s = one(film, 'Начало / Inception (2010) BDRip 1080p Dub', { Size: 20.89 * 2 ** 30 });
if (s.speed != 20) { bad++; console.log('скорость', s.speed); }
console.log(bad ? 'ошибок: ' + bad : 'разбор названий: все ' + cases.length + ' верно');
process.exit(bad ? 1 : 0);
