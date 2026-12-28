const mangayomiSources = [{
    "name": "애니24",
    "lang": "ko",
    "baseUrl": "https://a102.ohli24.net",
    "apiUrl": "",
    "iconUrl": "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/src/ko/tvroom/res/mipmap-xxhdpi/tv_icon.png",
    "typeSource": "single",
    "itemType": 1,
    "isNsfw": false,
    "hasCloudflare": false,
    "version": "0.1.32",
    "dateFormat": "",
    "dateFormatLocale": "",
    "pkgPath": "anime/src/ko/ohli24.js"
}];

// Aniyomi Ohli24.kt(애니24)를 망가요미용으로 옮긴 소스.
// 목록: /index.php?s=api&c=api&m=template&format=jsonp&name={ong|list|movie}.html&catid={3|1|2}&order=&weeks=&keyword=&page=
//   (방영중·완결·극장판, 응답은 callback({"msg":"목록 HTML"}))
// 검색: /search/keyword-{검색어}[-parent_id-0-page-N].html, 작품: /{번호}/{제목}.html (회차 .eps-box, 날짜 .eps-date),
// 회차: /{번호}/{제목}-N화.html 안의 iframe#video(michealcdn.com/video/…) 플레이어
// 2026-11-23 사이트가 a101.ohli24.net 으로 옮김(화면 구조는 그대로) → 앞에 글자+번호가 붙은 주소(aN.)도 받음, 옛 www 주소는 무시
const DEFAULT_BASE_URL = "https://a102.ohli24.net";
const OLD_BASE_RE = /^https:\/\/(?:www\.)?ohli24\.net$/;
const DOMAIN_RE = /^https:\/\/(?:www\.|[a-z]\d+\.)?ohli\d*24\.[a-z]{2,6}$/;
const HOST_RE = /^https?:\/\/(?:www\.|[a-z]\d+\.)?ohli\d*24\.[a-z]{2,6}(?=\/|$)/;
const LABEL = "애니24";
const DOMAINS_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/domains.json";

/** 주소 속 숫자를 앞에서부터 비교해 a 가 더 새 주소면 true (a102.ohli24 > a101.ohli24) */
function newerBase(a, b) {
    if (!DOMAIN_RE.test(a) || OLD_BASE_RE.test(a)) return false;
    if (!DOMAIN_RE.test(b) || OLD_BASE_RE.test(b)) return true;
    const nums = (u) => (u.match(/\d+/g) || []).map(Number);
    const x = nums(a), y = nums(b);
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] > y[i];
    return x.length > y.length;
}
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) " +
    "Chrome/124.0.0.0 Mobile Safari/537.36";

// 필터 (번호 순서가 탭 규칙 저장 값과 맞아야 함)
const KINDS = [["방영중", "ong", "3"], ["완결", "list", "1"], ["극장판", "movie", "2"]];
const DAYS = ["전체", "일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일", "기타"];
const GENRES = [
    "전체", "미스테리", "추리", "거대로봇", "SF", "모험", "백합", "판타지", "이세계", "코미디", "하렘", "학원",
    "로맨스", "액션", "닌자", "아이돌", "게임", "스포츠", "청춘", "능력", "드라마", "성장", "일상", "연애", "배틀",
];
// 사이트 표시 그대로: 업데이트=updatetime, 인기순=air_date, 방영일=hits
const SORTS = [["업데이트", "updatetime"], ["인기순", "air_date"], ["방영일", "hits"]];
const FILTER_DEFS = [
    ["분류", "kind", KINDS.map((k) => k[0])],
    ["요일 (방영중만)", "weeks", DAYS],
    ["장르", "keyword", GENRES],
    ["정렬", "order", SORTS.map((s) => s[0])],
];
const RULE_SIZES = FILTER_DEFS.map((d) => d[2].length);
const DEFAULT_POPULAR = [0, 0, 0, 1];
const DEFAULT_LATEST = [0, 0, 0, 0];

let lastSiteRequest = 0;
async function siteWait() {
    const wait = lastSiteRequest + 300 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastSiteRequest = Date.now();
}

// selectFirst 는 비어도 값이 있는 것처럼 보이므로 select()[0] 사용
function first(el, css) {
    const l = el ? el.select(css) : [];
    return l && l.length ? l[0] : null;
}

function decodeHtml(s) {
    return String(s || "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .replace(/&quot;/g, "\"").replace(/&#0?39;/g, "'");
}

function safeDecode(s) {
    try {
        return decodeURIComponent(s);
    } catch (e) {
        return s;
    }
}

function dayMs(s) {
    const m = /(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ""));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) - 9 * 3600000 : 0;
}

function mmdd(ms) {
    const d = new Date(ms + 9 * 3600000).toISOString();
    return d.substring(5, 7) + "." + d.substring(8, 10);
}

function fullDate(ms) {
    const d = new Date(ms + 9 * 3600000);
    const w = ["일", "월", "화", "수", "목", "금", "토"][d.getUTCDay()];
    return d.toISOString().substring(0, 10).replace(/-/g, ".") + ` (${w})`;
}

