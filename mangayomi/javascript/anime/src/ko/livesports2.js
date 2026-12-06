const mangayomiSources = [{
    "name": "실시간스포츠2",
    "lang": "ko",
    "baseUrl": "https://www.tongtv01.net",
    "apiUrl": "",
    "iconUrl": "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/src/ko/tvroom/res/mipmap-xxhdpi/tv_icon.png",
    "typeSource": "single",
    "itemType": 1,
    "isNsfw": false,
    "hasCloudflare": true,
    "version": "0.1.25",
    "dateFormat": "",
    "dateFormatLocale": "",
    "pkgPath": "anime/src/ko/livesports2.js"
}];

// Aniyomi LiveSports2.kt(통티비)를 망가요미용으로 옮긴 소스.
// 망가요미에는 숨은 브라우저가 없어서, 플레이어 페이지 글자 안에서 영상 주소를 찾고
// 헤더를 붙여 바로 재생한다 (Aniyomi의 "직접" 재생과 같은 방식).
const DEFAULT_BASE_URL = "https://www.tongtv.net";
const DOMAIN_RE = /^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const UA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) " +
    "Chrome/120.0.0.0 Mobile Safari/537.36";
const THUMB_BASE = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/thumbs";
const M3U8_RE = /https?:\/\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/gi;

const SRC_LIVE = "live";
const SRC_SOON = "soon";
const ALL_CAT = "전체 경기";
const CAT_OTHER = "기타";
const CHOICE_ALL = "전체";
const CHOICE_EACH = "종목별 카드 모두";
const SORT_CATEGORY = "category";
const SORT_TIME = "time";

const CATEGORY_ORDER = [
    "축구", "야구", "농구", "배구", "하키", "테니스", "미식축구",
    "e스포츠", "격투기", "골프", "배드민턴", "탁구", "핸드볼", "럭비", "크리켓",
];
const CATEGORY_CHOICES = [CHOICE_ALL, CHOICE_EACH].concat(CATEGORY_ORDER, [CAT_OTHER]);

const SPORT_LABELS = {
    SOCCER: "축구", BASEBALL: "야구", BASKETBALL: "농구", VOLLEYBALL: "배구", VOLLEY: "배구",
    HOCKEY: "하키", ICEHOCKEY: "하키", TENNIS: "테니스", FOOTBALL: "미식축구",
    AMERICANFOOTBALL: "미식축구", NFL: "미식축구", EGAME: "e스포츠", LOL: "e스포츠", ESPORTS: "e스포츠",
    BOXING: "격투기", MMA: "격투기", UFC: "격투기", GOLF: "골프", BADMINTON: "배드민턴",
    TABLETENNIS: "탁구", HANDBALL: "핸드볼", RUGBY: "럭비", CRICKET: "크리켓",
};
const EMOJI = {
    "축구": "⚽", "야구": "⚾", "농구": "🏀", "배구": "🏐", "하키": "🏒", "테니스": "🎾", "미식축구": "🏈",
    "e스포츠": "🎮", "격투기": "🥊", "골프": "⛳", "배드민턴": "🏸", "탁구": "🏓", "핸드볼": "🤾",
    "럭비": "🏉", "크리켓": "🏏",
};
const THUMB_NAMES = {
    "축구": "soccer", "야구": "baseball", "농구": "basketball", "배구": "volleyball", "하키": "hockey",
    "테니스": "tennis", "미식축구": "americanfootball", "e스포츠": "esports", "격투기": "fight",
    "골프": "golf", "배드민턴": "badminton", "탁구": "tabletennis", "핸드볼": "handball",
    "럭비": "rugby", "크리켓": "cricket",
};

// ---------- 화질 나누기 · 선호 화질 ----------
const LIVE_QUALITY_CHOICES = ["자동", "1080p", "720p", "480p", "360p"];

// 마스터 m3u8 본문에서 화질별 주소를 뽑음 (높은 화질부터, 2개 이상일 때만)
function liveVariants(url, body) {
    const text = String(body || "").replace(/\r/g, "");
    const re = /#EXT-X-STREAM-INF:([^\n]*)\n\s*([^\s#][^\n]*)/g;
    const seen = {};
    const out = [];
    let m;
    while ((m = re.exec(text))) {
        const h = /RESOLUTION=\d+x(\d+)/.exec(m[1]);
        if (!h || seen[h[1]]) continue;
        seen[h[1]] = true;
        let u = m[2].trim();
        if (!/^https?:\/\//.test(u)) {
            u = u.startsWith("/") ? (/^(https?:\/\/[^/]+)/.exec(url) || [null, ""])[1] + u : url.replace(/[^/]*(?:\?.*)?$/, "") + u;
        }
        out.push({ h: Number(h[1]), u });
    }
    out.sort((a, b) => b.h - a.h);
    return out.length >= 2 ? out : [];
}

// 설정의 선호 화질이 이름에 든 영상을 맨 앞으로 (자동이면 그대로)
function liveQualitySort(list) {
    let want = "자동";
    try {
        const v = new SharedPreferences().get("ls2_quality");
        want = LIVE_QUALITY_CHOICES[Number(v)] || (LIVE_QUALITY_CHOICES.includes(v) ? v : "자동");
    } catch (e) {
        want = "자동";
    }
    if (want === "자동") return list;
    return list.filter((x) => x.quality.includes(` ${want}`)).concat(list.filter((x) => !x.quality.includes(` ${want}`)));
}

