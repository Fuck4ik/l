// Раздачи для стенда: даты считаются от текущего дня, чтобы «сегодня» и «вчера» были всегда
const GB = 2 ** 30, H = 3600e3;
const at = (days, hour, min) => { const d = new Date(); d.setHours(hour, min || 0, 0, 0); return new Date(d.getTime() - days * 24 * H).toISOString(); };
let n = 0;
const one = (Title, gb, Seeders, PublishDate, Tracker, more) => Object.assign({ Title, Tracker: Tracker || 'rutracker', Size: Math.round(gb * GB), Seeders, Peers: Math.round(Seeders / 9), PublishDate, MagnetUri: 'magnet:?xt=urn:btih:' + (++n + '').padStart(40, 'a') }, more);
const audio = (language, title, channels) => ({ codec_type: 'audio', channels: channels || 6, tags: { language, title } });
const video = (width, height) => ({ codec_type: 'video', width, height });

exports.film = () => [
    one('Начало / Inception (Кристофер Нолан / Christopher Nolan) [2010, США, Великобритания, фантастика, боевик, HDRip-AVC] Dub + Sub (Rus)', 2.18, 275, '2025-11-26T10:00:00Z', 'rutracker'),
    one('Начало / Inception (Кристофер Нолан / Christopher Nolan) [2010, США, Великобритания, фантастика, боевик, BDRip 1080p] Dub + 2x DVO (Кубик в Кубе, BD CEE) + 2x AVO (Гаврилов, Сербин) + Original Eng + Sub Rus, Eng', 20.89, 228, '2022-07-15T10:00:00Z', 'rutracker', { ffprobe: [video(1920, 800), audio('rus', 'Dub, BD CEE'), audio('rus', 'Кубик в Кубе'), audio('eng', '')] }),
    one('Начало / Inception (2010) UHD BDRip 2160p | 4K | HDR | Дубляж | Гаврилов', 24.3, 146, '2024-03-03T10:00:00Z', 'rutor'),
    one('Начало / Inception (2010) UHD BDRemux 2160p | 4K | HDR | Dolby Vision | Дубляж | Кубик в Кубе | Гаврилов | Сербин', 61.8, 84, '2023-10-01T10:00:00Z', 'rutor, kinozal'),
    one('Начало / Inception (2010) BDRip 1080p | D', 9.7, 131, '2023-05-09T10:00:00Z', 'kinozal'),
    one('Начало / Inception (2010) BDRip 720p | D, A', 5.1, 40, '2021-02-09T10:00:00Z', 'nnmclub'),
    one('Inception 2010 2160p UHD BluRay REMUX HDR HEVC DTS-HD MA 5.1-EPSiLON', 70.2, 33, '2020-02-09T10:00:00Z', 'torrentby'),
    one('Inception (2010) 1080p BrRip x264 - YIFY', 1.8, 500, '2014-02-09T10:00:00Z', 'torrentby'),
    one('Начало времён / Year One (2009) DVDRip', 1.4, 12, '2010-02-09T10:00:00Z', 'rutracker'),
    ...Array.from({ length: 34 }, (_, i) => one(`Начало / Inception (2010) BDRip 1080p | Дубляж | версия ${i + 1}`, 6 + i / 4, 30 - (i % 30), `2019-0${1 + i % 9}-10T10:00:00Z`, 'kinozal'))
];

exports.series = () => [
    one('Гарри Поттер / Harry Potter [S01E01-03 из 8] (2026) WEB-DL 1080p | LostFilm', 8.7, 640, at(0, 0, 20), 'rutor'),
    one('Гарри Поттер / Harry Potter / Сезон: 1 / Серии: 1-3 из 8 [2026, WEB-DL 2160p, HDR10] Dub (Red Head Sound) + Original Eng + Sub Rus, Eng', 19.6, 118, at(0, 0, 5), 'rutracker'),
    one('Гарри Поттер / Harry Potter [S01E03 из 8] (2026) WEB-DL 1080p | HDRezka Studio', 2.9, 74, at(1, 22, 40), 'kinozal'),
    one('Гарри Поттер / Harry Potter [S01E01-02 из 8] (2026) WEB-DL 2160p | 4K | HDR | LostFilm', 13.1, 412, at(4, 14), 'rutor'),
    one('Гарри Поттер (1 сезон: 1-2 серии из 8) / Harry Potter / 2026 / ПМ (LostFilm, HDRezka), СТ / WEB-DL (1080p)', 5.8, 890, at(5, 14), 'nnmclub'),
    one('Harry.Potter.S01E03.2160p.WEB-DL.DV.HDR.ENG', 7.5, 210, at(1, 9), 'torrentby'),
    one('Гарри Поттер и философский камень (2001) BDRip 1080p', 16, 300, at(300, 9), 'rutracker')
];

exports.show = [{ season_number: 1, episode_count: 8 }];
exports.day = days => { const d = new Date(Date.now() - days * 24 * H); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