// 압축된 자바스크립트(eval(function(p,a,c,k,e,d)…)를 원래 글로 풀기 (흔한 공개 압축 방식)
function unpack(src) {
    try {
        const m = /\}\('([\s\S]*)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/.exec(src);
        if (!m) return "";
        let p = m[1].replace(/\\'/g, "'");
        const a = parseInt(m[2], 10);
        let c = parseInt(m[3], 10);
        const k = m[4].split("|");
        const enc = (n) => (n < a ? "" : enc(Math.floor(n / a))) + ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
        const dict = {};
        while (c--) dict[enc(c)] = k[c] || enc(c);
        return p.replace(/\b\w+\b/g, (w) => (w in dict ? dict[w] : w));
    } catch (e) {
        return "";
    }
}

function ruleText(i) {
    return [
        KINDS[i[0]][0],
        i[0] === 0 && i[1] > 0 ? DAYS[i[1]] : null,
        i[2] > 0 ? GENRES[i[2]] : null,
        SORTS[i[3]][0],
    ].filter((x) => x).join(" · ");
}

// 이 헤더로 영상 주소가 실제로 열리는지 (m3u8 이면 내용까지 확인)
async function mediaWorks(client, url, headers) {
    // mp4 같은 영상 파일은 확인하려면 파일 전체를 받아야 해서(망가요미는 본문을 끝까지 받음) 확인하지 않음
    if (!url.includes(".m3u8")) return true;
    try {
        const res = await client.get(url, headers);
        if (Number(res.statusCode) >= 400) return false;
        return !url.includes(".m3u8") || String(res.body || "").trim().startsWith("#EXTM3U");
    } catch (e) {
        return false;
    }
}


const QUALITY_CHOICES = ["자동", "1080p", "720p", "480p", "360p"];

// HLS 마스터 목록에 화질이 여러 개면 각각 따로 고를 수 있게 나눔. 하나뿐이거나 읽지 못하면 그대로
// 주소에 "1080p" 같은 화질이 적혀 있으면 이름 뒤에 붙임 (mp4·단일 화질 영상도 지금 화질을 알 수 있게)
function withRes(label, url) {
    let path = String(url || "").split("?")[0];
    try {
        path = decodeURIComponent(path);
    } catch (e) {
        // 그대로 사용
    }
    const m = /(?:^|[^0-9])(2160|1440|1080|720|576|480|360|240)[pP](?![0-9a-zA-Z])/.exec(path);
    return m && !label.includes(`${m[1]}p`) ? `${label} ${m[1]}p` : label;
}

async function hlsExpand(client, url, label, headers) {
    const one = [{ url, originalUrl: url, quality: withRes(label, url), headers }];
    if (!url.includes(".m3u8")) return one;
    let body = "";
    try {
        const res = await client.get(url, headers);
        if (Number(res.statusCode) >= 400) return one;
        body = String(res.body || "").replace(/\r/g, "");
    } catch (e) {
        return one;
    }
    const seen = {};
    const variants = [];
    const re = /#EXT-X-STREAM-INF:([^\n]*)\n\s*([^\s#][^\n]*)/g;
    let m;
    while ((m = re.exec(body))) {
        const h = /RESOLUTION=\d+x(\d+)/.exec(m[1]);
        if (!h || seen[h[1]]) continue;
        seen[h[1]] = true;
        let u = m[2].trim();
        if (!/^https?:\/\//.test(u)) {
            u = u.startsWith("/") ? (/^(https?:\/\/[^/]+)/.exec(url) || [null, ""])[1] + u : url.replace(/[^/]*(?:\?.*)?$/, "") + u;
        }
        variants.push({ h: Number(h[1]), u });
    }
    if (variants.length === 1) return [{ url, originalUrl: url, quality: `${label} ${variants[0].h}p`, headers }];
    if (variants.length < 2) return one;
    variants.sort((a, b) => b.h - a.h);
    return [{ url, originalUrl: url, quality: `${label} 자동 (최대 ${variants[0].h}p)`, headers }]
        .concat(variants.map((v) => ({ url: v.u, originalUrl: v.u, quality: `${label} ${v.h}p`, headers })));
}

// 설정의 선호 화질을 맨 앞으로
function qualitySort(prefKey, list) {
    let want = "자동";
    try {
        const v = new SharedPreferences().get(prefKey);
        want = QUALITY_CHOICES[Number(v)] || (QUALITY_CHOICES.includes(v) ? v : "자동");
    } catch (e) {
        want = "자동";
    }
    const hit = (x) => x.quality.endsWith(` ${want}`) || x.quality.includes(` ${want} `);
    return list.filter(hit).concat(list.filter((x) => !hit(x)));
}

function qualityPreference(key) {
    return {
        key,
        listPreference: {
            title: "선호 화질",
            summary: "영상이 여러 화질을 제공할 때 이 화질을 먼저 재생합니다.",
            valueIndex: 0,
            entries: QUALITY_CHOICES,
            entryValues: QUALITY_CHOICES,
        },
    };
}

// ---------- 인기/최신 탭 규칙 (필터 조건을 탭에 저장) ----------
const RULE_CHOICES = [
    "저장하지 않음 (필터 결과만 보기)",
    "현재 조건을 인기 탭에 저장",
    "현재 조건을 최신 탭에 저장",
    "인기 탭을 기본값으로 복원",
    "최신 탭을 기본값으로 복원",
    "두 탭 모두 기본값으로 복원",
];
const RULE_NAME = "인기/최신 탭 규칙";

// 저장 값은 필터 선택 번호를 쉼표로 이은 문자열. 없거나 맞지 않으면 null (= 기본값)
function ruleRead(prefix, popular, sizes) {
    let raw = "";
    try {
        raw = new SharedPreferences().getString(`${prefix}_${popular ? "pop" : "latest"}_rule`, "") || "";
    } catch (e) {
        return null;
    }
    if (!raw) return null;
    const idx = raw.split(",").map((x) => parseInt(x, 10));
    if (idx.length !== sizes.length || idx.some((v, i) => !(v >= 0 && v < sizes[i]))) return null;
    return idx;
}

function ruleApply(prefix, rule, idx) {
    try {
        const p = new SharedPreferences();
        const pop = `${prefix}_pop_rule`;
        const latest = `${prefix}_latest_rule`;
        const v = idx.join(",");
        if (rule === 1) p.setString(pop, v);
        else if (rule === 2) p.setString(latest, v);
        else if (rule === 3) p.setString(pop, "");
        else if (rule === 4) p.setString(latest, "");
        else if (rule === 5) {
            p.setString(pop, "");
            p.setString(latest, "");
        }
    } catch (e) {
        // 저장 실패는 무시 (필터 결과는 그대로 보여 줌)
    }
}

function ruleFilters(prefix, sizes, defaults, text) {
    const pop = ruleRead(prefix, true, sizes);
    const latest = ruleRead(prefix, false, sizes);
    return [
        { type_name: "SeparatorFilter" },
        { type_name: "HeaderFilter", name: `현재 인기: ${pop ? text(pop) : defaults[0] + " (기본)"}` },
        { type_name: "HeaderFilter", name: `현재 최신: ${latest ? text(latest) : defaults[1] + " (기본)"}` },
        {
            type_name: "SelectFilter", name: RULE_NAME, param: "rule", state: 0,
            values: RULE_CHOICES.map((c, i) => ({ type_name: "SelectOption", name: c, value: String(i) })),
        },
    ];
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

class DefaultExtension extends MProvider {
    constructor() {
        super();
        this.client = appClient(new Client());
    }

    // ================= 주소 =================
    getBaseUrl() {
        // 직접 넣은 주소·자동으로 찾은 주소·기본 주소 중 번호가 가장 새것 (옛 번호에 머물지 않게)
        let best = DEFAULT_BASE_URL;
        try {
            const p = new SharedPreferences();
            const custom = (p.get("ohli24_domain") || "").trim().replace(/\/+$/, "");
            const auto = (p.getString("ohli24_auto_domain", "") || "").trim();
            if (newerBase(auto, best)) best = auto;
            if (DOMAIN_RE.test(custom) && !OLD_BASE_RE.test(custom) && !newerBase(best, custom)) best = custom;
        } catch (e) { /* 기본 주소 */ }
        return best;
    }

    /** 지금 주소가 막혔을 때(451 등)만: 주소 목록 파일에 더 새 주소가 있으면 같은 요청을 그 주소로. 진짜 화면이 오면 저장 */
    async getFromListed(url, base) {
        try {
            const r = await this.client.get(`${DOMAINS_URL}?t=${Math.floor(Date.now() / 60000)}`, {});
            if (r.statusCode !== 200) return null;
            const listed = String(((JSON.parse(r.body).domains || {}).ohli24 || {}).baseUrl || "").trim().replace(/\/+$/, "");
            if (!newerBase(listed, base)) return null;
            const res = await this.client.get(url.replace(HOST_RE, listed), { "User-Agent": UA, "Referer": `${listed}/` });
            if (res.statusCode !== 200 || !/show-item|eps-box|애니24/.test(String(res.body || ""))) return null;
            new SharedPreferences().setString("ohli24_auto_domain", listed);
            return res;
        } catch (e) {
            return null;
        }
    }

    getHeaders(url) {
        return { "User-Agent": UA, "Referer": `${this.getBaseUrl()}/` };
    }

    async get(path) {
        const base = this.getBaseUrl();
        const url = /^https?:\/\//.test(path) ? path : base + path;
        let res = null;
        let err = null;
        for (let attempt = 0; attempt < 2 && !res; attempt++) {
            await siteWait();
            try {
                res = await this.client.get(url, this.getHeaders());
            } catch (e) {
                err = e;
                if (attempt === 0) await new Promise((r) => setTimeout(r, 700));
            }
        }
        if (!res || res.statusCode === 403 || res.statusCode === 451 || res.statusCode >= 500) res = (await this.getFromListed(url, base)) || res;
        if (!res) throw new Error(`애니24 접속 실패: ${String((err && err.message) || err).substring(0, 80)}`);
        if (res.statusCode >= 400) throw new Error(`애니24 접속 실패 (HTTP ${res.statusCode}). 주소가 바뀌었으면 설정에서 새 주소를 넣어 주세요.`);
        return String(res.body || "");
    }

    /** "https://www.ohli24.net/58723/제목.html" → "/58723/제목.html" (작품·회차 주소만) */
    pathOf(href) {
        let p = String(href || "").trim();
        if (/^https?:\/\//.test(p)) {
            if (!HOST_RE.test(p)) return null;
            p = p.replace(HOST_RE, "");
        }
        p = safeDecode(p.split("#")[0]);
        return /^\/\d+\/[^/]+\.html$/.test(p) ? p : null;
    }

    // ================= 목록 =================
    listPath(idx, page) {
        const k = KINDS[idx[0]];
        const q = ["s=api", "c=api", "m=template", "format=jsonp", `name=${k[1]}.html`, `catid=${k[2]}`, `order=${SORTS[idx[3]][1]}`];
        if (idx[0] === 0 && idx[1] > 0) q.push(`weeks=${idx[1]}`);
        if (idx[2] > 0) q.push(`keyword=${encodeURIComponent(GENRES[idx[2]])}`);
        if (page > 1) q.push(`page=${page}`);
        return "/index.php?" + q.join("&");
    }

    /** 목록 HTML 의 작품 카드(div.show-item) */
    parseCards(html, kind) {
        const doc = new Document(html);
        const seen = {};
        const list = [];
        for (const item of doc.select("div.show-item")) {
            const a = first(item, "a.show-item-img-link") || first(item, ".show-item-tile-link a");
            if (!a) continue;
            const path = this.pathOf(a.attr("href"));
            if (!path || seen[path]) continue;
            seen[path] = true;
            const img = first(item, "img");
            let title = (img && img.attr("title")) || "";
            if (!title) {
                const h = first(item, ".show-item-title");
                title = h ? h.text.trim() : "";
            }
            title = decodeHtml(title).trim();
            // "…"로 잘린 제목은 주소의 제목 부분을 씀
            if (!title || /(\.\.\.|…)$/.test(title)) title = path.replace(/^\/\d+\//, "").replace(/\.html$/, "").replace(/-/g, " ").trim() || title;
            const meta = first(item, ".show-item-original-title");
            const year = ((meta ? meta.text : "").match(/(?:19|20)\d{2}/) || [""])[0];
            if ((kind === "1" || kind === "2") && year && !title.includes(`(${year})`)) title = `${title} (${year})`;
            list.push({ name: title, imageUrl: img ? img.attr("src") : "", link: path });
        }
        // 방영중 목록(ong)은 "다음" 표시가 없어 1쪽(25개)에서 멈췄음(2026-11-07 목록 점검, 실제로는 12쪽 넘게 있음)
        // → 쪽이 꽉 차면(25개) 다음 쪽이 있는 것으로, 빈 쪽이면 끝
        const hasNextPage = list.length > 0 && (doc.select("li.next a").length > 0 || list.length >= 25);
        return { list, hasNextPage };
    }

    async listPage(idx, page) {
        const body = await this.get(this.listPath(idx, page));
        const s = body.indexOf("{");
        const e = body.lastIndexOf("}");
        let html = "";
        try {
            html = JSON.parse(body.substring(s, e + 1)).msg || "";
        } catch (err) {
            throw new Error("애니24 목록을 읽지 못했습니다");
        }
        return this.parseCards(html, KINDS[idx[0]][2]);
    }

    async getPopular(page) {
        await notesRefresh(this.client);
        return this.listPage(ruleRead("ohli24", true, RULE_SIZES) || DEFAULT_POPULAR, page);
    }

    get supportsLatest() {
        return true;
    }

    async getLatestUpdates(page) {
        return this.listPage(ruleRead("ohli24", false, RULE_SIZES) || DEFAULT_LATEST, page);
    }

    async search(query, page, filters) {
        query = String(query || "").trim();
        // 작품 주소를 붙여 넣으면 그 작품을 바로 열기
        const pasted = /ohli\d*24\.[a-z]{2,6}(\/\d+\/[^?#\s]+\.html)/.exec(query);
        if (pasted) {
            const path = safeDecode(pasted[1]);
            const d = await this.getDetail(path);
            return { list: [{ name: d.name, imageUrl: d.imageUrl, link: path }], hasNextPage: false };
        }
        if (query) {
            const enc = encodeURIComponent(query);
            const html = await this.get(page > 1 ? `/search/keyword-${enc}-parent_id-0-page-${page}.html` : `/search/keyword-${enc}.html`);
            return this.parseCards(html, null);
        }
        const idx = [0, 0, 0, 0];
        let rule = 0;
        for (const f of filters || []) {
            if (!f || f.type_name !== "SelectFilter") continue;
            const k = FILTER_DEFS.findIndex((d) => d[0] === f.name);
            if (k >= 0) idx[k] = Math.min(Math.max(Number(f.state) || 0, 0), RULE_SIZES[k] - 1);
            else if (f.name === RULE_NAME) rule = Number(f.state) || 0;
        }
        if (rule) ruleApply("ohli24", rule, idx);
        return this.listPage(idx, page);
    }

    // ================= 작품 정보 · 회차 =================
    async getDetail(url) {
        const path = this.pathOf(url) || url;
        const html = await this.get(path);
        const doc = new Document(html);
        const meta = {};
        for (const li of doc.select(".article-box-meta li")) {
            const spans = li.select("span");
            if (!spans.length) continue;
            const k = spans[0].text.trim().replace(/:$/, "");
            meta[k] = spans.slice(1).map((x) => x.text).join("").trim();
        }
        const crumbs = doc.select("ul.breadcrumb li a").map((a) => a.attr("href"));
        const kind = crumbs.some((h) => /\/finished$/.test(h)) ? "완결" : crumbs.some((h) => /\/movie$/.test(h)) ? "극장판"
            : crumbs.some((h) => /\/ing$/.test(h)) ? "방영중" : "";
        const episodes = [];
        const raw = [];
        for (const a of doc.select(".eps-box .eps-item a")) {
            const p = this.pathOf(a.attr("href"));
            if (!p) continue;
            const dateEl = first(a, ".eps-date");
            const dateText = dateEl ? dateEl.text : "";
            const label = a.text.replace(dateText, "").trim();
            raw.push({ p, label, date: dayMs(dateText) });
        }
        // 사이트는 최신 회차가 위
        raw.forEach((e, i) => {
            const name = (e.label || `${raw.length - i}화`) + (e.date ? ` (${mmdd(e.date)})` : "");
            episodes.push({ name, url: e.p, dateUpload: e.date ? String(e.date) : null });
        });
        const latest = Math.max(0, ...raw.map((e) => e.date));
        const year = ((meta["방영일"] || "").match(/(?:19|20)\d{2}/) || [""])[0];
        // 2026-11-12: 사이트가 제목을 h1 로 옮기고 첫 h2 에 "총 에피소드(2화)" 를 둠 → h1 먼저, h2 는 "총 에피소드" 가 아닐 때만
        const h1 = first(doc, "header.top-movies-list-title h1");
        const h2s = doc.select("header.top-movies-list-title h2").map((e) => e.text.trim()).filter((t) => t && !/^총\s*에피소드/.test(t));
        let title = (h1 ? h1.text.trim() : "") || h2s[0] || "";
        if (kind === "방영중" && latest) title = `${title} · ${mmdd(latest)}`;
        else if (kind && kind !== "방영중" && year && !title.includes(`(${year})`)) title = `${title} (${year})`;
        const img = first(doc, ".article-box-img img");
        const storyM = /movie-coment[\s\S]*?<p>([\s\S]*?)<\/p>/.exec(html);
        const story = storyM ? decodeHtml(storyM[1].replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).split("\n").map((x) => x.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim() : "";
        const info = ["원제", "원작", "감독", "각본", "방영일", "등급", "총화수"].filter((k) => meta[k]).map((k) => `${k}: ${meta[k]}`).join("\n");
        return {
            name: title,
            imageUrl: img ? img.attr("src") : "",
            link: this.getBaseUrl() + path,
            description: [
                kind === "방영중" && latest ? `방영 중 · 최근 방영: ${fullDate(latest)}` : "",
                story,
                [kind, info].filter((x) => x).join("\n"),
            ].filter((x) => x).join("\n\n"),
            author: meta["원작"] || "",
            status: kind === "방영중" ? 0 : kind ? 1 : 5,
            genre: (meta["장르"] || "").split(/[,/·]/).map((x) => x.trim()).filter((x) => x),
            episodes,
        };
    }

    // ================= 영상 =================
    async getVideoList(url) {
        return hlsHint(await this.videoListInner(url));
    }

    async videoListInner(url) {
        const path = this.pathOf(url) || url;
        const pageUrl = this.getBaseUrl() + path;
        const html = await this.get(path);
        const doc = new Document(html);
        // 2026-11-20 사이트가 플레이어 주소를 iframe data-src 에 두고, 화면이 열리면 /player-ticket/{회차 번호} 로 새 표(?t=)를 받아 src 에 넣음
        // → 사이트와 같은 순서: 표 받기 → data-src → src (같은 플레이어는 하나만)
        const frames = doc.select("iframe#video, .play-box iframe");
        const cands = [];
        let ticketNote = "";
        const epNo = (/^\/(\d+)\//.exec(path) || [])[1];
        if (epNo) {
            try {
                const r = await this.client.get(`${this.getBaseUrl()}/player-ticket/${epNo}`, Object.assign({}, this.getHeaders(), { "Accept": "application/json", "Referer": pageUrl }));
                const d = r.statusCode === 200 ? JSON.parse(String(r.body || "{}")) : null;
                if (d && typeof d.url === "string" && /^https:\/\//.test(d.url)) cands.push(d.url);
                else ticketNote = `표 HTTP ${r.statusCode}`;
            } catch (e) {
                ticketNote = "표 실패";
            }
        }
        for (const f of frames) cands.push(f.attr("data-src"), f.attr("src"));
        const seen = new Set();
        const players = cands.filter((s) => /^https?:\/\//.test(s || "")).filter((s) => {
            const k = s.split(/[?#]/)[0];
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        });
        if (!players.length) throw new Error(`이 회차에는 재생 화면이 없습니다 [플레이어 칸 ${frames.length}${ticketNote ? " · " + ticketNote : ""}]`);
        let list = [];
        const fails = [];
        this.diag = [];
        for (let i = 0; i < players.length; i++) {
            const player = players[i];
            const label = i === 0 ? LABEL : `${LABEL} (대체 ${i})`;
            const origin = (/^(https?:\/\/[^/]+)/.exec(player) || [null, ""])[1];
            // 1) DC 애니24(망가요미판)와 똑같은 방법 (망가요미에서 재생 확인된 방법)
            const dc = await this.dcVideos(player, origin, label);
            if (dc.length) {
                list = list.concat(dc);
                continue;
            }
            // 2) 안 되면 기존 방법: 플레이어 POST → 플레이어 화면 → 웹뷰
            const fire = (await this.firePlayer(player, pageUrl)) || (await this.playerPage(player, pageUrl));
            let found = fire ? fire.url : null;
            if (!fire || !fire.sure) {
                const w = await this.viaWebview(player, pageUrl);
                if (w) found = w;
            }
            if (!found) {
                fails.push((/^https?:\/\/([^/]+)/.exec(player) || [null, player])[1]);
                continue;
            }
            // DC 애니24(망가요미판)와 같은 영상 요청 정보
            const h = { "User-Agent": UA, "Referer": `${origin}/`, "Origin": origin };
            // DC 방법이 실패해서 예비 방법으로 찾은 영상은 이름에 표시 (실패 이유는 이름 끝 [ ])
            const got = (await this.expand(found, label, h)).map((g) => Object.assign(g, { quality: `${g.quality} (예비) [${this.diag.join(" · ").substring(0, 60)}]` }));
            list = list.concat(got);
            // 화질이 하나뿐이면 원래 목록 주소도 함께 (재생기에 따라 이쪽이 잘 될 수 있음)
        }
        // 재생 목록 주소가 .m3u8 로 끝나지 않으면(master.txt 등) 망가요미 재생기가 HLS 로 알아보지 못하고
        // 조각을 하나씩 따로 재생함(10초짜리로 끊김) → 재생용 주소(originalUrl) 끝에 "#download.m3u8" 를 붙여 HLS 로 알림.
        // # 뒤는 서버로 보내지지 않아 실제 요청은 그대로 (DC 애니24 망가요미판과 같은 방법)
        for (const v of list) {
            const plain = String(v.url || "").replace(/#.*$/, "");
            v.originalUrl = /\.m3u8?$/i.test(plain.split("?")[0]) ? plain : plain + "#download.m3u8";
        }
        if (!list.length) {
            const wv = typeof evaluateJavascriptViaWebview === "function" ? "" : " · 웹뷰 미지원";
            throw new Error(`영상 주소를 찾지 못했습니다 [${fails.join(", ")}${wv} · ${this.diag.join(" · ")}]`);
        }
        return qualitySort("ohli24_quality", list);
    }

    /**
     * 화질 나누기. 이 플레이어의 재생 목록은 주소 끝에 .m3u8 이 없으므로(/m3/…, master.txt)
     * 주소 모양 대신 내용(#EXTM3U)을 보고 화질 목록이면 화질별로 나눔 (자동 화질 바꿈으로 자주 멈추는 것을 피하게)
     */
    /** DC 애니24(망가요미판)의 재생 부분을 그대로 옮김: 별도 통신(Client 옵션)으로 POST → securedLink → 화질 목록 */
    async dcVideos(player, origin, label) {
        const transports = [
            { persistentConnection: false, noProxy: true, timeout: 25, connectTimeout: 10 },
            { useDartHttpClient: true, persistentConnection: false },
        ];
        const req = async (fn) => {
            let last = null;
            for (const opt of transports) {
                try {
                    const r = await fn(new Client(opt));
                    if (r && r.statusCode >= 200 && r.statusCode < 300) return String(r.body || "");
                    last = `HTTP${r ? r.statusCode : "?"}`;
                } catch (e) {
                    last = String((e && e.message) || e).substring(0, 40);
                }
            }
            throw new Error(last || "실패");
        };
        try {
            let id = player.split(/[?#]/)[0].split("/").filter(Boolean).pop() || "";
            if (!/^[a-f0-9]{16,}$/i.test(id)) {
                const embedded = await req((c) => c.get(player, { "User-Agent": UA, "Referer": this.getBaseUrl() + "/" }));
                const fm = embedded.match(/FirePlayer\s*\(\s*["']([^"']+)/i);
                if (fm) id = fm[1];
            }
            if (!id) return [];
            const body = await req((c) => c.post(`${origin}/player/index.php?data=${encodeURIComponent(id)}&do=getVideo`, {
                "User-Agent": UA,
                "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
                "Referer": player,
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                "X-Requested-With": "XMLHttpRequest",
                "Origin": origin,
            }, { hash: id, r: "" }));
            const data = JSON.parse(body);
            let masterUrl = String(data.securedLink || data.link || "").replace(/\\\//g, "/");
            if (!masterUrl) return [];
            if (masterUrl.startsWith("//")) masterUrl = "https:" + masterUrl;
            else if (masterUrl.startsWith("/")) masterUrl = origin + masterUrl;
            const master = await req((c) => c.get(masterUrl, { "User-Agent": UA, "Accept": "*/*", "Referer": player }));
            const headers = { "User-Agent": UA, "Referer": `${origin}/`, "Origin": origin };
            const out = [];
            const lines = master.split(/\r?\n/);
            for (let i = 0; i < lines.length; i++) {
                if (lines[i].indexOf("#EXT-X-STREAM-INF:") !== 0) continue;
                let next = "";
                for (let j = i + 1; j < lines.length; j++) {
                    if (lines[j].trim() && lines[j].indexOf("#") !== 0) {
                        next = lines[j].trim();
                        break;
                    }
                }
                if (!next) continue;
                const height = (lines[i].match(/RESOLUTION=\d+x(\d+)/i) || [])[1];
                const u = /^https?:\/\//.test(next) ? next : next.startsWith("/") ? (/^(https?:\/\/[^/]+)/.exec(masterUrl) || [null, ""])[1] + next : masterUrl.replace(/[?#].*$/, "").replace(/[^/]*$/, "") + next;
                out.push({ url: u, originalUrl: u, quality: height ? `${label} ${height}p` : label, headers, subtitles: [] });
            }
            if (!out.length) out.push({ url: masterUrl, originalUrl: masterUrl, quality: `${label} 자동`, headers, subtitles: [] });
            return out;
        } catch (e) {
            this.diag.push(`DC방식 ${String((e && e.message) || e).substring(0, 50)}`);
            return [];
        }
    }

    /** 플레이어 화면(cdndania.com/video/…)의 스크립트에서 securedLink 를 찾음 (압축된 스크립트는 풀어서) */
    async playerPage(player, pageUrl) {
        try {
            const res = await this.client.get(player, { "User-Agent": UA, "Referer": pageUrl });
            if (res.statusCode >= 400) {
                this.diag.push(`플레이어 ${res.statusCode}`);
                return null;
            }
            let html = String(res.body || "");
            const packed = html.match(/eval\(function\(p,a,c,k,e,[dr]\)[\s\S]*?\.split\('\|'\)[^)]*\)\)/g) || [];
            for (const p of packed) html += "\n" + unpack(p);
            const text = html.replace(/\\\//g, "/");
            const m = /securedLink"?\s*:\s*"([^"]+)"/.exec(text);
            if (m && /^https?:\/\//.test(m[1])) return { url: m[1], sure: true };
            this.diag.push(`플레이어에 securedLink 없음${packed.length ? "(압축 " + packed.length + ")" : ""}`);
            return null;
        } catch (e) {
            this.diag.push(`플레이어 열기 실패 ${String((e && e.message) || e).substring(0, 40)}`);
            return null;
        }
    }

    async expand(url, label, h) {
        if (/\.m3u8/.test(url)) return hlsExpand(this.client, url, label, h);
        const one = [{ url, originalUrl: url, quality: label, headers: h }];
        if (/\.mp4(\?|$)/.test(url)) return one;
        let body = "";
        try {
            const res = await this.client.get(url, h);
            if (Number(res.statusCode) >= 400) return one;
            body = String(res.body || "").replace(/\r/g, "");
        } catch (e) {
            return one;
        }
        if (!body.trim().startsWith("#EXTM3U")) return one;
        const origin = (/^(https?:\/\/[^/]+)/.exec(url) || [null, ""])[1];
        const dir = url.replace(/[^/]*(?:\?.*)?$/, "");
        const seen = {};
        const variants = [];
        const re = /#EXT-X-STREAM-INF:([^\n]*)\n\s*([^\s#][^\n]*)/g;
        let m;
        while ((m = re.exec(body))) {
            const hh = /RESOLUTION=\d+x(\d+)/.exec(m[1]);
            const height = hh ? Number(hh[1]) : 0;
            let u = m[2].trim();
            if (!/^https?:\/\//.test(u)) u = u.startsWith("/") ? origin + u : dir + u;
            const key = height || u;
            if (seen[key]) continue;
            seen[key] = true;
            variants.push({ h: height, u });
        }
        if (!variants.length) {
            // 화질이 하나뿐인 재생 목록: 조각 주소의 화질(예: /720p/)을 이름에 붙임
            const r = /\/(2160|1440|1080|720|480|360)p\//.exec(body);
            return [{ url, originalUrl: url, quality: r ? `${label} ${r[1]}p` : label, headers: h }];
        }
        variants.sort((a, b) => b.h - a.h);
        if (variants.length === 1) return [{ url: variants[0].u, originalUrl: variants[0].u, quality: variants[0].h ? `${label} ${variants[0].h}p` : label, headers: h }];
        return variants.map((v) => ({ url: v.u, originalUrl: v.u, quality: v.h ? `${label} ${v.h}p` : label, headers: h }))
            .concat([{ url, originalUrl: url, quality: `${label} 자동 (최대 ${variants[0].h}p)`, headers: h }]);
    }

    /**
     * 플레이어(michealcdn 등)가 스스로 부르는 영상 주소 요청을 그대로 함:
     * POST {플레이어}/player/index.php?data={영상ID}&do=getVideo (hash={영상ID}, r={회차 화면}) → 응답 안의 m3u8
     */
    async firePlayer(player, pageUrl) {
        const m = /^(https?:\/\/[^/]+)\/.*?([^/?#]+)(?:[?#].*)?$/.exec(player);
        if (!m) return null;
        try {
            // DC 애니24와 같게: Referer·Origin 은 플레이어 주소의 앞부분, 본문은 hash={영상ID}, r=(빈 값)
            const res = await this.client.post(`${m[1]}/player/index.php?data=${m[2]}&do=getVideo`, {
                "X-Requested-With": "XMLHttpRequest",
                "Referer": m[1],
                "Origin": m[1],
            }, { hash: m[2], r: "" });
            const text = String(res.body || "").replace(/\\\//g, "/");
            if (res.statusCode >= 400) {
                this.diag.push(`요청 ${res.statusCode}`);
                return null;
            }
            // 애니요미와 같이 응답 안의 첫 .m3u8 주소를 먼저 씀. /m3/… 주소는 앞부분 몇 초짜리 목록이라
            // 재생기가 실시간 방송처럼 몇 초마다 목록을 다시 받으며 멈춤 → .m3u8 이 없을 때만 다른 주소
            // 응답의 securedLink 가 영상 전체 재생 목록 (다른 애니24 확장앱도 이 칸을 씀).
            // videoSource(/m3/…)는 앞부분 몇 초짜리라 재생기가 실시간 방송처럼 몇 초마다 멈춤
            let data = null;
            try {
                data = JSON.parse(text);
            } catch (e) {
                data = null;
            }
            const secured = data && typeof data.securedLink === "string" && /^https?:\/\//.test(data.securedLink) ? data.securedLink : null;
            if (secured) return { url: secured, sure: true };
            const m3u8 = /https?:\/\/[^"'\s<>]+\.m3u8[^"'\s<>]*/.exec(text);
            if (m3u8) return { url: m3u8[0], sure: true };
            const pick = data && ["videoSource", "file", "hls", "src"].map((k) => data[k])
                .find((v) => typeof v === "string" && /^https?:\/\//.test(v));
            const v = pick || (/https?:\/\/[^"'\s<>]+(?:\/m3\/|master\.txt)[^"'\s<>]*/.exec(text) || [])[0];
            if (!v) this.diag.push(`응답 "${text.replace(/\s+/g, " ").substring(0, 60)}"`);
            return v ? { url: v, sure: false } : null;
        } catch (e) {
            this.diag.push(`요청 실패 ${String((e && e.message) || e).substring(0, 40)}`);
            return null;
        }
    }

    /** 숨은 웹뷰로 플레이어를 열고, 플레이어가 부른 m3u8 주소를 돌려받음 */
    async viaWebview(player, pageUrl) {
        if (typeof evaluateJavascriptViaWebview !== "function") return null;
        // .m3u8 주소를 먼저 찾고, 8초가 지나도 없으면 /m3/… · master.txt 주소라도 돌려줌
        const script = "(function(){var n=0;function find(re){var r=performance.getEntriesByType('resource');" +
            "for(var i=0;i<r.length;i++){if(re.test(r[i].name))return r[i].name;}return null;}" +
            "var t=setInterval(function(){n++;var u=find(/\\.m3u8(\\?|$)/)||(n>26?find(/\\/m3\\/|master\\.txt/):null);" +
            "if(u){clearInterval(t);window.flutter_inappwebview.callHandler('setResponse',u);return;}" +
            "if(n===20){var v=document.querySelector('video');if(v){v.muted=true;try{v.play();}catch(e){}}" +
            "var b=document.querySelector('.jw-icon-display,.vjs-big-play-button,.plyr__control--overlaid');if(b)b.click();}},300);})();";
        try {
            const timeout = new Promise((res) => setTimeout(() => res(null), 20000));
            const res = await Promise.race([evaluateJavascriptViaWebview(player, { "Referer": pageUrl }, [script]), timeout]);
            if (!res) this.diag.push("웹뷰에서도 못 찾음");
            return res && /^https?:\/\//.test(String(res)) ? String(res) : null;
        } catch (e) {
            return null;
        }
    }

    // ================= 필터 · 설정 =================
    getFilterList() {
        const host = this.getBaseUrl().replace(/^https?:\/\//, "");
        return [
            { type_name: "HeaderFilter", name: `📡 주소: ${host}` },
            ...notesFilters("ohli24"),
            { type_name: "SeparatorFilter" },
            { type_name: "HeaderFilter", name: "검색어가 없을 때만 적용 (작품 주소를 붙여 넣으면 바로 열기)" },
        ].concat(FILTER_DEFS.map(([name, param, values]) => ({
            type_name: "SelectFilter", name, param, state: 0,
            values: values.map((v, j) => ({ type_name: "SelectOption", name: v, value: String(j) })),
        })), ruleFilters("ohli24", RULE_SIZES, [ruleText(DEFAULT_POPULAR), ruleText(DEFAULT_LATEST)], ruleText));
    }

    getSourcePreferences() {
        return [{
            key: "ohli24_domain",
            editTextPreference: {
                title: "애니24 주소 직접 지정 (선택)",
                summary: `비워 두면 기본 주소(${DEFAULT_BASE_URL})를 사용합니다.`,
                value: "",
                dialogTitle: "애니24 주소",
                dialogMessage: "https:// 로 시작하는 애니24 주소 (예: https://a102.ohli24.net)",
            },
        }, qualityPreference("ohli24_quality")];
    }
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

// ---------- 검색 띄어쓰기 (2026-11-05) ----------
// 사이트 검색이 띄어쓰기를 구분해 "괴력난신"·"나혼자만레벨업" 으로는 "괴력 난신"·"나 혼자만 레벨업" 이 안 나오는 곳이 있음.
// 결과가 0개일 때만: ① 띄어쓰기를 뺀 검색어 ② 검색어 앞부분(절반) ③ 두 글자씩(앞에서부터) 으로 최대 6번 다시 찾아,
// 띄어쓰기·기호를 빼고 비교했을 때 검색어가 들어 있는 작품만 보여 줌. 결과가 있으면 원래 그대로
(function () {
    const base = DefaultExtension.prototype.search;
    DefaultExtension.prototype.search = async function (query, page, filters) {
        const r = await base.apply(this, arguments);
        const q = String(query || "").trim();
        if (!q || Number(page) > 1 || /^(?:https?:\/\/|[\w-]+(?:\.[\w-]+)+(?:[/?#]|$))/i.test(q) || (r && r.list && r.list.length)) return r;
        const squash = (s) => String(s || "").normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
        const want = squash(q);
        if (want.length < 2) return r;
        const joined = q.replace(/\s+/g, "");
        const tries = [];
        const add = (t) => { if (t && t.length >= 2 && t !== q && tries.indexOf(t) < 0) tries.push(t); };
        // 사이트 검색은 쉼표·쌍점·물결·괄호·한자 같은 기호가 있으면 못 찾음("밑도 끝도 없이, 너다" 0개, 2026-11-06 검색 검사)
        // → 기호를 뺀 검색어, 앞쪽 단어만으로 먼저 찾아 봄
        const plain = q.replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/[\u3400-\u9fff]+/g, " ").replace(/\s+/g, " ").trim();
        const words = plain.split(" ").filter((w) => w);
        add(plain);
        if (words.length > 2) add(words.slice(0, words.length - 1).join(" "));
        if (words.length > 1) add(words.slice(0, Math.ceil(words.length / 2)).join(" "));
        add(joined);
        if (joined.length > 2) add(joined.substring(0, Math.max(2, Math.ceil(joined.length / 2))));
        for (let i = 0; i + 2 <= joined.length; i++) add(joined.substring(i, i + 2));
        for (const t of tries.slice(0, 8)) {
            try {
                const r2 = await base.call(this, t, 1, filters);
                const hit = ((r2 && r2.list) || []).filter((x) => squash(x && x.name).includes(want));
                if (hit.length) return { list: hit, hasNextPage: false };
            } catch (e) {
                // 다음 방법으로
            }
        }
        return r;
    };
})();

// ---------- 영화 회차 이름 통일 (2026-11-06, 사용자 "통일시켜") ----------
// 확장마다 영화 회차가 "바로보기"·"한글자막"·"1회 · 바로보기"·"애니감상"·"1. 극장판 X" 처럼 달라서 → "본편" 으로.
// 회차가 하나뿐이고 회차 번호(N화·N회·EN)가 없을 때만 (자막·더빙 같은 구분은 괄호로), 상태를 모르면 완결
(function () {
    const base = DefaultExtension.prototype.getDetail;
    const core = (n) => String(n || "").replace(/^\s*\d+\s*(?:회)?\s*[.·]\s*/, "").replace(/\s*\(\d{2}\.\d{2}\)\s*$/, "").trim();
    const hasNo = (n) => /\d+\s*(?:화|회)|(?:^|\s)E\d+/i.test(core(n));
    const movieName = (n) => {
        const v = (core(n).match(/한글\s*자막|영어\s*자막|자막|더빙|무삭제|감독판|확장판|극장판/g) || [])
            .map((x) => x.replace(/\s+/g, "")).filter((x) => x !== "극장판");
        return v.length ? `본편 (${[...new Set(v)].join(" · ")})` : "본편";
    };
    DefaultExtension.prototype.getDetail = async function (url) {
        const d = await base.apply(this, arguments);
        const eps = (d && d.episodes) || [];
        const variant = /바로\s*보기|본편|자막|더빙|애니감상/;
        const movie = eps.length === 1 ? !hasNo(eps[0].name)
            : eps.length > 1 && eps.every((e) => !hasNo(e.name) && variant.test(core(e.name)));
        if (!movie) return d;
        // 망가요미는 이름 맨 앞 숫자로 회차 번호를 매김 → 숫자가 없으면 "번호를 매길 수 없음" 경고가 떠서 "1. 본편" (사용자, 2026-11-06)
        eps.forEach((e, i) => { e.name = `${i + 1}. ${movieName(e.name)}`; });
        if (d.status === 5 || d.status === undefined) d.status = 1;
        return d;
    };
})();

// ---------- 회차 번호 겹침 막기 (2026-11-07 회차 점검) ----------
// 망가요미는 회차 이름에서 숫자를 읽어 번호를 매기고(lib/utils/chapter_recognition.dart: 작품 제목을 지운 뒤 첫 숫자,
// "season/s/t N"·"ep N" 따로), 번호가 같은 회차는 하나만 남김 → "프롤로그 · 남은 98화"(98)와 "98화"가 겹치거나
// "키스 대신 7초 34화"가 모두 7 이 되어 회차가 사라짐. 같은 방식으로 미리 읽어 보고, 겹치거나 번호가 없는 작품만
// 오래된 회차부터 겹치지 않는 번호를 이름 앞에 붙임("35. …", 겹치면 "39.01. …"). 문제없는 작품은 그대로
(function () {
    const base = DefaultExtension.prototype.getDetail;
    const unwanted = /\b(?:v|ver|vol|version|volume|season|staffel|saison|temporada|s|t)[^a-z]?[0-9]+/g;
    const seasonKw = /\b(?:staffel|season|saison|temporada|s|t)\s*([0-9]+)/;
    const epKw = /\b(?:folge|episode|episodio|ep\.?)\s*([0-9]+(?:\.[0-9]+)?)/;
    const chNot = /(?<=ch\.) *([0-9]+)(\.[0-9]+)?(\.?[a-z]+)?/;
    const bare = /([0-9]+)(\.[0-9]+)?(\.?[a-z]+)?/;
    const dec = (d, a) => {
        if (d) return parseFloat(d);
        if (a) {
            if (a.includes("extra")) return 0.99;
            if (a.includes("omake")) return 0.98;
            if (a.includes("special")) return 0.97;
            const t = a.replace(".", "");
            if (t.length === 1) { const k = t.charCodeAt(0) - 96; return k >= 10 ? 0 : k / 10; }
        }
        return 0;
    };
    const read = (title, ch) => {
        let n = String(ch || "").toLowerCase();
        if (title) n = n.split(String(title).toLowerCase()).join("");
        n = n.trim().replace(/,/g, ".").replace(/-/g, ".").replace(/\s(?=extra|special|omake)/g, "");
        const sm = seasonKw.exec(n);
        const season = sm ? sm[1] : "0";
        const em = epKw.exec(n);
        if (em) return { season, ep: parseFloat(em[1]) };
        const s2 = n.replace(unwanted, "");
        const m = chNot.exec(s2) || bare.exec(s2);
        return { season, ep: m ? parseFloat(m[1]) + dec(m[2], m[3]) : null };
    };
    const ok = (list, title) => {
        const seen = {};
        for (const x of list) {
            const r = read(title, x.name);
            if (r.ep === null || !(r.ep > 0)) return false;
            const k = `${r.season}::${r.ep}::${x.scanlator || ""}`;
            if (seen[k]) return false;
            seen[k] = true;
        }
        return true;
    };
    // 붙일 번호 짐작: "34화"·"5회" 를 먼저, 없으면 앱 방식. 확장이 붙인 " · 남은 N화"·" · 마지막"·끝 날짜 "(11.05)" 는 빼고 읽음
    const guessNo = (title, name) => {
        const core = String(name || "").replace(/\s*·\s*(?:남은\s*\d+\s*화|마지막)\s*$/, "").replace(/\s*\(\d{2}(?:\.\d{2}){1,2}\)\s*$/, "");
        const m = /(\d+(?:[.-]\d+)?)\s*(?:화|회|話)/.exec(core);
        if (m) return parseFloat(m[1].replace("-", "."));
        return read(title, core).ep;
    };
    DefaultExtension.prototype.getDetail = async function (url) {
        const d = await base.apply(this, arguments);
        const list = d && (d.episodes || d.chapters);
        if (!list || !list.length) return d;
        const title = String(d.name || "");
        // 앱이 기억한 제목이 조금 달라 지워지지 않는 경우까지 보려고 제목을 지운 것·안 지운 것 둘 다 확인
        if (ok(list, title) && ok(list, "")) return d;
        let last = 0;
        const fmt = (v) => String(Math.round(v * 100) / 100);
        for (let i = list.length - 1; i >= 0; i--) { // 목록은 최신이 위 → 오래된 것부터
            const x = list[i];
            const plain = String(x.name || "").replace(/^\s*\d+(?:\.\d+)?\.\s+/, "");
            const guess = guessNo(title, plain);
            const v = guess !== null && guess > last ? guess : Math.round((last + 0.01) * 100) / 100;
            last = v;
            const lead = /^\s*(\d+(?:\.\d+)?)/.exec(plain);
            x.name = lead && parseFloat(lead[1]) === v && !/^\s*\d+(?:\.\d+)?\s*[-.,]\s*\d/.test(plain) ? plain : `${fmt(v)}. ${plain}`;
        }
        return d;
    };
})();

// ---------- 실사용 속도 기록 (2026-12-01) ----------
// 목록·작품·재생(웹툰은 그림)이 3초를 넘기면 단계별 시간 한 줄을 진단 서버로 보냄(화면엔 아무것도 안 바뀜).
// 사이트·주소 목록(저장소)·웹뷰·그 밖 서버별 요청 수·합계·가장 긴 한 번·실패 코드만(주소의 ? 뒤·작품 제목·검색어는 안 보냄).
// 같은 단계는 2분에 한 번. 망가요미는 부를 때마다 확장을 새로 띄우므로 한 번 부를 때의 요청만 모임.
(function (P) {
    const URL = "https://wc812c4af1e.k8293d9725b.workers.dev", S = mangayomiSources[0];
    const KEY = "ohli24";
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
    const DIAG_URL = "https://wc812c4af1e.k8293d9725b.workers.dev", DIAG_KEY = "ohli24", S = mangayomiSources[0], TO = { to: 1 };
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
