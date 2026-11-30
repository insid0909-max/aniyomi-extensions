// [시험] 2026-11-16 다시 꺼냄: 11-05 보관한 코드 + 애니 망가요미 공통 끝부분(검색 띄어쓰기·영화 1. 본편·회차 겹침 막기, 링크애니에서 옮김)
const mangayomiSources = [{
    "name": "[시험] 애니마루",
    "lang": "ko",
    "baseUrl": "https://animaru2.com",
    "apiUrl": "",
    "iconUrl": "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/src/ko/tvroom/res/mipmap-xxhdpi/tv_icon.png",
    "typeSource": "single",
    "itemType": 1,
    "isNsfw": false,
    "hasCloudflare": false,
    "version": "0.0.5",
    "dateFormat": "",
    "dateFormatLocale": "",
    "pkgPath": "anime/src/ko/animaru.js"
}];

// 애니마루 (animaru1.com, 2026-11-05). 애니라이프(anilife.js)와 같은 사이트 시스템이라 그 코드를 바탕으로 만듦. 해외에서도 열림.
// 목록: /api/anime?page=&limit=24&scope=&status=&day=&genre=&year=&format=&sort=&q=&v=catalog-media-2
// 작품(회차 포함): /api/anime/{id}?v=playback-url-v1 (item.episodes[].playbackUrl = api.storagewebtoon.store/…/anime/player/N)
// 재생: 그 재생 화면 글자 안 var s='…/anime/playlist/N/index.m3u8' (암호 없이 그대로 적혀 있음) → 웹뷰 없이 바로.
// 영상은 HLS 표준 AES-128(키 주소가 재생 목록에 적혀 있고 재생기가 표준대로 처리, 확장은 키를 다루지 않음). 머리글 없이도 열림
const DEFAULT_BASE_URL = "https://animaru2.com";
// 0.0.2 (2026-11-22): 사이트가 회차를 새 주소로 옮김 — /api/anime/{id} 의 episodes 는 모두 playable:false·재생 주소 없음(→ 회차 0개였음),
// 사이트 화면은 이 주소의 episodes[{number,title,published_at(UTC),ready,embed_url=…/anime/player/N}] 를 씀
const WORKS_API = "https://api.storagewebtoon.store/api/v1/reader/v1/works/";
const DOMAIN_RE = /^https:\/\/(?:www\.)?animaru\d+\.com$/;
const HOST_NUM = /animaru(\d+)\.com/;
// 진짜 사이트 첫 화면 글자 (한글은 글자 설정 없는 응답에서 깨질 수 있어 영어 글자로)
const SITE_MARKER = "favicon-maru";
const LABEL = "애니마루";
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) " +
    "Chrome/124.0.0.0 Mobile Safari/537.36";

// 필터 (번호 순서가 탭 규칙 저장 값과 맞아야 함)
const SCOPES = [["전체 작품", ""], ["인기 작품", "popular"], ["최근 업데이트", "updates"]];
const STATUSES = ["전체", "방영중", "완결", "휴재"];
const DAYS = ["전체", "월", "화", "수", "목", "금", "토", "일"];
const GENRES = [
    "전체", "코미디", "액션", "판타지", "드라마", "로맨스", "일상", "모험", "SF", "초자연", "미스터리", "에치",
    "스포츠", "음악", "메카", "심리", "호러", "마법소녀", "스릴러", "소년", "학원", "서스펜스", "이세계", "미식",
    "중국 애니", "성인 캐스트", "청년", "역사", "초능력", "BL", "환생", "밀리터리", "GL", "우주", "아방가르드",
    "웹툰원작", "신화", "소녀", "무술", "수상작", "탐정", "하렘", "시간여행", "패러디", "레이싱", "직장",
    "어반 판타지", "의인화", "치유",
];
// 애니마루는 작품 연도·형식 자료가 비어 있어(사이트 필터 정보 years·formats 도 빈 값) 이 두 필터는 화면에서 뺌 (탭 규칙 저장 모양은 애니라이프와 같게 둠)
const YEARS = ["전체"];
const FORMATS = [["전체", ""]];
const SORTS = [["인기순", "popular"], ["최신순", "latest"], ["평점순", "rating"], ["이름순", "title"]];
const DEFAULT_SORT = 1;
const FILTER_DEFS = [
    ["목록", "scope", SCOPES.map((x) => x[0])],
    ["상태", "status", STATUSES],
    ["요일", "day", DAYS.map((d) => (d === "전체" ? d : `${d}요일`))],
    ["장르", "genre", GENRES],
    ["연도", "year", YEARS],
    ["형식", "format", FORMATS.map((x) => x[0])],
    ["정렬", "sort", SORTS.map((x) => x[0])],
];
const RULE_SIZES = FILTER_DEFS.map((d) => d[2].length);
// 인기 = 전체 작품 · 인기순, 최신 = 전체 작품 · 최신순 (애니마루는 "인기 작품" 21개뿐·"최근 업데이트" 0개라 전체 작품으로)
const DEFAULT_POPULAR = [0, 0, 0, 0, 0, 0, 0];
const DEFAULT_LATEST = [0, 0, 0, 0, 0, 0, 1];