// 망가요미 재생기는 재생용 주소(originalUrl) 모양으로 HLS 를 알아봄 → 확장자가 .m3u8 이 아닌 HLS 주소(.txt·jmp2 등)는
// 끝에 "#download.m3u8" 를 붙여 알려 줌. # 뒤는 서버로 보내지지 않아 실제 요청은 그대로 (애니24에서 효과 확인)
function hlsHint(list) {
    for (const v of list || []) {
        if (!v || !v.url) continue;
        const plain = String(v.url).replace(/#.*$/, "");
        const path = plain.split("?")[0];
        // 확장자 없는 주소 중 HLS 로 보이는 것만 (mp4 등 다른 영상에 붙이면 재생이 안 됨)
        const hlsLike = /\.txt$|\/hls\/|\/m3\/|master|playlist|jmp2\.uk\/stvp-/i.test(path);
        if (/^https?:\/\//.test(plain) && hlsLike && !/\.(?:m3u8?|mp4|mkv|webm|mov|m4v|ts|flv|avi|mp3|aac)$/i.test(path)) v.originalUrl = plain + "#download.m3u8";
    }
    return list;
}

// 저장소 주소 목록 파일(domains.json, 2026-11-03): 확장이 스스로 새 주소를 못 찾을 때를 대비해 저장소에 적어 둔 지금 주소.
// 주소 찾기 때 먼저 확인하고, 진짜 사이트일 때만 씀
const DOMAIN_LIST_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/domains.json";
async function listedDomain(client, key) {
    try {
        const r = await client.get(DOMAIN_LIST_URL + "?t=" + Math.floor(Date.now() / 60000), { "Cache-Control": "no-cache" });
        if (Number(r.statusCode) !== 200) return "";
        const u = String((((JSON.parse(String(r.body || "{}")).domains || {})[key]) || {}).baseUrl || "").trim().replace(/\/+$/, "");
        return /^https:\/\/[A-Za-z0-9.-]+$/.test(u) ? u.toLowerCase() : "";
    } catch (e) {
        return "";
    }
}

class DefaultExtension extends MProvider {
    constructor() {
        super();
        this.client = appClient(new Client());
    }

    // ================= 설정 =================
    pref(key, def) {
        try {
            const v = new SharedPreferences().get(key);
            return v === null || v === undefined || v === "" ? def : v;
        } catch (e) {
            return def;
        }
    }

    // 직접 지정한 주소 > 자동으로 찾은 주소 > 기본 주소
    getBaseUrl() {
        const custom = String(this.pref("ls2_domain", "")).trim().replace(/\/+$/, "");
        if (DOMAIN_RE.test(custom)) return custom;
        const auto = String(this.pref("ls2_auto_domain", "")).trim();
        return DOMAIN_RE.test(auto) ? auto : DEFAULT_BASE_URL;
    }

    autoOn() {
        return this.pref("ls2_auto_on", true) !== false && this.pref("ls2_auto_on", true) !== "false";
    }

    // 사이트 주소가 바뀌었으면 새 주소를 찾아 저장 (1분에 한 번만).
    // 옛 주소 첫 화면(자동으로 새 주소로 넘어감)에 적힌 경기 데이터 주소(live.<사이트>)에서 새 사이트를 알아내고,
    // 그 데이터 주소가 실제로 응답할 때만 바꾼다
    async discover() {
        let p;
        try {
            p = new SharedPreferences();
        } catch (e) {
            return null;
        }
        const last = Number(p.getString("ls2_auto_at", "0")) || 0;
        if (Date.now() - last < 60000) return null;
        p.setString("ls2_auto_at", String(Date.now()));
        const site = this.siteHost();
        // 저장소 주소 목록 파일에 적힌 주소 먼저 (경기 자료 서버가 답할 때만)
        const listed = await listedDomain(this.client, "livesports2");
        const lh = listed.replace(/^https:\/\/(?:www\.)?/, "");
        if (lh && lh !== site && DOMAIN_RE.test(listed)) {
            try {
                const r = await this.client.get(`https://live.${lh}/api/collections/view_bw_live_on/records?perPage=1&skipTotal=true`, { "User-Agent": UA });
                if (Number(r.statusCode) === 200 && String(r.body || "").trim().startsWith("{")) {
                    const found = `https://www.${lh}`;
                    p.setString("ls2_auto_domain", found);
                    return found;
                }
            } catch (e) {
                // 사이트 화면에서 찾기로
            }
        }
        for (const host of [`www.${site}`, site]) {
            let body = "";
            try {
                body = String((await this.client.get(`https://${host}/`, { "User-Agent": UA })).body || "");
            } catch (e) {
                continue;
            }
            const re = /https:\/\/live\.([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g;
            let m;
            while ((m = re.exec(body))) {
                const next = m[1];
                if (next === site) continue;
                try {
                    const r = await this.client.get(`https://live.${next}/api/collections/view_bw_live_on/records?perPage=1&skipTotal=true`, { "User-Agent": UA });
                    if (Number(r.statusCode) === 200 && String(r.body || "").trim().startsWith("{")) {
                        const found = `https://www.${next}`;
                        p.setString("ls2_auto_domain", found);
                        return found;
                    }
                } catch (e) {
                    // 다음 후보
                }
            }
        }
        return null;
    }

    siteHost() {
        return this.getBaseUrl().replace(/^https:\/\//, "").replace(/^www\./, "");
    }

    apiBase() {
        return `https://live.${this.siteHost()}`;
    }

    headers() {
        const base = this.getBaseUrl();
        return {
            "User-Agent": UA,
            "Referer": `${base}/`,
            "Origin": base,
            "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
        };
    }

    // ================= 경기 목록 =================
    collectionOf(src) {
        return src === SRC_SOON ? "view_bw_live_soon" : "view_bw_live_on";
    }

    async fetchItems(src, filter, perPage) {
        const make = () => `${this.apiBase()}/api/collections/${this.collectionOf(src)}/records` +
            `?page=1&perPage=${perPage}&skipTotal=true&filter=${encodeURIComponent(filter)}`;
        let res = null;
        try {
            res = await this.client.get(make(), this.headers());
        } catch (e) {
            res = null;
        }
        // 접속이 안 되면(오류·5xx·451·403) 사이트 새 주소를 찾아 한 번 더 (도메인 자동 찾기)
        const code = res ? Number(res.statusCode) : 0;
        if ((!res || code >= 500 || code === 451 || code === 403) && this.autoOn() && (await this.discover())) {
            try {
                res = await this.client.get(make(), this.headers());
            } catch (e) {
                res = null;
            }
        }
        try {
            return JSON.parse(res.body).items || [];
        } catch (e) {
            return [];
        }
    }

    sportLabel(raw) {
        const k = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!k) return "";
        return SPORT_LABELS[k] || raw;
    }

    str(o, key) {
        const v = o[key];
        return v === null || v === undefined ? "" : String(v).trim();
    }

    async fetchGames(src) {
        const items = await this.fetchItems(src, "sports != \"ETC\"", 500);
        const stripN = this.pref("ls2_strip_n", true) !== false;
        const hideEnded = this.pref("ls2_hide_ended", true) !== false;
        const games = [];
        for (const o of items) {
            const id = this.str(o, "id");
            if (!id) continue;
            // 사이트는 끝난 경기도 한동안 방송 중 목록에 "경기종료"로 남겨 둠 → 숨김 ("전반종료"는 경기 중이라 그대로)
            const q = this.str(o, "q_time");
            if (hideEnded && (q.indexOf("경기종료") >= 0 || ["종료", "FT", "END", "ENDED", "FINAL", "FINISHED", "AET"].includes(q.toUpperCase()))) continue;
            const fix = (s) => (stripN ? s.replace(/\s*\(N\)/g, "").trim() : s);
            const home = fix(this.str(o, "team_name_home"));
            const away = fix(this.str(o, "team_name_away"));
            const title = (home && away ? `${home} vs ${away}` : [home, away].filter((x) => x).join(" ")) ||
                `경기 ${id.substring(0, 4)}`;
            games.push({
                id: id, src: src, title: title, home: home, away: away,
                league: this.str(o, "league_name").replace(/\s+/g, " "),
                label: this.sportLabel(this.str(o, "sports")),
                qTime: this.str(o, "q_time"),
                scoreHome: this.str(o, "score_home"),
                scoreAway: this.str(o, "score_away"),
                startKey: this.str(o, "time_gmt9"),
                altIds: [],
            });
        }
        if (this.pref("ls2_merge", true) === false) return games;

        // 같은 경기(종목·팀·시작 시각이 같음)가 여러 줄로 올라오면 한 줄로 합친다
        const merged = {};
        const order = [];
        for (const g of games) {
            const key = !g.home && !g.away ? `id:${g.id}` : `${g.label}|${g.home}|${g.away}|${g.startKey}`;
            if (merged[key]) {
                merged[key].altIds.push(g.id);
            } else {
                merged[key] = g;
                order.push(key);
            }
        }
        return order.map((k) => merged[k]);
    }

    // ================= 카드 =================
    isAllCat(cat) {
        return cat === ALL_CAT || cat === CHOICE_ALL;
    }

    // 카드 주소는 사이트 첫 화면(/) 뒤에 조건을 붙인 모양: 망가요미 웹뷰 버튼이 "사이트 주소 + 카드 주소"를 열므로
    // 실제로 있는 화면이어야 한다 (예전 /tong 은 사이트에 없는 화면). v=2 는 회차 자리 고정 방식으로 바뀐 카드 표시
    cardLink(p) {
        let link = `/?src=${p.src}&cat=${encodeURIComponent(p.cat)}&sort=${p.sort}`;
        if (p.q) link += `&q=${encodeURIComponent(p.q)}`;
        return link + "&v=2";
    }

    paramsFromLink(link) {
        const get = (name) => {
            const m = new RegExp(`[?&]${name}=([^&]*)`).exec(link || "");
            return m ? decodeURIComponent(m[1]) : "";
        };
        return {
            src: get("src") === SRC_SOON ? SRC_SOON : SRC_LIVE,
            cat: get("cat") || ALL_CAT,
            sort: get("sort") === SORT_TIME ? SORT_TIME : SORT_CATEGORY,
            q: get("q"),
        };
    }

    cardTitle(p) {
        const prefix = p.src === SRC_SOON ? "⏰ 예정 · " : "";
        let core;
        if (p.q) core = `🔎 "${p.q}"`;
        else if (this.isAllCat(p.cat)) core = "📡 전체 경기";
        else if (p.cat === CAT_OTHER) core = "🏅 기타 종목";
        else core = `${EMOJI[p.cat] || "🏅"} ${p.cat}`;
        return prefix + core;
    }

    thumbUrl(cat) {
        const name = this.isAllCat(cat) ? "all" : (THUMB_NAMES[cat] || "other");
        // 설정에 올바른 폴더 주소가 있으면 그것을, 아니면 기본 폴더를 사용
        const custom = String(this.pref("ls2_thumb_base", "")).trim().replace(/\/+$/, "");
        return `${/^https:\/\/\S+$/.test(custom) ? custom : THUMB_BASE}/${name}.png`;
    }

    makeCard(p, games) {
        // 경기 목록이 있으면 제목 옆에 경기 수
        const n = games ? ` · ${games.filter((g) => this.matches(g, p)).length}경기` : "";
        return { name: this.cardTitle(p) + n, imageUrl: this.thumbUrl(p.cat), link: this.cardLink(p) };
    }

    // 현재 목록에 있는 종목만 카드로 만든다
    cardsFor(games, src, sort) {
        const present = {};
        for (const g of games) present[g.label] = true;
        const cards = [this.makeCard({ src: src, cat: ALL_CAT, sort: sort, q: "" }, games)];
        for (const c of CATEGORY_ORDER) {
            if (present[c]) cards.push(this.makeCard({ src: src, cat: c, sort: sort, q: "" }, games));
        }
        if (Object.keys(present).some((l) => l && !CATEGORY_ORDER.includes(l))) {
            cards.push(this.makeCard({ src: src, cat: CAT_OTHER, sort: sort, q: "" }, games));
        }
        return cards;
    }

    async popularBase(page) {
        return { list: this.cardsFor(await this.fetchGames(SRC_LIVE), SRC_LIVE, SORT_CATEGORY), hasNextPage: false };
    }

    get supportsLatest() {
        return true;
    }

    async getLatestUpdates(page) {
        return { list: this.cardsFor(await this.fetchGames(SRC_SOON), SRC_SOON, SORT_CATEGORY), hasNextPage: false };
    }

    async searchBase(query, page, filters) {
        const state = (i) => (filters && filters[i] && filters[i].state) || 0;
        const src = state(0) === 1 ? SRC_SOON : SRC_LIVE;
        const choice = CATEGORY_CHOICES[state(1)] || CHOICE_ALL;
        const sort = state(2) === 1 ? SORT_TIME : SORT_CATEGORY;
        const q = (query || "").trim();
        const cat = choice === CHOICE_EACH || choice === CHOICE_ALL ? ALL_CAT : choice;

        if (!q && choice === CHOICE_EACH) {
            return { list: this.cardsFor(await this.fetchGames(src), src, sort), hasNextPage: false };
        }
        return { list: [this.makeCard({ src: src, cat: cat, sort: sort, q: q })], hasNextPage: false };
    }

    // ================= 상세 (경기 목록) =================
    matches(g, p) {
        let catOk;
        if (this.isAllCat(p.cat)) catOk = true;
        else if (p.cat === CAT_OTHER) catOk = !CATEGORY_ORDER.includes(g.label);
        else catOk = g.label === p.cat;
        const q = (p.q || "").toLowerCase();
        const qOk = !q || [g.home, g.away, g.league, g.label].some((x) => x.toLowerCase().includes(q));
        return catOk && qOk;
    }

    categoryRank(label) {
        if (!label) return CATEGORY_ORDER.length + 1;
        const i = CATEGORY_ORDER.indexOf(label);
        return i >= 0 ? i : CATEGORY_ORDER.length;
    }

    startShort(key) {
        return key.length >= 16 ? key.substring(5, 16) : key;
    }

    async getDetail(url) {
        const p = this.paramsFromLink(url);
        const games = (await this.fetchGames(p.src)).filter((g) => this.matches(g, p));
        const live = p.src !== SRC_SOON;

        const episodes = [];
        if (games.length === 0) {
            episodes.push({ name: live ? "ℹ️ 현재 방송 중인 경기가 없습니다" : "ℹ️ 예정된 경기가 없습니다", url: "/play?kind=none" });
        } else {
            const ordered = games.slice().sort((a, b) => {
                if (p.sort === SORT_TIME) return (a.startKey || "9999").localeCompare(b.startKey || "9999");
                const ra = this.categoryRank(a.label);
                const rb = this.categoryRank(b.label);
                if (ra !== rb) return ra - rb;
                if (ra === CATEGORY_ORDER.length && a.label !== b.label) return a.label.localeCompare(b.label);
                return (a.startKey || "9999").localeCompare(b.startKey || "9999");
            });
            const counts = {};
            for (const g of ordered) counts[g.label] = (counts[g.label] || 0) + 1;
            const useEmoji = this.pref("ls2_emoji", true) !== false;
            const showScore = this.pref("ls2_score", true) !== false;
            const showHeaders = this.pref("ls2_headers", true) !== false &&
                p.sort === SORT_CATEGORY && !p.q && (this.isAllCat(p.cat) || p.cat === CAT_OTHER);
            // 방송 중 목록의 시작 시각 표시 (예정 경기는 설정과 관계없이 항상 표시)
            const showStartLive = this.pref("ls2_start", false) === true || this.pref("ls2_start", false) === "true";

            let last = null;
            for (const g of ordered) {
                const emoji = useEmoji ? (EMOJI[g.label] || (g.label ? "🏅" : "")) : "";
                if (showHeaders && g.label !== last) {
                    const head = [emoji, g.label || "기타", `(${counts[g.label]})`].filter((x) => x).join(" ");
                    episodes.push({ name: `━━ ${head} ━━`, url: `/play?kind=header&n=${episodes.length}` });
                }
                last = g.label;

                let info;
                if (!live) {
                    info = g.startKey ? `시작 ${this.startShort(g.startKey)}` : "";
                } else {
                    const score = showScore && g.scoreHome && g.scoreAway ? `${g.scoreHome}:${g.scoreAway}` : "";
                    const start = showStartLive && g.startKey ? `시작 ${this.startShort(g.startKey)}` : "";
                    info = [g.qTime, score, start].filter((x) => x).join(" · ");
                }
                let name;
                if (!g.label) name = g.title;
                else if (useEmoji) name = `${emoji} ${g.title}`;
                else name = `[${g.label}] ${g.title}`;
                episodes.push({
                    name: name,
                    url: `/play?id=${[g.id].concat(g.altIds).join(",")}&src=${g.src}`,
                    scanlator: [info, g.label, g.league].filter((x) => x).join(" · "),
                });
            }
        }

        // 맨 위는 목록을 받은 시각 (한국 시간) — 예전 목록이 보이면 오래된 것인지 알 수 있게
        const kst = new Date(Date.now() + 9 * 3600000);
        const two = (n) => String(n).padStart(2, "0");
        const stamp = `${two(kst.getUTCMonth() + 1)}.${two(kst.getUTCDate())} ${two(kst.getUTCHours())}:${two(kst.getUTCMinutes())}`;
        episodes.unshift({ name: `🕒 ${stamp} 기준 · 오래됐으면 아래로 당겨 새로고침`, url: "/play?kind=header&n=time" });

        return {
            name: this.cardTitle(p),
            imageUrl: this.thumbUrl(p.cat),
            description: `${live ? "방송 중" : "예정"} ${games.length}경기 · 정렬: ${p.sort === SORT_TIME ? "시간순" : "종목순"}`,
            episodes: this.slotify(p, episodes),
            status: 0,
            genre: [],
            link: url,
        };
    }

    // 망가요미는 목록에서 빠진 회차를 지우지 않고 계속 쌓아 둔다 (지난 경기가 남는 원인).
    // 그래서 회차를 "자리"로 쓴다: 위에서부터 고정 번호(ep N)를 붙이면, 망가요미가 같은 번호의 기존 회차를
    // 새 경기로 덮어쓴다. 바뀌는 정보(진행·점수)는 이름에 넣고 스캔레이터는 비워서 같은 자리로 인식되게 하고,
    // 경기가 전보다 적으면 남는 자리는 "빈 칸"으로 덮는다. 맨 위가 가장 큰 번호라 번호순·원래순 어느 쪽으로 봐도 순서가 같다.
    slotify(p, rows) {
        const key = `ls2_slots_${p.src}_${p.cat}_${p.sort}_${p.q}`;
        let prefs = null;
        let saved = 0;
        try {
            prefs = new SharedPreferences();
            saved = Number(prefs.getString(key, "0")) || 0;
        } catch (e) {
            prefs = null;
        }
        const total = Math.max(rows.length, saved);
        if (prefs && total !== saved) {
            try {
                prefs.setString(key, String(total));
            } catch (e) {
                // 저장 실패는 무시
            }
        }
        // 경기 이름 속 "Ep 3", "S2" 같은 글자를 망가요미가 회차·시즌 번호로 읽지 않게, 사이에 보이지 않는 글자를 넣음
        const plain = (t) => String(t || "").replace(/\b(folge|episode|ep\.?|staffel|season|saison|temporada|s)(\s*\d)/gi, "$1\u200b$2");
        const out = rows.map((r, i) => ({
            name: `${plain(r.name)}${r.scanlator ? ` · ${plain(r.scanlator)}` : ""} · ep${total - i}`,
            // 주소에도 자리 번호를 넣음: 망가요미는 주소가 같은 회차를 먼저 찾으므로, 경기가 다른 자리로 옮겨 가면
            // 주소도 달라져야 자리 번호로 맞춰진다
            url: `${r.url}&slot=${total - i}`,
            scanlator: "",
        }));
        for (let j = rows.length; j < total; j++) {
            out.push({ name: `─ 빈 칸 · ep${total - j}`, url: `/play?kind=empty&n=${total - j}`, scanlator: "" });
        }
        return out;
    }

    // ================= 재생 =================
    async getVideoList(url) {
        return hlsHint(await this.videoListInner(url));
    }

    async videoListInner(url) {
        if (url.includes("kind=header")) throw new Error("구분 줄입니다. 아래의 경기를 선택하세요");
        if (url.includes("kind=none")) throw new Error("선택할 수 있는 경기가 없습니다");
        if (url.includes("kind=empty")) throw new Error("빈 칸입니다. 지금은 이 자리에 경기가 없습니다");

        const p = this.paramsFromLink(url);
        const idMatch = /[?&]id=([^&]*)/.exec(url);
        const ids = (idMatch ? decodeURIComponent(idMatch[1]) : "").split(",")
            .map((x) => x.trim()).filter((x) => /^[A-Za-z0-9]{6,40}$/.test(x)).slice(0, 4);
        if (ids.length === 0) throw new Error("선택할 수 있는 경기가 없습니다");

        // 재생할 때 그 경기의 항목을 다시 조회해서 최신 플레이어 정보(web)를 받는다
        const items = await this.fetchItems(p.src, ids.map((id) => `id = "${id}"`).join(" || "), 4);
        if (items.length === 0) throw new Error("경기 정보를 찾지 못했습니다. 방송이 끝났을 수 있으니 목록을 새로고침하세요");

        const errors = [];
        for (let i = 0; i < items.length; i++) {
            const web = this.str(items[i], "web");
            if (!web) {
                errors.push(`#${i + 1} 영상 없음`);
                continue;
            }
            try {
                return await this.resolveVideos(web, i === 0 ? "" : ` (대체 ${i + 1})`);
            } catch (e) {
                errors.push(`#${i + 1} ${e.message || e}`);
            }
        }
        throw new Error(errors.join(" || ") || "이 경기는 아직 영상이 준비되지 않았습니다");
    }

    // web 값은 iframe 태그(또는 주소)이므로 그 주소를 열어 글자 안에서 m3u8을 찾는다
    async resolveVideos(web, suffix) {
        const base = this.getBaseUrl();
        const site = this.siteHost();
        const filled = web.replace(/\{position\}/g, "1").replace(/\{width\}/g, "100%").replace(/\{height\}/g, "100%")
            .replace(/\{sourceDomain\}/g, site).replace(/\{poster\}/g, site);
        const srcMatch = /<iframe[^>]+src=["']([^"']+)["']/i.exec(filled);
        const playerUrl = this.resolveUrl(`${base}/broadcast`, srcMatch ? srcMatch[1] : filled.trim());

        // liventv 플레이어는 주소의 v 값을 AES로 풀어 m3u8을 얻는다 (앞 16자 = IV, 뒤 16자 = 키)
        let m3u8 = decryptPlayerParam(playerUrl) || this.findM3u8(filled);
        let referer = playerUrl;
        if (!m3u8 && /^https?:\/\//.test(playerUrl)) {
            const found = await this.searchPage(playerUrl, `${base}/broadcast`, 0);
            if (found) {
                m3u8 = found.url;
                referer = found.referer;
            }
        }
        if (!m3u8) throw new Error(`영상 주소를 찾지 못함 [${playerUrl.substring(0, 60)}]`);

        // 앱에서 접근 가능한 헤더 조합을 찾는다 (Aniyomi 확장과 같은 3가지)
        const playerOrigin = (/^(https?:\/\/[^/]+)/.exec(referer) || [null, ""])[1];
        const variants = [
            ["liventv", { "Referer": "https://liventv.com/", "Origin": "https://liventv.com" }],
            ["플레이어", { "Referer": referer, "Origin": playerOrigin }],
            ["tongtv", { "Referer": `${base}/`, "Origin": base }],
            ["UA만", {}],
        ];
        const log = [];
        for (const [label, extra] of variants) {
            const h = Object.assign({ "User-Agent": UA, "Accept": "*/*" }, extra);
            try {
                const res = await this.client.get(m3u8, h);
                if (res.statusCode === 200 && String(res.body).trim().startsWith("#EXTM3U")) {
                    // 중계가 여러 화질을 주면 화질별로도 고를 수 있게
                    const list = [{ url: m3u8, originalUrl: m3u8, quality: `직접 [${label}]${suffix}`, headers: h }]
                        .concat(liveVariants(m3u8, String(res.body)).map((v) => ({
                            url: v.u, originalUrl: v.u, quality: `직접 [${label}] ${v.h}p${suffix}`, headers: h,
                        })));
                    return liveQualitySort(list);
                }
                log.push(`${label}:${res.statusCode}`);
            } catch (e) {
                log.push(`${label}:오류`);
            }
        }
        throw new Error(`재생 실패 [${m3u8.substring(0, 60)}] ${log.join(" | ")}`);
    }

    // 페이지 → 그 안의 iframe(2단계까지) → 압축된 스크립트 순서로 m3u8을 찾는다
    async searchPage(url, referer, depth) {
        let body;
        try {
            body = (await this.client.get(url, { "User-Agent": UA, "Referer": referer })).body;
        } catch (e) {
            return null;
        }
        const direct = this.findM3u8(body);
        if (direct) return { url: direct, referer: url };
        if (depth >= 2) return null;
        const frames = [];
        const re = /<iframe[^>]+src=["']([^"']+)["']/gi;
        let m;
        while ((m = re.exec(body)) !== null) frames.push(this.resolveUrl(url, m[1]));
        for (const f of frames) {
            if (!/^https?:\/\//.test(f)) continue;
            const found = await this.searchPage(f, url, depth + 1);
            if (found) return found;
        }
        return null;
    }

    findM3u8(text) {
        if (!text) return null;
        const pick = (s) => {
            const all = s.replace(/\\\//g, "/").match(M3U8_RE) || [];
            return all.find((u) => u.includes("playlist.m3u8")) || all[0] || null;
        };
        const direct = pick(text);
        if (direct) return direct;
        const packed = text.match(/eval\(function\(p,a,c,k,e,[rd]\)[\s\S]*?\)\)\)?/g) || [];
        for (const code of packed) {
            try {
                const found = pick(unpackJs(code));
                if (found) return found;
            } catch (e) {
                // 다음 스크립트
            }
        }
        return null;
    }

    resolveUrl(base, target) {
        const t = (target || "").trim();
        if (!t) return "";
        if (/^https?:\/\//.test(t)) return t;
        if (t.startsWith("//")) return `https:${t}`;
        const origin = (/^(https?:\/\/[^/]+)/.exec(base) || [null, ""])[1];
        if (t.startsWith("/")) return origin + t;
        const path = base.replace(/[?#].*$/, "");
        return path.substring(0, path.lastIndexOf("/") + 1) + t;
    }

    // ================= 필터 / 설정 =================
    baseFilterList() {
        const select = (name, labels) => ({
            type_name: "SelectFilter",
            name: name,
            state: 0,
            values: labels.map((l, i) => ({ type_name: "SelectOption", name: l, value: String(i) })),
        });
        // search()에서 0, 1, 2번 순서로 읽음. 검색창에 팀명이나 대회명을 넣으면 해당 경기만 보임
        return [
            select("범위", ["방송 중", "예정"]),
            select("종목", CATEGORY_CHOICES),
            select("정렬", ["종목순", "시간순"]),
        ];
    }

    // ---------- 상태 표시 ----------
    statusBase() {
        try {
            const b = typeof this.getBaseUrl === "function" ? this.getBaseUrl() : this.base;
            // getBaseUrl 이 비동기(Promise)인 확장은 마지막 정상 주소를 씀
            if (b && typeof b.then === "function") return (this.lastGood && this.lastGood()) || this.source.baseUrl;
            return b;
        } catch (e) {
            return this.source.baseUrl;
        }
    }

    statusAuto() {
        try {
            return typeof this.autoOn === "function" ? this.autoOn() : null;
        } catch (e) {
            return null;
        }
    }

    getFilterList() {
        return statusFilters("livesports2", this.statusBase(), this.statusAuto()).concat(this.baseFilterList());
    }

    async getPopular(page) {
        await statusRefresh(this.client);
        return this.popularBase(page);
    }

    async search(query, page, filters) {
        await statusRefresh(this.client);
        // 맨 위 상태 줄은 빼고 넘김 (필터 순서 기준 동작 유지). 망가요미는 _status 표시를 지워서 돌려주므로 글자로도 거름
        return this.searchBase(query, page, (filters || []).filter((f) => f && !f._status && !(f.type_name === "HeaderFilter" && /^(?:📡|🩺|❌|🛡|📝)/.test(String(f.name || "")))));
    }

    getSourcePreferences() {
        return [
            {
                key: "ls2_quality",
                listPreference: {
                    title: "선호 화질",
                    summary: "중계가 여러 화질을 제공할 때 이 화질을 먼저 재생합니다.",
                    valueIndex: 0,
                    entries: LIVE_QUALITY_CHOICES,
                    entryValues: LIVE_QUALITY_CHOICES,
                },
            },
            {
                key: "ls2_domain",
                editTextPreference: {
                    title: "사이트 주소 직접 지정 (선택)",
                    summary: "비워 두면 기본 주소(https://www.tongtv.net)를 사용합니다.",
                    value: "",
                    dialogTitle: "사이트 주소",
                    dialogMessage: "https:// 로 시작하는 주소를 입력하세요.",
                },
            },
            {
                key: "ls2_auto_on",
                switchPreferenceCompat: {
                    title: "도메인 자동 찾기",
                    summary: "접속이 안 되면 사이트가 넘겨 주는 새 주소를 찾아 자동 변경",
                    value: true,
                },
            },
            {
                key: "ls2_thumb_base",
                editTextPreference: {
                    title: "표지 이미지 폴더 주소 (선택)",
                    summary: "비워 두면 기본 폴더를 사용합니다. 폴더 안에 soccer.png, baseball.png 같은 종목별 이미지가 있어야 합니다.",
                    value: "",
                    dialogTitle: "표지 이미지 폴더 주소",
                    dialogMessage: "https:// 로 시작하는 폴더 주소",
                },
            },
            {
                key: "ls2_headers",
                switchPreferenceCompat: { title: "종목 구분 줄 표시", summary: "전체 경기를 종목순으로 볼 때 종목마다 구분 줄을 넣습니다.", value: true },
            },
            {
                key: "ls2_start",
                switchPreferenceCompat: { title: "시작 시각 표시", summary: "방송 중인 경기 줄에도 시작 시각을 표시합니다. 예정 경기에는 항상 표시됩니다.", value: false },
            },
            {
                key: "ls2_emoji",
                switchPreferenceCompat: { title: "종목 이모지 표시", summary: "끄면 [축구] 형태로 표시합니다.", value: true },
            },
            {
                key: "ls2_score",
                switchPreferenceCompat: { title: "점수·진행 상황 표시", summary: "방송 중인 경기 줄에 표시합니다.", value: true },
            },
            {
                key: "ls2_hide_ended",
                switchPreferenceCompat: {
                    title: "끝난 경기 숨기기",
                    summary: "사이트가 \"경기종료\"로 표시한 경기는 방송 중 목록에서 뺍니다.",
                    value: true,
                },
            },
            {
                key: "ls2_merge",
                switchPreferenceCompat: {
                    title: "같은 경기 합치기",
                    summary: "같은 경기가 여러 줄로 올라오면 한 줄로 합치고, 재생할 때 되는 중계를 자동으로 고릅니다.",
                    value: true,
                },
            },
            {
                key: "ls2_strip_n",
                switchPreferenceCompat: { title: "팀 이름의 (N) 표기 지우기", summary: "", value: true },
            },
        ];
    }
}

// ================= AES-128-CBC 복호화 (liventv 플레이어 v 값) =================
const AES_SBOX = (() => {
    const sbox = new Array(256);
    const inv = new Array(256);
    let p = 1;
    let q = 1;
    do {
        p = p ^ ((p << 1) & 0xff) ^ (p & 0x80 ? 0x1b : 0);
        q ^= q << 1;
        q ^= q << 2;
        q ^= q << 4;
        q &= 0xff;
        if (q & 0x80) q ^= 0x09;
        const x = (q ^ ((q << 1) | (q >> 7)) ^ ((q << 2) | (q >> 6)) ^ ((q << 3) | (q >> 5)) ^ ((q << 4) | (q >> 4)) ^ 0x63) & 0xff;
        sbox[p] = x;
    } while (p !== 1);
    sbox[0] = 0x63;
    for (let i = 0; i < 256; i++) inv[sbox[i]] = i;
    return { sbox, inv };
})();

function aesXtime(a) {
    return ((a << 1) ^ (a & 0x80 ? 0x1b : 0)) & 0xff;
}

function aesMul(a, b) {
    let r = 0;
    while (b) {
        if (b & 1) r ^= a;
        a = aesXtime(a);
        b >>= 1;
    }
    return r;
}

function aesExpandKey(key) {
    const w = key.slice();
    let rcon = 1;
    for (let i = 16; i < 176; i += 4) {
        let t = w.slice(i - 4, i);
        if (i % 16 === 0) {
            t = [AES_SBOX.sbox[t[1]] ^ rcon, AES_SBOX.sbox[t[2]], AES_SBOX.sbox[t[3]], AES_SBOX.sbox[t[0]]];
            rcon = aesXtime(rcon);
        }
        for (let j = 0; j < 4; j++) w[i + j] = w[i + j - 16] ^ t[j];
    }
    return w;
}

function aesDecryptBlock(block, w) {
    let s = block.map((b, i) => b ^ w[160 + i]);
    for (let round = 9; round >= 0; round--) {
        const t = new Array(16);
        for (let c = 0; c < 4; c++) {
            for (let r = 0; r < 4; r++) t[((c + r) % 4) * 4 + r] = s[c * 4 + r];
        }
        s = t.map((b, i) => AES_SBOX.inv[b] ^ w[round * 16 + i]);
        if (round > 0) {
            const m = new Array(16);
            for (let c = 0; c < 4; c++) {
                const [a0, a1, a2, a3] = s.slice(c * 4, c * 4 + 4);
                m[c * 4] = aesMul(a0, 14) ^ aesMul(a1, 11) ^ aesMul(a2, 13) ^ aesMul(a3, 9);
                m[c * 4 + 1] = aesMul(a0, 9) ^ aesMul(a1, 14) ^ aesMul(a2, 11) ^ aesMul(a3, 13);
                m[c * 4 + 2] = aesMul(a0, 13) ^ aesMul(a1, 9) ^ aesMul(a2, 14) ^ aesMul(a3, 11);
                m[c * 4 + 3] = aesMul(a0, 11) ^ aesMul(a1, 13) ^ aesMul(a2, 9) ^ aesMul(a3, 14);
            }
            s = m;
        }
    }
    return s;
}

// v 값의 키·IV는 16진수 글자(ASCII)라 글자 코드가 곧 UTF-8 바이트다
function utf8Bytes(str) {
    return Array.from(str).map((c) => c.charCodeAt(0) & 0xff);
}

function aesCbcDecryptHex(hex, keyStr, ivStr) {
    const data = [];
    for (let i = 0; i + 1 < hex.length; i += 2) data.push(parseInt(hex.substring(i, i + 2), 16));
    const key = utf8Bytes(keyStr);
    let prev = utf8Bytes(ivStr);
    if (key.length !== 16 || prev.length !== 16 || data.length === 0 || data.length % 16 !== 0) return null;
    const w = aesExpandKey(key);
    const out = [];
    for (let i = 0; i < data.length; i += 16) {
        const block = data.slice(i, i + 16);
        const dec = aesDecryptBlock(block, w);
        for (let j = 0; j < 16; j++) out.push(dec[j] ^ prev[j]);
        prev = block;
    }
    const pad = out[out.length - 1];
    if (pad < 1 || pad > 16) return null;
    const text = String.fromCharCode.apply(null, out.slice(0, out.length - pad));
    try {
        return typeof escape === "function" ? decodeURIComponent(escape(text)) : text;
    } catch (e) {
        return text;
    }
}

// 플레이어 주소의 v 값을 풀어 m3u8 주소를 돌려준다. 실패하면 null
function decryptPlayerParam(playerUrl) {
    const m = /[?&]v=([0-9a-fA-F]+)/.exec(playerUrl || "");
    if (!m || m[1].length < 64) return null;
    const v = m[1];
    try {
        const url = aesCbcDecryptHex(v.substring(16, v.length - 16), v.substring(v.length - 16), v.substring(0, 16));
        return url && /^https?:\/\//.test(url.trim()) ? url.trim() : null;
    } catch (e) {
        return null;
    }
}

// ---------- 앱 기본 User-Agent 사용 ----------
// 망가요미는 내장 웹뷰에서 Cloudflare 확인을 통과하면 쿠키와 그 웹뷰의 User-Agent 를 함께 저장하고,
// 요청에 User-Agent 가 없을 때만 그 값을 넣는다. 확장이 고정 User-Agent 를 보내면 통과 쿠키가 거부되므로
// 사이트(문서·API) 요청에서는 확장의 User-Agent 를 빼고 앱 값을 쓰게 한다. 영상·이미지 주소 요청은 그대로 둔다.
// 망가요미 변형 앱(Mangayomi Glitch 등)은 User-Agent 를 넣어 주지 않아, 빼고 보내면 사이트가 연결을 끊거나 403 을 줌
// → 그런 응답이면 User-Agent 를 넣어 다시 보내고, 그 뒤로는 처음부터 넣음 (원래 망가요미는 첫 요청이 성공해 그대로)
let APP_NO_UA = false;
let APP_ALT = null;
// 주소를 못 찾는 오류(host lookup 실패)는 바로 할 일이 보이는 쉬운 말로 (2026-11-03)
function dnsFriendly(e, url) {
    const m = String((e && e.message) || e || "");
    if (!/host lookup|UnknownHost|No address associated|nodename nor servname|ERR_NAME_NOT_RESOLVED/i.test(m)) return e;
    const host = (/^https?:\/\/([^/?#]+)/.exec(String(url || "")) || [null, ""])[1];
    return new Error("사이트 주소를 찾지 못했어요. ① 잠시 뒤 다시 ② 앱을 완전히 껐다 켜기 ③ 유니콘 등 DNS 앱을 쓰면 DNS 를 Google 로 ④ 주소가 바뀌었으면 검색창에 새 주소 붙여 넣기" + (host ? ` [${host}]` : ""));
}

function appClient(raw) {
    const media = /\.(?:m3u8|mp4|ts|m4s|jpe?g|png|webp|gif|avif)(?:[?#]|$)/i;
    const fallbackUa = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
    const strip = (url, headers) => {
        if (!headers || media.test(String(url || ""))) return headers || {};
        const out = {};
        for (const k in headers) if (k.toLowerCase() !== "user-agent") out[k] = headers[k];
        return out;
    };
    const withUa = (headers) => {
        const out = Object.assign({}, headers || {});
        if (!Object.keys(out).some((k) => k.toLowerCase() === "user-agent")) out["User-Agent"] = fallbackUa;
        return out;
    };
    // 망가요미 기본 통신이 끊기면 연결을 재사용하지 않는 별도 통신으로 한 번 더 (애니24에서 효과 확인, DC 확장과 같은 방법)
    const alt = () => {
        if (!APP_ALT) {
            try {
                APP_ALT = new Client({ persistentConnection: false, noProxy: true, timeout: 25, connectTimeout: 10 });
            } catch (e) {
                APP_ALT = null;
            }
        }
        return APP_ALT;
    };
    const send = async (call, url, headers) => {
        if (APP_NO_UA || media.test(String(url || ""))) {
            try {
                return await call(raw, url, APP_NO_UA ? withUa(headers) : headers || {});
            } catch (e) {
                const c = alt();
                if (!c) throw e;
                return call(c, url, withUa(headers));
            }
        }
        let res;
        try {
            res = await call(raw, url, strip(url, headers));
        } catch (e) {
            res = null;
            try {
                const again = await call(raw, url, withUa(headers));
                APP_NO_UA = true;
                return again;
            } catch (e2) {
                const c = alt();
                if (!c) throw e;
                try {
                    return await call(c, url, withUa(headers));
                } catch (e3) {
                    throw e;
                }
            }
        }
        if (res && res.statusCode === 403) {
            try {
                const again = await call(raw, url, withUa(headers));
                if (again && again.statusCode && again.statusCode < 400) {
                    APP_NO_UA = true;
                    return again;
                }
            } catch (e) {}
        }
        return res;
    };
    return {
        get: (url, headers) => send((c, u, h) => c.get(u, h), url, headers).catch((e) => { throw dnsFriendly(e, url); }),
        post: (url, headers, body) => send((c, u, h) => c.post(u, h, body), url, headers).catch((e) => { throw dnsFriendly(e, url); }),
    };
}

// ---------- 필터 화면 맨 위 상태 표시 (주소 · 자동 찾기 · 감시 점검 결과) ----------
// 점검 결과는 저장소 감시 작업이 올리는 status.json 을 20분에 한 번 받아 두었다가 보여 준다.
const STATUS_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/monitor-state/status.json";

function statusKst(iso) {
    const t = Date.parse(iso || "");
    if (isNaN(t)) return "";
    const d = new Date(t + 9 * 3600000).toISOString();
    return d.substring(5, 7) + "/" + d.substring(8, 10) + " " + d.substring(11, 16);
}

async function statusRefresh(client) {
    await notesRefresh(client);
    let p;
    try {
        p = new SharedPreferences();
    } catch (e) {
        return;
    }
    const last = Number(p.getString("status_at", "0")) || 0;
    if (Date.now() - last < 20 * 60000) return;
    p.setString("status_at", String(Date.now()));
    try {
        const r = await client.get(STATUS_URL, {});
        const body = String(r.body || "");
        if (r.statusCode === 200 && body.trim().startsWith("{")) p.setString("status_json", body);
    } catch (e) {
        // 다음 기회에 다시 받음
    }
}

function statusFilters(key, base, autoOn) {
    const host = String(base || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
    const lines = [`📡 주소: ${host}` + (autoOn === null || autoOn === undefined ? "" : ` · 자동 찾기 ${autoOn ? "켜짐" : "꺼짐"}`)];
    let item = null;
    try {
        item = (JSON.parse(new SharedPreferences().getString("status_json", "") || "{}").items || {})[key] || null;
    } catch (e) {
        item = null;
    }
    if (!item || item.ok === undefined) lines.push("🩺 점검: 정보 없음 (목록을 한 번 연 뒤 필터를 다시 열면 표시)");
    else if (item.ok) lines.push(`🩺 점검: 정상 · ${statusKst(item.checkedAt)}`);
    else lines.push(`❌ 점검: 문제 · ${statusKst(item.checkedAt)} · ${String(item.msg || "").substring(0, 40)}`);
    lines.push("🛡 Cloudflare에 막히면: 웹뷰 버튼으로 한 번 열어 통과");
    return lines.map((name) => ({ type_name: "HeaderFilter", name, _status: true })).concat(notesFilters(key));
}

// ---------- 업데이트 내역 (필터 맨 위 📝 줄) ----------
// 저장소의 changelog.json 을 1시간에 한 번 받아 두었다가 그 소스의 최근 3개를 보여 줌 (필터 화면을 열 때 기다리지 않음)
const NOTES_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/changelog.json";

async function notesRefresh(client) {
    let p;
    try {
        p = new SharedPreferences();
    } catch (e) {
        return;
    }
    await verRefresh(client, p);
    const last = Number(p.getString("notes_at", "0")) || 0;
    if (Date.now() - last < 60 * 60000) return;
    p.setString("notes_at", String(Date.now()));
    try {
        const r = await client.get(NOTES_URL, {});
        const body = String(r.body || "");
        if (r.statusCode === 200 && body.trim().startsWith("{")) p.setString("notes_json", body);
    } catch (e) {
        // 다음 기회에 다시 받음
    }
}

// ---------- 설치 버전 확인 (필터 맨 위 📝 줄) ----------
// 망가요미는 자동 업데이트를 해도 알림이 없어 → 설치된 버전과 저장소의 최신 버전을 1시간마다 비교해 보여 줌 (2026-11-03)
const VER_INDEX_URLS = ["https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/mangayomi/anime_index.json"];

function verCmp(a, b) {
    const x = String(a || "").split(".").map((n) => parseInt(n, 10) || 0);
    const y = String(b || "").split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
}

async function verRefresh(client, p) {
    const last = Number(p.getString("ver_at", "0")) || 0;
    if (Date.now() - last < 60 * 60000) return;
    p.setString("ver_at", String(Date.now()));
    const file = String(mangayomiSources[0].pkgPath || "").split("/").pop();
    for (const u of VER_INDEX_URLS) {
        try {
            const r = await client.get(u, {});
            const arr = JSON.parse(String(r.body || "[]"));
            const hit = (Array.isArray(arr) ? arr : []).find((x) => x && String(x.sourceCodeUrl || "").endsWith("/" + file));
            if (hit && hit.version) {
                p.setString("ver_latest", String(hit.version));
                return;
            }
        } catch (e) {
            // 다음 기회에 다시 확인
        }
    }
}

function verLine(key, note) {
    // 버전과 마지막 업데이트 내역을 한 줄로 (필터가 지저분해 보여, 사용자 2026-11-03)
    const mine = String(mangayomiSources[0].version || "");
    let latest = "";
    try {
        latest = new SharedPreferences().getString("ver_latest", "") || "";
    } catch (e) {
        latest = "";
    }
    const last = note && note.t ? ` · ${String(note.d || "").substring(5).replace("-", ".")} ${String(note.t).replace(/^망가요미:\s*/, "")}` : "";
    let name = `📝 ${mine}${last}`;
    if (latest && verCmp(latest, mine) > 0) name = `📝 ⚠️ OLD ${mine} → 새 버전 ${latest} 있음, 확장 화면에서 업데이트`;
    else if (latest) name = `📝 🆕 NEW ${mine}${last}`;
    return { type_name: "HeaderFilter", name, _status: true };
}

function notesFilters(key) {
    let list = [];
    try {
        list = (JSON.parse(new SharedPreferences().getString("notes_json", "") || "{}").items || {})[key] || [];
    } catch (e) {
        list = [];
    }
    return [verLine(key, list.filter((n) => n && n.t)[0])];
}

// ---------- 필터 맨 끝 빈 줄 (2026-11-03) ----------
// 망가요미 필터 창이 휴대폰 하단 버튼(|||·○·<)에 가려 맨 아래 항목이 안 눌림 → 맨 끝에 빈 줄을 두어 위로 올릴 수 있게.
// 맨 끝에만 붙여 기존 필터 순서·저장된 탭 규칙은 그대로
(function () {
    const base = DefaultExtension.prototype.getFilterList;
    DefaultExtension.prototype.getFilterList = function () {
        const list = base.apply(this, arguments) || [];
        return list.concat([1, 2, 3].map(() => ({ type_name: "HeaderFilter", name: "\u3000", _status: true })));
    };
})();

// ---------- 실사용 속도 기록 (2026-12-01) ----------
// 목록·작품·재생(웹툰은 그림)이 3초를 넘기면 단계별 시간 한 줄을 진단 서버로 보냄(화면엔 아무것도 안 바뀜).
// 사이트·주소 목록(저장소)·웹뷰·그 밖 서버별 요청 수·합계·가장 긴 한 번·실패 코드만(주소의 ? 뒤·작품 제목·검색어는 안 보냄).
// 같은 단계는 2분에 한 번. 망가요미는 부를 때마다 확장을 새로 띄우므로 한 번 부를 때의 요청만 모임.
(function (P) {
    const URL = "https://wc812c4af1e.k8293d9725b.workers.dev", S = mangayomiSources[0];
    const KEY = "livesports2";
    const G = globalThis, LOG = (G.__perf = G.__perf || { on: 0, reqs: [] });
    const host = (u) => (/^https?:\/\/([^/?#:]+)/i.exec(String(u || "")) || [])[1]?.toLowerCase().replace(/^www\./, "") || "";
    const fam = (h) => h.replace(/\d+/g, "").split(".").slice(-2).join(".");
    if (!G.__perfPatched && typeof Client === "function") {
        G.__perfPatched = 1;
        for (const m of ["get", "post", "head"]) {
            const f = Client.prototype[m];
            if (typeof f !== "function") continue;
            Client.prototype[m] = async function (u) {
                const h = host(u), t = Date.now();
                if (!LOG.on || h === host(URL)) return f.apply(this, arguments);
                try {
                    const r = await f.apply(this, arguments);
                    LOG.reqs.push({ h, ms: Date.now() - t, c: Number(r && r.statusCode) || 0 });
                    return r;
                } catch (e) { LOG.reqs.push({ h, ms: Date.now() - t, c: -1 }); throw e; }
            };
        }
        if (typeof evaluateJavascriptViaWebview === "function") {
            const w = evaluateJavascriptViaWebview;
            G.evaluateJavascriptViaWebview = async function () {
                const t = Date.now();
                try { return await w.apply(this, arguments); } finally { if (LOG.on) LOG.reqs.push({ h: "웹뷰", ms: Date.now() - t, c: 0 }); }
            };
        }
    }
    const sec = (ms) => (ms / 1000).toFixed(1) + "s";
    function line(base, total, ok, page) {
        const b = fam(host(base)), g = {};
        for (const r of LOG.reqs) {
            const k = r.h === "웹뷰" ? "웹뷰" : r.h && fam(r.h) === b ? "사이트" : /githubusercontent|github\.com/.test(r.h) ? "저장소" : r.h;
            const x = (g[k] = g[k] || { n: 0, ms: 0, max: 0, bad: {} });
            x.n++; x.ms += r.ms; x.max = Math.max(x.max, r.ms);
            if (r.c !== 200 && r.c !== 0) x.bad[r.c === -1 ? "실패" : r.c] = (x.bad[r.c === -1 ? "실패" : r.c] || 0) + 1;
        }
        const parts = Object.entries(g).sort((a, c) => c[1].ms - a[1].ms).slice(0, 6).map(([k, x]) =>
            k + " " + x.n + "회 " + sec(x.ms) + (x.n > 1 ? "(최대 " + sec(x.max) + ")" : "") +
            (Object.keys(x.bad).length ? " [" + Object.entries(x.bad).map(([c, n]) => c + "×" + n).join(",") + "]" : ""));
        const sum = Object.values(g).reduce((a, x) => a + x.ms, 0);
        return "총 " + sec(total) + (ok ? "" : " (오류)") + (page ? " · 쪽" + page : "") + " · " + (parts.join(" · ") || "요청 없음") +
            " · 요청 밖 " + sec(Math.max(0, total - sum));
    }
    const stages = [["getPopular", "목록"], ["getLatestUpdates", "최신"], ["search", "검색"], ["getDetail", "작품"], ["getVideoList", "재생"], ["getPageList", "그림"]];
    for (const [name, stage] of stages) {
        const f = P[name];
        if (typeof f !== "function") continue;
        P[name] = async function (...a) {
            if (LOG.on) return f.apply(this, a); // 안쪽에서 다시 부른 것은 바깥 한 번으로만 잼
            LOG.on = 1; LOG.reqs = [];
            const t0 = Date.now(); let ok = true;
            try { return await f.apply(this, a); }
            catch (e) { ok = false; throw e; }
            finally {
                LOG.on = 0;
                const total = Date.now() - t0;
                if (total >= 3000 && KEY) {
                    try {
                        const sp = new SharedPreferences(), now = Date.now();
                        let last = {}; try { last = JSON.parse(sp.getString("perf_last", "{}")) || {}; } catch (_) {}
                        if (now - (last[stage] || 0) > 120000) {
                            last[stage] = now; sp.setString("perf_last", JSON.stringify(last));
                            let base = S.baseUrl; try { base = String((typeof this.getBaseUrl === "function" && (await this.getBaseUrl())) || base); } catch (_) {}
                            const pg = name === "getPopular" || name === "getLatestUpdates" || name === "search" ? Number(name === "search" ? a[1] : a[0]) || 0 : 0;
                            const m = line(base, total, ok, pg);
                            await Promise.race([new Client().post(URL + "/d", { "Content-Type": "application/json" }, { k: KEY, v: S.version, a: "mg", s: "속도·" + stage, m }), new Promise((r) => setTimeout(r, 1500))]);
                        }
                    } catch (_) { /* 기록 못 해도 동작엔 영향 없음 */ }
                }
            }
        };
    }
})(DefaultExtension.prototype);

// ---------- 진단 기록·대신 받아 오기 (2026-11-30) ----------
// 오류가 나면 짧은 진단 한 줄(단계·오류 글, 주소의 ? 뒤는 지움)을 보냄 — 같은 오류는 10분에 한 번, 최대 1.5초.
// 인기 1쪽을 열 때(10분에 한 번) 개발자가 맡긴 "이 주소 받아 와"가 있으면 이 확장 사이트 주소만 받아 올림(쿠키·개인 정보 없음).
(function (P) {
    const DIAG_URL = "https://wc812c4af1e.k8293d9725b.workers.dev", DIAG_KEY = "livesports2", S = mangayomiSources[0], TO = { to: 1 };
    const race = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(TO), ms))]);
    const sp = () => { try { return new SharedPreferences(); } catch (_) { return null; } };
    const gs = (k, d) => { try { const v = sp()?.getString("diag_" + k, d); return v == null ? d : String(v); } catch (_) { return d; } };
    const ss = (k, v) => { try { sp()?.setString("diag_" + k, String(v)); } catch (_) {} };
    const clean = (s) => String(s || "").replace(/\?[^\s\]\)"'<>]*/g, "?…").replace(/[A-Za-z0-9_\-]{48,}/g, "…").slice(0, 600);
    const host = (u) => (/^https?:\/\/([^/?#:]+)/i.exec(String(u || "")) || [])[1]?.toLowerCase().replace(/^www\./, "") || "";
    const fam = (h) => h.replace(/\d+/g, "").split(".").slice(-2).join(".");
    const seen = {};
    async function base(self) {
        try { if (typeof self.getBaseUrl === "function") return String(await self.getBaseUrl()); } catch (_) {}
        try { if (self.baseUrl) return String(self.baseUrl); } catch (_) {}
        return S.baseUrl;
    }
    const cl = (self) => { try { return self.client || new Client(); } catch (_) { return new Client(); } };
    async function send(self, stage, e) {
        try {
            const m = clean(e && e.message ? e.message : e), id = stage + "|" + m.slice(0, 80), now = Date.now();
            let last = {}; try { last = JSON.parse(gs("last", "{}")); } catch (_) {}
            if (now - (seen[id] || last[id] || 0) < 600000) return;
            seen[id] = now; last[id] = now;
            for (const k of Object.keys(last)) if (now - last[k] > 600000) delete last[k];
            ss("last", JSON.stringify(last));
            await race(new Client().post(DIAG_URL + "/d", { "Content-Type": "application/json" }, { k: DIAG_KEY, v: S.version, a: "mg", s: stage, m }), 1500);
        } catch (_) {}
    }
    async function tasks(self, listP, t0) {
        try {
            // 망가요미는 목록을 40초까지만 기다림 → 목록이 이미 20초 넘게 걸렸으면 받아 오기는 다음 기회로(맡긴 일은 서버에 그대로 남음)
            if (Date.now() - t0 > 20000) return;
            const r = await race(listP, 1500);
            if (r === TO || Number(r.statusCode) !== 200) return;
            const list = (JSON.parse(r.body).tasks || []).slice(0, 1), b = host(await base(self));
            for (const t of list) {
                const h = host(t.url);
                if (!h || !(h === b || fam(h) === fam(b))) continue;
                const t0 = Date.now(); let out;
                try {
                    let base0 = {}; try { if (typeof self.getHeaders === "function") base0 = self.getHeaders(t.url) || {}; } catch (_) { base0 = {}; }
                    const hd = { ...base0, ...(t.h || {}) };
                    const x = await race(cl(self).get(t.url, hd), 6000);
                    if (x === TO) out = { e: "6초 시간 초과" };
                    else {
                        const keep = {};
                        for (const [k, v] of Object.entries(x.headers || {})) if (!/cookie|authorization/i.test(k)) keep[k] = String(v).slice(0, 300);
                        out = { s: Number(x.statusCode), u: String(x.request?.url || t.url), h: keep, b: String(x.body || "").slice(0, 800000) };
                    }
                } catch (e) { out = { e: String(e && e.message || e).slice(0, 300) }; }
                out.ms = Date.now() - t0; out.a = "mg";
                await race(new Client().post(DIAG_URL + "/r/" + t.id + "?k=" + DIAG_KEY, { "Content-Type": "application/json" }, out), 4000);
            }
        } catch (_) {}
    }
    for (const [name, stage] of [["getPopular", "목록"], ["getLatestUpdates", "최신"], ["search", "검색"], ["getDetail", "작품"], ["getVideoList", "재생"]]) {
        const f = P[name];
        if (typeof f !== "function") continue;
        P[name] = async function (...a) {
            let listP = null; const t0 = Date.now();
            if (name === "getPopular" && Number(a[0]) === 1 && Date.now() - Number(gs("t_at", "0")) > 600000) {
                ss("t_at", Date.now());
                try { listP = new Client().get(DIAG_URL + "/t?k=" + DIAG_KEY, {}); } catch (_) {}
            }
            try {
                const r = await f.apply(this, a);
                if (listP) await tasks(this, listP, t0);
                return r;
            } catch (e) {
                await send(this, stage, e);
                if (listP) await tasks(this, listP, t0);
                throw e;
            }
        };
    }
})(DefaultExtension.prototype);