// 사이트 요청 사이 최소 간격 (한꺼번에 많이 요청해 막히는 것을 줄임)
let lastSiteRequest = 0;
async function siteWait() {
    const wait = lastSiteRequest + 250 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastSiteRequest = Date.now();
}

/** 응답에 charset 이 없으면(애니마루 API) 망가요미가 Latin-1 로 넘기므로, UTF-8 바이트로 보고 다시 풀어 줌 (이미 한글이면 그대로, 웹툰 bookkor.js 와 같은 코드) */
function fixUtf8(s) {
    s = String(s || "");
    if (/[^\u0000-\u00ff]/.test(s) || !/[\u0080-\u00ff]/.test(s)) return s;
    let out = "";
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        let n = 0;
        let cp = 0;
        if (c >= 0xc2 && c <= 0xdf) { n = 1; cp = c & 0x1f; }
        else if (c >= 0xe0 && c <= 0xef) { n = 2; cp = c & 0x0f; }
        else if (c >= 0xf0 && c <= 0xf4) { n = 3; cp = c & 0x07; }
        let ok = n > 0 && i + n < s.length;
        for (let k = 1; ok && k <= n; k++) {
            const t = s.charCodeAt(i + k);
            if ((t & 0xc0) !== 0x80) ok = false; else cp = (cp << 6) | (t & 0x3f);
        }
        if (ok) {
            out += String.fromCodePoint(cp);
            i += n;
        } else {
            out += s[i];
        }
    }
    return out;
}

function str(o, k) {
    const v = o ? o[k] : null;
    return v === null || v === undefined ? "" : String(v).trim();
}

// "2026-10-07" → 그날 0시(한국 시간)의 밀리초
function dayMs(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ""));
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

function ruleText(i) {
    return [
        SCOPES[i[0]][0],
        i[1] > 0 ? STATUSES[i[1]] : null,
        i[2] > 0 ? `${DAYS[i[2]]}요일` : null,
        i[3] > 0 ? GENRES[i[3]] : null,
        i[4] > 0 ? `${YEARS[i[4]]}년` : null,
        i[5] > 0 ? FORMATS[i[5]][0] : null,
        SORTS[i[6]][0],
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

// 주소 바뀜 대응 설정: 사이트 주소 모양, 진짜 사이트 표시 글자, User-Agent, 직접 넣은 주소 설정 키
const ADDR_HOST = /^(www\.)?animaru\d+\.com$/;
const ADDR_MARK = SITE_MARKER;
const ADDR_UA = UA;
const ADDR_PREF = "animaru_domain";

// ---------- 주소가 바뀐 것 같을 때 · 붙여 넣은 새 주소 (애니·웹툰 망가요미 파일 같은 코드, 위 ADDR_* 만 다름) ----------
const ADDR_HELP = "주소가 바뀐 것 같아요. 브라우저에서 사이트가 열리면 그 주소를 검색창에 붙여 넣어 주세요. 브라우저에서는 열리는데 앱에서만 안 되면: 잠시 뒤 다시 · 앱 완전히 껐다 켜기 · 유니콘 등 DNS 앱을 쓰면 DNS 를 Google 로.";

function addrCurrent(ext) {
    try {
        return String("base" in ext ? ext.base : ext.getBaseUrl());
    } catch (e) {
        return "";
    }
}

// 그 주소가 진짜 사이트인지 (첫 화면에 사이트 표시 글자가 있는지)
async function addrIsSite(ext, origin) {
    try {
        const r = await ext.client.get(origin + "/", { "User-Agent": ADDR_UA });
        return r.statusCode === 200 && String(r.body || "").toLowerCase().includes(ADDR_MARK.toLowerCase());
    } catch (e) {
        return false;
    }
}

// 검색창에 붙여 넣은 사이트 주소(https:// 없어도 됨)가 지금 주소와 다르고 진짜 사이트면 직접 넣은 주소로 바로 씀 → 바뀐 주소(없으면 null)
async function addrAdopt(ext, query) {
    const m = /^(?:https?:\/\/)?([^/?#\s]+)(?:[/?#]\S*)?$/.exec(String(query || "").trim());
    if (!m || !ADDR_HOST.test(m[1].toLowerCase())) return null;
    const origin = "https://" + m[1].toLowerCase();
    const plain = (u) => String(u).replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");
    if (plain(origin) === plain(addrCurrent(ext))) return null;
    if (!(await addrIsSite(ext, origin))) return null;
    try {
        new SharedPreferences().setString(ADDR_PREF, origin);
    } catch (e) {
        return null;
    }
    return origin;
}

// 인기·최신 첫 쪽이 오류이거나 비었는데 지금 주소가 사이트가 아니면(끊김·빈 페이지·404) 새 주소를 찾아 다시 불러옴,
// 못 찾으면 붙여 넣기 안내 (지금 주소가 진짜 사이트면 원래 결과·오류 그대로)
async function addrGuard(ext, page, fn) {
    let r = null;
    let err = null;
    try {
        r = await fn();
    } catch (e) {
        err = e;
    }
    if (page !== 1 || (r && r.list && r.list.length) || !ext.autoOn()) {
        if (err) throw err;
        return r;
    }
    const base = addrCurrent(ext);
    if (await addrIsSite(ext, base)) {
        if (err) throw err;
        return r;
    }
    const found = await ext.discover(base);
    if (found) return await fn();
    throw new Error(ADDR_HELP + (err ? ` [${(err && err.message) || err}]` : ""));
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

    // ================= 주소 =================
    getBaseUrl() {
        let custom = "";
        let auto = "";
        try {
            const p = new SharedPreferences();
            custom = (p.get("animaru_domain") || "").trim().replace(/\/+$/, "");
            auto = (p.getString("animaru_auto_domain", "") || "").trim();
        } catch (e) {
            custom = "";
        }
        if (DOMAIN_RE.test(custom)) {
            // 직접 넣은 주소는 바로 씀. 단 자동 찾기로 그보다 번호가 큰 진짜 사이트 주소가 확인되면 그 주소로 바꾸고 설정 칸도 고침
            const num = (u) => { const x = /(\d+)(?!.*\d)/.exec(String(u).replace(/^https?:\/\/(www\.)?/, "").replace(/\.[a-z]{2,6}$/i, "")); return x ? parseInt(x[1], 10) : 0; };
            if (DOMAIN_RE.test(auto) && auto !== custom && num(auto) > num(custom) && this.autoOn()) {
                try {
                    new SharedPreferences().setString("animaru_domain", auto);
                } catch (e) {
                    // 저장 실패는 무시 (이번 요청은 새 주소로)
                }
                return auto;
            }
            return custom;
        }
        // 자동으로 찾은 주소가 확장 업데이트로 바뀐 기본 주소보다 옛 번호면 기본 주소를 씀
        const n = (u) => parseInt((String(u).match(HOST_NUM) || [0, "0"])[1], 10) || 0;
        return DOMAIN_RE.test(auto) && n(auto) >= n(DEFAULT_BASE_URL) ? auto : DEFAULT_BASE_URL;
    }

    autoOn() {
        try {
            const v = new SharedPreferences().get("animaru_auto_on");
            return v !== false && v !== "false";
        } catch (e) {
            return true;
        }
    }

    getHeaders(url) {
        return { "User-Agent": UA, "Referer": `${this.getBaseUrl()}/` };
    }

    apiHeaders(base, refPath) {
        return { "User-Agent": UA, "Referer": `${base || this.getBaseUrl()}${refPath || "/"}`, "Accept": "application/json" };
    }

    /** 사이트 API(JSON) 요청. 접속이 안 되거나 막히면(오류/403/5xx) animaru 번호 주소를 찾아 바꾼 뒤 다시 요청 */
    async api(path, refPath) {
        const base = this.getBaseUrl();
        let res = null;
        for (let attempt = 0; attempt < 2; attempt++) {
            await siteWait();
            try {
                res = await this.client.get(base + path, this.apiHeaders(base, refPath));
                break;
            } catch (e) {
                res = null;
                if (attempt === 0) await new Promise((r) => setTimeout(r, 700));
            }
        }
        const dead = !res || res.statusCode === 403 || res.statusCode === 451 || res.statusCode >= 500;
        if (dead && this.autoOn()) {
            const found = await this.discover(base);
            if (found) {
                await siteWait();
                res = await this.client.get(found + path, this.apiHeaders(found, refPath));
            }
        }
        if (!res) throw new Error(`애니마루 접속 실패: ${base}`);
        let data = null;
        try {
            data = JSON.parse(fixUtf8(res.body));
        } catch (e) {
            data = null;
        }
        if (res.statusCode >= 400 || !data) {
            const msg = data && data.error ? ` ${String(data.error).substring(0, 60)}` : "";
            throw new Error(`애니마루 접속 실패 (HTTP ${res.statusCode})${msg}. 주소가 바뀌었으면 설정에서 새 주소를 넣어 주세요.`);
        }
        return data;
    }

    async discover(current) {
        const p = new SharedPreferences();
        const last = Number(p.getString("animaru_auto_at", "0")) || 0;
        if (Date.now() - last < 60000) return null;
        p.setString("animaru_auto_at", String(Date.now()));
        const m = String(current).match(HOST_NUM) || String(DEFAULT_BASE_URL).match(HOST_NUM);
        const cur = parseInt(m[1], 10) || 1;
        const width = m[1].length;
        const host = (v) => `https://animaru${String(v).padStart(width, "0")}.com`;
        const cands = [];
        // 저장소 주소 목록 파일에 적힌 주소가 맨 먼저
        const listed = await listedDomain(this.client, "animaru");
        if (listed && listed !== current && DOMAIN_RE.test(listed)) cands.push(listed);
        for (let i = Math.max(1, cur - 2); i <= cur + 8; i++) if (host(i) !== current && !cands.includes(host(i))) cands.push(host(i));
        const hits = await Promise.all(cands.map(async (c) => {
            try {
                const r = await this.client.get(c + "/", { "User-Agent": UA });
                return r.statusCode === 200 && String(r.body || "").includes(SITE_MARKER) ? c : null;
            } catch (e) {
                return null;
            }
        }));
        const num = (u) => parseInt((u.match(HOST_NUM) || [0, "0"])[1], 10) || 0;
        const ok = hits.filter((x) => x).sort((a, b) => num(b) - num(a));
        if (ok[0]) p.setString("animaru_auto_domain", ok[0]);
        return ok[0] || null;
    }

    abs(u) {
        u = String(u || "");
        if (!u) return "";
        if (/^https?:\/\//.test(u)) return u;
        if (u.startsWith("//")) return "https:" + u;
        return this.getBaseUrl() + (u.startsWith("/") ? u : "/" + u);
    }

    // ================= 목록 =================
    listPath(idx, page, query) {
        const q = [`page=${page}`, "limit=24"];
        const add = (k, v) => q.push(`${k}=${encodeURIComponent(v)}`);
        if (query) add("q", query);
        if (SCOPES[idx[0]][1]) add("scope", SCOPES[idx[0]][1]);
        if (idx[1] > 0) add("status", STATUSES[idx[1]]);
        if (idx[2] > 0) add("day", DAYS[idx[2]]);
        if (idx[3] > 0) add("genre", GENRES[idx[3]]);
        if (idx[4] > 0) add("year", YEARS[idx[4]]);
        if (idx[5] > 0) add("format", FORMATS[idx[5]][1]);
        add("sort", SORTS[idx[6]][1]);
        add("v", "catalog-media-2");
        return "/api/anime?" + q.join("&");
    }

    /** 목록 카드: 방영 중은 " · 최근 갱신일", 완결·극장판은 " (연도)" */
    title(o, latestMs) {
        const t = str(o, "title") || str(o, "titleOriginal");
        const year = Number(o.year) || 0;
        if ((str(o, "status") === "완결" || str(o, "format") === "Movie") && year > 0 && !t.includes(`(${year})`)) return `${t} (${year})`;
        if (str(o, "status") === "방영중" && latestMs > 0) return `${t} · ${mmdd(latestMs)}`;
        return t;
    }

    card(o) {
        return {
            name: this.title(o, dayMs(str(o, "lastUpdatedAt"))),
            imageUrl: this.abs(str(o, "image") || str(o, "bannerImage")),
            link: `/content/${str(o, "id")}`,
        };
    }

    async listPage(idx, page, query) {
        const data = await this.api(this.listPath(idx, page, query || ""));
        const items = Array.isArray(data.items) ? data.items : [];
        const pg = data.pagination || {};
        return { list: items.map((o) => this.card(o)), hasNextPage: (Number(pg.page) || 1) < (Number(pg.pages) || 1) };
    }

    async getPopular(page) {
        await notesRefresh(this.client);
        return addrGuard(this, page, () => this.popularGuarded(page));
    }

    async popularGuarded(page) {
        return this.listPage(ruleRead("animaru", true, RULE_SIZES) || DEFAULT_POPULAR, page);
    }

    get supportsLatest() {
        return true;
    }

    async getLatestUpdates(page) {
        return addrGuard(this, page, () => this.latestGuarded(page));
    }

    async latestGuarded(page) {
        return this.listPage(ruleRead("animaru", false, RULE_SIZES) || DEFAULT_LATEST, page);
    }

    async search(query, page, filters) {
        // 새 주소를 붙여 넣으면 그 주소로 바로 바꿈 (작품 주소면 아래에서 그 작품을, 주소만이면 인기 목록)
        const adopted = await addrAdopt(this, query);
        if (adopted && !/\/(player|vod|content)\//.test(String(query))) return this.getPopular(1);
        query = String(query || "").trim();
        // 작품 주소(…/content/123)를 붙여 넣으면 그 작품을 바로 열기
        const pasted = /(?:\/content\/|\/api\/anime\/)(\d+)/.exec(query);
        if (pasted) {
            const data = await this.api(`/api/anime/${pasted[1]}?v=playback-url-v1`);
            return { list: data.item ? [this.card(data.item)] : [], hasNextPage: false };
        }
        const idx = FILTER_DEFS.map((d, i) => (i === 6 ? DEFAULT_SORT : 0));
        let rule = 0;
        for (const f of filters || []) {
            if (!f || f.type_name !== "SelectFilter") continue;
            const k = FILTER_DEFS.findIndex((d) => d[0] === f.name);
            if (k >= 0) idx[k] = Math.min(Math.max(Number(f.state) || 0, 0), RULE_SIZES[k] - 1);
            else if (f.name === RULE_NAME) rule = Number(f.state) || 0;
        }
        if (rule) ruleApply("animaru", rule, idx);
        return this.listPage(idx, page, query);
    }

    // ================= 작품 정보 · 회차 =================
    episodes(o) {
        const id = str(o, "id");
        const arr = Array.isArray(o.episodes) ? o.episodes : [];
        const movie = str(o, "format") === "Movie" && arr.length === 1;
        const used = {};
        const out = [];
        arr.forEach((e, i) => {
            const key = str(e, "key") || str(e, "number") || String(i + 1);
            const hasUrl = ["playbackUrl", "videoUrl", "backupUrl"].some((k) => str(e, k));
            if (e.playable === false && !hasUrl) return;
            let num = Number(e.number);
            if (!(e.number !== null && e.number !== undefined && e.number !== "" && !isNaN(num))) {
                const m = /(\d+(?:\.\d+)?)\s*화/.exec(str(e, "title"));
                num = m ? Number(m[1]) : i + 1;
            }
            const date = dayMs(str(e, "date"));
            const base = movie ? "본편" : num > 0 ? `${num}화` : str(e, "title") || "특별편";
            let n = num;
            while (used[n]) n = Math.round((n + 0.01) * 100) / 100;
            used[n] = true;
            // 재생 화면 주소는 다른 서버(api.storagewebtoon.store)라 전체 주소 그대로. 없으면 작품·회차로 다시 찾게
            const playback = str(e, "playbackUrl") || `/content/${id}/${key}`;
            out.push({ n, ep: { name: base + (date ? ` (${mmdd(date)})` : ""), url: playback, dateUpload: date ? String(date) : null } });
        });
        out.sort((a, b) => b.n - a.n);
        return out.map((x) => x.ep);
    }

    /** 새 회차 자료(사이트 화면과 같은 곳). 못 받으면 [] → 예전 방식 */
    async worksEpisodes(id) {
        try {
            const r = await this.client.get(WORKS_API + id, { "User-Agent": UA, "Accept": "application/json", "Referer": `${this.getBaseUrl()}/` });
            if (Number(r.statusCode) !== 200) return [];
            const d = JSON.parse(fixUtf8(r.body));
            return Array.isArray(d && d.episodes) ? d.episodes.filter((e) => e && str(e, "embed_url") && e.ready !== false) : [];
        } catch (e) {
            return [];
        }
    }

    episodesFromWorks(o, arr) {
        const movie = str(o, "format") === "Movie" && arr.length === 1;
        const used = {};
        const out = [];
        arr.forEach((e, i) => {
            let num = Number(e.number);
            if (!(num > 0)) {
                const m = /(\d+(?:\.\d+)?)\s*화/.exec(str(e, "title"));
                num = m ? Number(m[1]) : 0;
            }
            const t = Date.parse(str(e, "published_at"));
            const date = isNaN(t) ? 0 : t;
            const base = movie ? "본편" : num > 0 ? `${num}화` : str(e, "title") || "특별편";
            let n = num > 0 ? num : arr.length - i;
            while (used[n]) n = Math.round((n + 0.01) * 100) / 100;
            used[n] = true;
            out.push({ n, ep: { name: base + (date ? ` (${mmdd(date)})` : ""), url: str(e, "embed_url"), dateUpload: date ? String(date) : null } });
        });
        out.sort((a, b) => b.n - a.n);
        return out.map((x) => x.ep);
    }

    async getDetail(url) {
        const id = (/(\d+)(?!.*\d)/.exec(String(url)) || [])[1];
        if (!id) throw new Error("잘못된 작품 주소");
        const [data, works] = await Promise.all([this.api(`/api/anime/${id}?v=playback-url-v1`), this.worksEpisodes(id)]);
        const o = data.item;
        if (!o) throw new Error("작품 정보를 찾지 못했습니다");
        const episodes = works.length ? this.episodesFromWorks(o, works) : this.episodes(o);
        const latest = Math.max(0, ...episodes.map((e) => Number(e.dateUpload) || 0)) || dayMs(str(o, "lastUpdatedAt"));
        const ongoing = str(o, "status") === "방영중";
        const tags = [].concat(Array.isArray(o.genres) ? o.genres : [], Array.isArray(o.tags) ? o.tags : [])
            .map((x) => String(x || "").trim()).filter((x, i, a) => x && a.indexOf(x) === i);
        const fmt = str(o, "format") === "Movie" ? "극장판" : str(o, "format");
        const day = str(o, "day") ? `매주 ${str(o, "day")}요일${str(o, "broadcastTime") ? " " + str(o, "broadcastTime") : ""}` : "";
        const info = [
            [fmt, Number(o.year) > 0 ? `${o.year}년` : "", Number(o.episodeCount) > 0 ? `${o.episodeCount}화` : "", str(o, "status")].filter((x) => x).join(" · "),
            [day, str(o, "season")].filter((x) => x).join(" · "),
            str(o, "studio") ? `제작: ${str(o, "studio")}` : "",
            str(o, "director") ? `감독: ${str(o, "director")}` : "",
            str(o, "originalWork") || str(o, "original") ? `원작: ${str(o, "originalWork") || str(o, "original")}` : "",
            str(o, "titleJp") ? `원제: ${str(o, "titleJp")}` : "",
        ].filter((x) => x).join("\n");
        return {
            name: this.title(o, latest),
            imageUrl: this.abs(str(o, "image") || str(o, "bannerImage")),
            link: `${this.getBaseUrl()}/content/${id}`,
            description: [
                ongoing && latest ? `방영 중 · 최근 방영: ${fullDate(latest)}` : "",
                str(o, "description").replace(/\r/g, ""),
                info,
            ].filter((x) => x).join("\n\n"),
            author: str(o, "studio"),
            status: ongoing ? 0 : str(o, "status") === "완결" || str(o, "format") === "Movie" ? 1 : 5,
            genre: tags,
            episodes,
        };
    }

    // ================= 영상 =================
    async getVideoList(url) {
        return hlsHint(await this.videoListInner(url));
    }

    async videoListInner(url) {
        url = String(url || "");
        let player = /^https?:\/\//.test(url) ? url : "";
        // 재생 화면 주소가 없던 회차(/content/작품/회차)는 작품 정보를 다시 받아 찾음 (재생 화면 주소가 바뀌었을 때도)
        const refind = async () => {
            const m = /\/content\/(\d+)\/([^/?#]+)/.exec(url);
            if (!m) return "";
            const d = await this.api(`/api/anime/${m[1]}?v=playback-url-v1`);
            const e = ((d.item || {}).episodes || []).find((x) => str(x, "key") === m[2] || str(x, "number") === m[2]);
            if (e && str(e, "playbackUrl")) return str(e, "playbackUrl");
            const w = (await this.worksEpisodes(m[1])).find((x) => str(x, "number") === m[2]);
            return w ? str(w, "embed_url") : "";
        };
        if (!player) player = await refind();
        if (!player) throw new Error("이 회차의 재생 주소가 없어요. 회차 목록을 아래로 당겨 새로고침해 주세요");
        const base = this.getBaseUrl();
        let html = "";
        let why = "";
        for (let attempt = 0; attempt < 2 && !html; attempt++) {
            try {
                const r = await this.client.get(player, { "User-Agent": UA, "Referer": `${base}/` });
                if (Number(r.statusCode) === 200) html = fixUtf8(r.body);
                else why = `재생 화면 HTTP ${r.statusCode}`;
            } catch (e) {
                why = "재생 화면 연결 실패";
                if (attempt === 0) await new Promise((res) => setTimeout(res, 700));
            }
        }
        const text = html.replace(/\\\//g, "/");
        const m = /\bvar\s+s\s*=\s*['"]([^'"]+)['"]/.exec(text) || /(https?:\/\/[^'"\s<>]+\.m3u8[^'"\s<>]*)/.exec(text);
        if (!m) throw new Error("영상 주소를 찾지 못했어요. 잠시 뒤 다시 시도해 주세요" + ` [${why || "재생 화면 모양이 바뀜"}]`);
        const media = this.abs(m[1]);
        const origin = (/^(https?:\/\/[^/]+)/.exec(player) || [null, ""])[1];
        const h = { "User-Agent": UA, "Referer": player, "Origin": origin };
        // 재생 목록이 비어 있으면(사이트에 아직 영상이 안 올라온 회차) 바로 알려 줌
        try {
            const r = await this.client.get(media, h);
            const body = String(r.body || "");
            if (Number(r.statusCode) === 200 && body.includes("#EXTM3U") && !/#EXTINF|#EXT-X-STREAM-INF/.test(body)) {
                throw new Error("이 회차는 사이트에 아직 영상이 없어요 (재생 목록이 비어 있음)");
            }
        } catch (e) {
            if (/아직 영상이 없어요/.test(String(e && e.message))) throw e;
        }
        const list = await hlsExpand(this.client, media, LABEL, h);
        return qualitySort("animaru_quality", list.map((v) => Object.assign(v, { subtitles: [], audios: [] })));
    }

    // ================= 필터 · 설정 =================
    getFilterList() {
        const host = this.getBaseUrl().replace(/^https?:\/\//, "");
        return [
            { type_name: "HeaderFilter", name: `📡 주소: ${host} · 자동 찾기 ${this.autoOn() ? "켜짐" : "꺼짐"}` },
            ...notesFilters("animaru"),
            { type_name: "SeparatorFilter" },
            { type_name: "HeaderFilter", name: "검색어와 함께 쓸 수 있음 (작품 주소를 붙여 넣으면 바로 열기)" },
        ].concat(FILTER_DEFS.filter((d) => d[2].length > 1).map(([name, param, values]) => ({
            type_name: "SelectFilter", name, param, state: param === "sort" ? DEFAULT_SORT : 0,
            values: values.map((v, j) => ({ type_name: "SelectOption", name: v, value: String(j) })),
        })), ruleFilters("animaru", RULE_SIZES, [ruleText(DEFAULT_POPULAR), ruleText(DEFAULT_LATEST)], ruleText));
    }

    getSourcePreferences() {
        return [{
            key: "animaru_domain",
            editTextPreference: {
                title: "애니마루 주소 직접 지정 (선택)",
                summary: `비워 두면 자동으로 찾은 주소나 기본 주소(${DEFAULT_BASE_URL})를 사용합니다.`,
                value: "",
                dialogTitle: "애니마루 주소",
                dialogMessage: "animaru숫자.com 형식의 HTTPS 주소만 사용됩니다 (예: https://animaru2.com).",
            },
        }, {
            key: "animaru_auto_on",
            switchPreferenceCompat: {
                title: "도메인 자동 찾기",
                summary: "접속이 안 되거나 막히면 animaru 번호 주소(현재 번호 -2 ~ +8)를 찾아 자동 변경",
                value: true,
            },
        }, qualityPreference("animaru_quality")];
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
// 시험판: 시험 저장소 목록에서 최신 버전 확인
const VER_INDEX_URLS = ["https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/test/index.json"];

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

// ---------- 필터 모양 공통 맞추기 (규칙 4: 시험판 → 정식판 공통 규칙, 2026-11-30) ----------
// 📡 → 📝 → 그 밖의 상태 줄 → 안내 한 줄 → 사이트 필터 → 구분선 → 현재 인기/최신 → 탭 규칙 → 빈 줄. 필터는 이름으로 찾으므로 순서를 바꿔도 탭 저장 그대로.
(function (P) {
    const f = P.getFilterList, GUIDE = "검색어와 함께 써도 됨 · 검색창에 새 주소를 붙여 넣으면 그 주소로 바꿈 (작품 주소면 바로 열기)", ADDR = false;
    P.getFilterList = function () {
        const l = (f.call(this) || []).slice(), isH = (x) => x && x.type_name === "HeaderFilter";
        const st = (x) => isH(x) && /^(?:📡|🩺|❌|🛡|📝)/.test(String(x.name || ""));
        let i = 0;
        while (i < l.length && (st(l[i]) || (l[i] && l[i].type_name === "SeparatorFilter"))) i++;
        const top = l.slice(0, i).filter(st), rest = l.slice(i);
        if (ADDR && !top.some((x) => /^📡/.test(x.name))) {
            let h = ""; try { h = String(this.baseUrl || (typeof this.getBaseUrl === "function" ? this.getBaseUrl() : "") || mangayomiSources[0].baseUrl).replace(/^https?:\/\//, ""); } catch (_) { h = String(mangayomiSources[0].baseUrl).replace(/^https?:\/\//, ""); }
            top.unshift({ type_name: "HeaderFilter", name: "📡 주소: " + h });
        }
        const rank = (x) => (/^📡/.test(x.name) ? 0 : /^📝/.test(x.name) ? 1 : 2);
        top.sort((a, b) => rank(a) - rank(b));
        if (rest.length && isH(rest[0]) && /^검색/.test(String(rest[0].name || ""))) rest[0] = { ...rest[0], name: GUIDE };
        else rest.unshift({ type_name: "HeaderFilter", name: GUIDE });
        const out = [];
        for (const x of rest) {
            if (isH(x) && /^조건을 고른 뒤 Filter/.test(String(x.name || ""))) continue;
            let y = x;
            if (isH(x)) y = { ...x, name: String(x.name || "").replace(/^현재 Popular/, "현재 인기").replace(/^현재 Latest/, "현재 최신") };
            if (isH(y) && /^현재 인기/.test(y.name) && out.length && out[out.length - 1].type_name !== "SeparatorFilter") out.push({ type_name: "SeparatorFilter" });
            out.push(y);
        }
        return top.concat(out);
    };
})(DefaultExtension.prototype);

// ---------- 진단 기록·대신 받아 오기 (2026-11-30) ----------
// 오류가 나면 짧은 진단 한 줄(단계·오류 글, 주소의 ? 뒤는 지움)을 보냄 — 같은 오류는 10분에 한 번, 최대 1.5초.
// 인기 1쪽을 열 때(10분에 한 번) 개발자가 맡긴 "이 주소 받아 와"가 있으면 이 확장 사이트 주소만 받아 올림(쿠키·개인 정보 없음).
(function (P) {
    const DIAG_URL = "https://wc812c4af1e.k8293d9725b.workers.dev", DIAG_KEY = "t_animaru", S = mangayomiSources[0], TO = { to: 1 };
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
