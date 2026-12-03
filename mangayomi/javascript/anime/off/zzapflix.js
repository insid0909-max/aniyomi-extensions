const mangayomiSources = [{
    "name": "짭플릭스",
    "lang": "ko",
    "baseUrl": "https://zzap208.com",
    "apiUrl": "",
    "iconUrl": "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/src/ko/tvroom/res/mipmap-xxhdpi/tv_icon.png",
    "typeSource": "single",
    "itemType": 1,
    "isNsfw": false,
    "hasCloudflare": false,
    "version": "0.1.18",
    "dateFormat": "",
    "dateFormatLocale": "",
    "pkgPath": "anime/src/ko/zzapflix.js"
}];

// 0.0.11 (2026-11-26): 이름을 짭플릭스로 변경
// 0.0.10 (2026-11-26): 검색(search.php?sfl=…&sop=and&keyword=)·분류(영화/드라마/숏드/예능/애니)·정렬(인기순) 필터, 인기 탭=vodlist 인기순, 작품 주소(vodview.php)만 카드로
// 0.0.9 (2026-11-26): 회차가 여러 개인데 1개만 보임(회차 이름 번호가 모두 26 으로 읽혀 합쳐짐) → 이름 앞에 번호 붙임
// 0.0.8 (2026-11-26): 회차 화면이 HTTP 202·본문 2020자(보안 확인 화면으로 추정) → 오류에 본문 글자·원문 앞부분·AWS 보안확인 여부를 표시(내용 확인용)
// 0.0.7 (2026-11-26): 영상 서버는 mp4 직접 재생이 막혀 있고(403), 플레이어 화면(chaktt.php, Referer 가 작품 화면일 때만 열림)의 phpsiteEc 를 풀면 wiselife.blog/hls/…m3u8?t&n&s 주소가 나옴 → 이것을 1순위 HLS 로 (주소는 요청마다 새로 만들어지므로 재생 직전에 풀어야 함)
// 0.0.6 (2026-11-26): 재생 아이콘 뒤 무한 로딩 → 영상 주소를 Referer 3가지로 앞 2바이트 받아 보고(화질 이름에 [상태] 표시, 열리는 것 먼저), 플레이어 화면 안의 다른 영상 주소도 후보로, 결과는 필터 위쪽 진단에
// 0.0.5 (2026-11-26): 참고 파일(tvwiki·tvroom) 반영 — Client 제한시간 설정, 영상 요청에 Origin·Accept 추가, 202 실패 시 웹뷰로 사이트 확인(쿠키 공유) 안내
// 0.0.4 (2026-11-26): 회차 화면이 HTTP 202·본문 0자(x-amz-cf 만)로 와서 재생 실패 → 브라우저와 같은 머리글 추가, 6번까지 점점 늦춰 재시도, 시도별 코드/글자수를 오류에 표시
// 0.0.3 (2026-11-26): 사용자가 보낸 작품 화면 HTML 로 정확한 칸 반영 — 회차 .episode-content-item li.content-box h1 a (?id=&idd=), 영상은 iframe 주소의 url= 뒤 mp4, 제목/줄거리/분류, 상대주소(?id=) 버그 고침
// 0.0.2 (2026-11-26): 작품 화면이 HTTP 202 로 와서 실패(목록은 성공) → 202 도 본문이 충분하면 읽고, 아니면 재시도 후 머리글·본문 앞부분을 오류에 표시
// 짭플릭스 0.0.1 (2026-11-26 사용자 요청)
// 주의: 제작 환경(해외)에서는 사이트가 국가 차단(CloudFront 403)이라 화면 구조를 직접 보지 못함.
// 그래서 특정 칸 이름에 기대지 않고 "그림이 든 링크 = 작품 카드", "같은 모양 주소가 가장 많은 링크 묶음 = 회차",
// "화면 글자 속 m3u8/mp4 주소·iframe 따라가기 = 영상" 으로 추측해서 읽음. 실패하면 오류 끝과 필터 위쪽에 진단이 남음.
// → 휴대폰에서 시험한 결과(오류 진단 글)를 보고 정확한 칸으로 고칠 것.
const DEFAULT_SITE = "https://zzap208.com";
let SITE = DEFAULT_SITE;
const START = "/mobile/";
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
// 0.1.3: 사이트 화면 요청엔 UA 를 넣지 않음 — 앱이 웹뷰와 같은 UA 를 넣어 보안 확인 통과가 이어짐. 연결 오류가 나면 그때부터 UA 를 넣음.
let ZZ_UA_ON = false;
let ZZ_UA_FAILS = 0;
function zzSiteHeaders(h) { if (!ZZ_UA_ON) delete h["User-Agent"]; return h; }
const F_PATH = "목록 주소 (비우면 /mobile/)";
const F_PAGE = "쪽 번호 변수 이름 (기본 page)";
const F_CAT = "분류";
const F_ORDER = "정렬";
// 0.0.10: 사용자가 보낸 카테고리·검색 화면 기준 — 분류 vodlist.php?type_id_1=N&order_type=, 인기 order_type=vod_hits, 검색 search.php?sfl=…&sop=and&keyword=
const CATS = [["전체", ""], ["영화", "1"], ["드라마", "2"], ["숏드", "39"], ["예능프로그램", "3"], ["애니", "4"]];
const ORDERS = [["기본(최신)", ""], ["인기순", "vod_hits"]];
const SEARCH_PATH = "/mobile/search.php?sfl=" + encodeURIComponent("common_title||season_title||tag_title") + "&sop=and&keyword=";

class DefaultExtension extends MProvider {
    constructor() {
        super();
        // 0.1.4: 생성자에서는 설정을 읽지 않음 (각 입구에서 zzSync)
        this.client = new Client({ timeout: 20, connectTimeout: 8 });
    }

    getHeaders(url) {
        return {
            "User-Agent": UA,
            "Referer": SITE + "/",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
            "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
            "Upgrade-Insecure-Requests": "1",
            "Sec-Fetch-Dest": "document",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "same-origin",
            "Sec-Fetch-User": "?1",
        };
    }

    get supportsLatest() {
        return true;
    }

    diag(msg) {
        // 0.1.6: 진단 기록·필터 표시를 뺌 (오류 글에는 그대로 나옴)
    }

    shape(url) {
        return String(url).replace(/^https?:\/\//, "").substring(0, 70);
    }

    async page(url, stage, referer) {
        let res = null;
        let err = "";
        // 0.0.2: 202(받음, 아직 본문 없음/확인 화면) 은 잠시 뒤 다시 — 두 번째부터 목록 화면을 Referer 로
        const codes = [];
        const waits = [700, 1500, 2500, 4000, 6000];
        // 0.1.7: 사이트 방화벽이 휴대폰 인터넷 주소를 잠시 막았으면(403 "Request blocked") 2분 동안 요청을 보내지 않음 — 다시 받기·웹뷰가 막힘을 늘림
        const blockLeft = (Number(zzGet("zzap_block_until", "0")) || 0) - Date.now();
        if (blockLeft > 0) throw new Error(`짭플릭스 사이트 방화벽이 이 휴대폰 인터넷을 잠시 막았어요(요청이 많을 때 생김, 웹뷰도 403). ${Math.ceil(blockLeft / 1000)}초 뒤 다시 열어 주세요 — 급하면 와이파이↔데이터를 바꿔 보세요. [${stage} · 막힘 대기 중]`);
        for (let i = 0; i < 6; i++) {
            await zzSiteWait();
            try {
                const h = zzSiteHeaders(this.getHeaders(url));
                h["Referer"] = i >= 1 ? SITE + START : (referer || SITE + "/");
                // 0.1.8: 첫 요청은 6초만 기다림 — 답이 없으면 인증 대기·느림으로 보고 바로 안내(전엔 20초씩 여러 번)
                res = i === 0 ? await Promise.race([this.client.get(url, h), new Promise((ok) => setTimeout(() => ok("__slow__"), 6000))]) : await this.client.get(url, h);
                if (res === "__slow__") throw new Error(`${AUTH_SLOW} [${stage} · ${this.shape(url)}]`);
                err = "";
                codes.push(res.statusCode + "/" + String(res.body || "").length);
            } catch (e) {
                if (/6초 넘게/.test(String((e && e.message) || e))) throw e;
                res = null;
                if (++ZZ_UA_FAILS >= 2) ZZ_UA_ON = true; // 0.1.12: 연결 오류가 연속 두 번일 때만 다음부터 UA 넣음(한 번으로 켜면 웹뷰 인증과 브라우저 표시가 어긋나 인증이 일찍 끊김)
                codes.push("x");
                err = String((e && e.message) || e).substring(0, 60);
            }
            if (res && zzHardBlock(res)) {
                zzSet("zzap_block_until", Date.now() + 120000);
                throw new Error(`짭플릭스 사이트 방화벽이 이 휴대폰 인터넷을 잠시 막았어요(요청이 많을 때 생김, 웹뷰도 403). 2분쯤 뒤 다시 열어 주세요 — 급하면 와이파이↔데이터를 바꿔 보세요. [${stage} · HTTP 403 Request blocked · ${this.shape(url)}]`);
            }
            if (res && res.statusCode === 200) { ZZ_UA_FAILS = 0; break; }
            if (res && res.statusCode === 202 && String(res.body || "").length > 3000 && /<a\s/i.test(String(res.body))) break;
            if (res && (res.statusCode === 403 || res.statusCode === 202) && i >= 1) break; // 0.1.1: 403 은 두 번만 · 0.1.6: 202(보안 확인)도 두 번만, 그다음 웹뷰
            if (i < 5) await new Promise((ok) => setTimeout(ok, waits[i]));
        }
        // 0.1.6: 보안 확인(202·403)이면 티비착처럼 숨은 웹뷰에서 자동 통과 → 통과 쿠키로 다시 받음 (전체 30초 안)
        if (res && res.statusCode !== 200 && (res.statusCode === 202 || res.statusCode === 403 || /awswaf|AwsWaf/i.test(String(res.body || "")))) {
            const start = Date.now();
            const left = () => 30000 - (Date.now() - start);
            for (let w = 0; w < 2 && left() > 8000; w++) {
                const html = await zzViaWebview(url, Math.min(15000, left() - 4000));
                if (zzRealPage(html)) return html;
                try {
                    const h = zzSiteHeaders(this.getHeaders(url));
                    h["Referer"] = SITE + START;
                    const again = await this.client.get(url, h);
                    if (again && again.statusCode === 200) return String(again.body || "");
                    res = again || res;
                } catch (e) { /* 아래 오류로 */ }
            }
        }
        if (!res) {
            const m = `사이트에 연결하지 못했어요 [${stage} · ${err} · ${this.shape(url)}]`;
            this.diag(m);
            throw new Error(m);
        }
        const body = String(res.body || "");
        if (res.statusCode !== 200 && !(res.statusCode === 202 && body.length > 3000 && /<a\s/i.test(body))) {
            let hd = "";
            try {
                const h = res.headers || {};
                hd = Object.keys(h).filter((k) => /waf|cf-|server|content-type|location|set-cookie|refresh/i.test(k)).map((k) => `${k}=${String(h[k]).substring(0, 40)}`).join(";");
            } catch (e) {
                hd = "";
            }
            const waf = /awswaf|aws-waf|challenge|captcha|AwsWaf/i.test(body) ? "AWS 보안확인 화면 · " : "";
            const snip = waf + body.replace(/<script[\s\S]*?<\/script>/gi, " [script] ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().substring(0, 90) + " ⟨원문앞⟩ " + body.replace(/\s+/g, " ").substring(0, 140);
            const m = `사이트가 응답하지 않아요(보안 확인일 수 있음 — 화면 아래 웹뷰 버튼으로 이 회차를 한 번 열어 둔 뒤 재시도) [${stage} · HTTP ${res.statusCode} · 본문 ${body.length}자 · ${this.shape(url)} · 시도 ${codes.join(",")} · 머리글 ${hd} · 본문 앞 ${snip}]`;
            this.diag(m);
            throw new Error(m);
        }
        return body;
    }

    abs(u, base) {
        u = String(u || "").trim().replace(/&amp;/g, "&");
        if (!u || u.startsWith("#") || /^(?:javascript|mailto|tel):/i.test(u)) return "";
        if (u.startsWith("//")) return "https:" + u;
        if (/^https?:\/\//i.test(u)) return u;
        const b = String(base || SITE + START);
        if (u.startsWith("/")) return /^https?:\/\/[^/]+/i.exec(b)[0] + u;
        if (u.startsWith("?")) return b.replace(/[?#].*$/, "") + u;
        return b.replace(/[?#].*$/, "").replace(/\/[^/]*$/, "/") + u;
    }

    imgOf(el, base) {
        const imgs = el.select("img");
        if (!imgs.length) return "";
        return this.abs(imgs[0].attr("data-src") || imgs[0].attr("data-original") || imgs[0].attr("data-lazy-src") || imgs[0].attr("src"), base);
    }

    /** 목록 화면 → 카드: 그림이 든 링크 */
    cards(html, base) {
        const doc = new Document(html);
        const list = [];
        const seen = {};
        const self = base.replace(/[?#].*$/, "");
        for (const a of doc.select("a[href]")) {
            const link = this.abs(a.attr("href"), base);
            if (!link || seen[link] || link.replace(/[?#].*$/, "") === self) continue;
            if (!/^https?:\/\/(?:www\.)?zzap\d+\.[a-z]{2,6}/i.test(link)) continue;
            const img = this.imgOf(a, base);
            if (!img) continue;
            const imgs = a.select("img");
            let name = (a.attr("title") || "").trim() || (imgs.length ? (imgs[0].attr("alt") || "").trim() : "") || a.text.replace(/\s+/g, " ").trim();
            if (!name) name = link.split(/[/?=&]/).filter((x) => x).pop();
            seen[link] = true;
            list.push({ name: name.substring(0, 120), imageUrl: img, link });
        }
        // 작품 주소(vodview.php)가 있으면 그것만 (광고·메뉴 그림 링크 빼기)
        const only = list.filter((x) => /vodview\.php/i.test(x.link));
        return only.length ? only : list;
    }

    async listing(path, page, pageVar, opts) {
        let p = String(path || "").trim() || START;
        if (!p.startsWith("/") && !/^https?:\/\//i.test(p)) p = "/" + p;
        let url = /^https?:\/\//i.test(p) ? p : SITE + p;
        if (page > 1) url += (url.includes("?") ? "&" : "?") + (pageVar || "page") + "=" + page;
        const list = this.cards(await this.page(url, "목록"), url);
        if (!list.length) {
            const m = `작품 카드를 못 찾았어요 [목록 · 카드 0 · ${this.shape(url)}]`;
            this.diag(m);
            // 0.1.17: 검색 결과 0개는 오류가 아니라 빈 목록 — 검색 띄어쓰기 다시 찾기가 돌 수 있게 (진단 기록은 그대로 남김)
            if (/\/search\.php/i.test(url)) return { list: [], hasNextPage: false };
            throw new Error(m);
        }
        return { list, hasNextPage: list.length >= (opts && opts.minNext ? opts.minNext : 8) };
    }

    vodlist(cat, order) {
        return `/mobile/vodlist.php?type_id_1=${cat || ""}&order_type=${order || ""}`;
    }

    async getPopular(page) {
        return this.listing(this.vodlist("", "vod_hits"), page, "page");
    }

    async getLatestUpdates(page) {
        return this.listing(START, page, "page");
    }

    async search(query, page, filters) {
        const q = String(query || "").trim();
        const fl = filters || [];
        const get = (n) => fl.find((x) => x && x.name === n);
        const f = get(F_PATH);
        const pv = get(F_PAGE);
        const pageVar = pv && String(pv.state || "").trim() ? String(pv.state).trim() : "page";
        if (/^https?:\/\/(?:www\.)?zzap\d+\.[a-z]{2,6}\//i.test(q)) {
            const d = await this.getDetail(q);
            return { list: [{ name: d.name, imageUrl: d.imageUrl, link: q }], hasNextPage: false };
        }
        if (q) {
            return this.listing(SEARCH_PATH + encodeURIComponent(q), page, pageVar, { minNext: 20 });
        }
        const custom = f ? String(f.state || "").trim() : "";
        if (custom) return this.listing(custom, page, pageVar);
        const c = get(F_CAT);
        const o = get(F_ORDER);
        const ci = c ? Number(c.state) || 0 : 0;
        const oi = o ? Number(o.state) || 0 : 0;
        if (!ci && !oi) return this.listing(START, page, pageVar);
        return this.listing(this.vodlist((CATS[ci] || CATS[0])[1], (ORDERS[oi] || ORDERS[0])[1]), page, pageVar);
    }

    pattern(href) {
        return href.replace(/[?#].*$/, "").replace(/\d+/g, "#") + "?" + (/\?(.*)$/.exec(href) || ["", ""])[1].replace(/=[^&]*/g, "=");
    }

    async getDetail(url) {
        const link = this.abs(url);
        const html = await this.page(link, "작품");
        const doc = new Document(html);
        const meta = (p) => {
            const m = doc.select(`meta[property='${p}']`);
            return m.length ? String(m[0].attr("content") || "").trim() : "";
        };
        const strip = (t) => String(t || "").replace(/\s*-\s*짭플릭스.*$/, "").replace(/\s+\d{2}\/\d{2}\/\d{2}\s*$/, "").trim();
        let name = "";
        const h1 = doc.select(".share-title h1");
        if (h1.length) name = strip(h1[0].text);
        if (!name) name = strip(meta("og:title"));
        if (!name) {
            const t = doc.select("title");
            name = t.length ? strip(t[0].text) : "";
        }
        const th = doc.select(".episode-content-item .thumb img");
        const imageUrl = this.abs(th.length ? (th[0].attr("data-src") || th[0].attr("src")) : meta("og:image"), link);
        const ps = doc.select(".overview p").map((p) => p.text.trim()).filter((t) => t && !/^#/.test(t));
        const description = ps.length ? ps.join("\n\n") : meta("og:description");
        const gs = doc.select(".datetime-hit span").map((x) => x.text.trim()).filter((t) => t);
        const tags = doc.select(".overview .tagline").map((x) => x.text.trim().replace(/^#/, "")).filter((t) => t);
        const genre = gs.slice(0, 1).concat(tags);

        const chapters = [];
        const seen = {};
        for (const a of doc.select(".episode-content-item li.content-box h1 a")) {
            const href = this.abs(a.attr("href"), link);
            if (!href || seen[href]) continue;
            seen[href] = true;
            const nm = a.text.replace(/\s+/g, " ").trim() || `${chapters.length + 1}화`;
            const dm = /(\d{2})\/(\d{2})\/(\d{2})\s*$/.exec(nm);
            const at = dm ? Date.UTC(2000 + Number(dm[1]), Number(dm[2]) - 1, Number(dm[3])) - 9 * 36e5 : null;
            chapters.push({ name: nm, url: href, dateUpload: at ? String(at) : null });
        }
        let groups = {};
        if (!chapters.length) {
            // 예비: 같은 모양 주소가 가장 많은 링크 묶음
            const self = link.replace(/[?#].*$/, "");
            for (const a of doc.select("a[href]")) {
                const href = this.abs(a.attr("href"), link);
                if (!href || !/^https?:\/\/(?:www\.)?zzap\d+\.[a-z]{2,6}/i.test(href)) continue;
                const key = this.pattern(href);
                (groups[key] = groups[key] || []).push({ href, text: a.text.replace(/\s+/g, " ").trim(), title: (a.attr("title") || "").trim() });
            }
            let best = [];
            for (const k of Object.keys(groups)) {
                const g = groups[k].filter((x) => x.href.replace(/[?#].*$/, "") !== self || x.href.includes("?"));
                const uniq = new Set(g.map((x) => x.href));
                if (uniq.size >= 2 && uniq.size > new Set(best.map((x) => x.href)).size) best = g;
            }
            for (const x of best) {
                if (seen[x.href]) continue;
                seen[x.href] = true;
                chapters.push({ name: x.text || x.title || `${chapters.length + 1}화`, url: x.href, dateUpload: null });
            }
        }
        // 0.0.9: 망가요미는 회차 이름에서 읽은 번호가 같으면 한 개로 합쳐 보여 줌 — 이름이 "작품명 26/11/26"·"26/11/19" 처럼 날짜뿐이라
        // 번호가 모두 26 으로 읽혀 1개만 남았음 → 맨 앞에 오래된 순 번호(1., 2., …)를 붙여 서로 다르게 함 (목록은 최신순이라 위가 큰 번호)
        if (chapters.length > 1) {
            const total = chapters.length;
            chapters.forEach((c, i) => {
                c.name = `${total - i}. ${c.name.replace(/^\s*\d+\.\s+/, "")}`;
            });
        }
        // 회차 묶음을 못 찾으면 작품 주소 자체를 1개 회차(영화·단편)로
        if (!chapters.length) chapters.push({ name: "본편", url: link, dateUpload: null });
        this.diag(`작품 읽음 [회차 ${chapters.length} · 묶음 ${Object.keys(groups).length} · ${this.shape(link)}]`);
        // 0.1.6: 연재·완결 — 티비착과 같은 기준: 회차 1개(영화)는 완결, 여러 개면 최근 회차가 21일 안이면 방영 중, 지나면 종영
        let status = 5, title = name, desc = description;
        if (chapters.length <= 1) status = 1;
        else {
            const dates = chapters.map((c) => Number(c.dateUpload) || 0).filter((t) => t > 0);
            const latest = dates.length ? Math.max(...dates) : 0;
            let head = `총 ${chapters.length}회`;
            if (latest) {
                const ongoing = Date.now() - latest <= 21 * 86400000;
                status = ongoing ? 0 : 1;
                const k = new Date(latest + 9 * 3600000), pad = (n) => String(n).padStart(2, "0");
                head = `${ongoing ? "방영 중" : "종영"} · 최근 방영: ${k.getUTCFullYear()}.${pad(k.getUTCMonth() + 1)}.${pad(k.getUTCDate())} (${"일월화수목금토"[k.getUTCDay()]}) · ${head}`;
                if (ongoing) title = `${name} · ${pad(k.getUTCMonth() + 1)}.${pad(k.getUTCDate())}`;
                else if (!/\(\d{4}\)\s*$/.test(name)) title = `${name} (${k.getUTCFullYear()})`;
            }
            desc = [head, description].filter((t) => t).join("\n\n");
        }
        return { name: title, imageUrl, description: desc, author: "", artist: "", genre, status, link, chapters };
    }

    /** 화면 글자에서 영상 주소 찾기 */
    media(body, base) {
        const t = String(body || "").replace(/\\u0026/g, "&").replace(/\\\//g, "/").replace(/&amp;/g, "&");
        const out = [];
        const re = /(?:https?:)?\/\/[^\s"'<>\\()]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>\\()]*)?/gi;
        let m;
        while ((m = re.exec(t))) {
            const u = this.abs(m[0], base);
            if (u && out.indexOf(u) < 0) out.push(u);
        }
        const re2 = /(?:file|src|source|video_url|videoUrl|hls)\s*[:=]\s*["']([^"']+)["']/gi;
        while ((m = re2.exec(t))) {
            if (/\.(?:m3u8|mp4)(?:$|\?)/i.test(m[1])) {
                const u = this.abs(m[1], base);
                if (u && out.indexOf(u) < 0) out.push(u);
            }
        }
        return out;
    }

    /** 플레이어 화면의 phpsiteEc 를 풀어 HLS 주소로 (common.js: base64 → "phpsite01" 반복 XOR → base64) */
    b64(data) {
        const T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
        data = String(data || "");
        let out = "";
        let i = 0;
        while (i < data.length) {
            const h1 = T.indexOf(data.charAt(i++));
            const h2 = T.indexOf(data.charAt(i++));
            const h3 = T.indexOf(data.charAt(i++));
            const h4 = T.indexOf(data.charAt(i++));
            const bits = (h1 << 18) | (h2 << 12) | (h3 << 6) | h4;
            const o1 = (bits >> 16) & 0xff;
            const o2 = (bits >> 8) & 0xff;
            const o3 = bits & 0xff;
            if (h3 === 64) out += String.fromCharCode(o1);
            else if (h4 === 64) out += String.fromCharCode(o1, o2);
            else out += String.fromCharCode(o1, o2, o3);
        }
        return out;
    }

    decodePlayer(html) {
        const e = /phpsiteEc\s*=\s*["']([^"']+)["']/.exec(html);
        const k = /phpsitekey\s*=\s*["']([^"']+)["']/.exec(html);
        if (!e || !k) return "";
        const raw = this.b64(e[1]);
        let x = "";
        for (let i = 0; i < raw.length; i++) x += String.fromCharCode(raw.charCodeAt(i) ^ k[1].charCodeAt(i % k[1].length));
        const u = this.b64(x).trim();
        return /^https?:\/\//i.test(u) ? u : "";
    }

    async getVideoList(url) {
        const link = this.abs(url);
        const logs = [];
        const queue = [{ url: link, referer: SITE + "/" }];
        const queued = { [link]: true };
        for (let i = 0; i < queue.length && i < 6; i++) {
            const item = queue[i];
            let body;
            try {
                body = await this.page(item.url, i === 0 ? "회차" : "플레이어", item.referer);
            } catch (e) {
                logs.push(String(e.message || e).substring(0, 420));
                continue;
            }
            const found = [];
            if (i === 0) {
                // 짭플릭스: <iframe src="https://…/chaktt.php?url=https://…/영상.mp4"> — 영상 주소가 url= 뒤에 그대로
                for (const f of new Document(body).select("iframe")) {
                    const src = String(f.attr("src") || f.attr("data-src") || "").replace(/&amp;/g, "&");
                    const um = /[?&]url=([^&"'\s]+)/.exec(src);
                    if (!um) continue;
                    let v = um[1];
                    try { v = decodeURIComponent(v); } catch (e) { /* 그대로 */ }
                    if (/^https?:\/\//i.test(v) && found.indexOf(v) < 0) {
                        found.push(v);
                        this.player = /^https?:\/\/[^/]+/i.exec(this.abs(src, item.url))[0] + "/";
                    }
                }
            }
            if (!found.length) for (const u of this.media(body, item.url)) found.push(u);
            logs.push(`${i === 0 ? "회차" : "플레이어"} ${this.shape(item.url)} · 영상 ${found.length}`);
            if (found.length) {
                const origin = /^https?:\/\/[^/]+/i.exec(item.url)[0];
                const refs = this.player ? [this.player, item.url, ""] : [item.url, ""];
                // 0.0.6: 플레이어 화면(chaktt.php)이 따로 가리키는 영상 주소도 후보에 추가
                let pbody = "";
                if (this.player) {
                    try {
                        const pu = this.abs((/<iframe[^>]+src=["']([^"']*chaktt[^"']*)/i.exec(body) || [])[1], item.url);
                        const pr = await this.client.get(pu, zzSiteHeaders({ "User-Agent": UA, "Referer": item.url, "Accept": "text/html,*/*" }));
                        pbody = String(pr.body || "");
                        logs.push(`플레이어화면 HTTP ${pr.statusCode} ${pbody.length}자`);
                        const hls = this.decodePlayer(pbody);
                        logs.push(`HLS 해독 ${hls ? "성공" : "실패"}`);
                        if (hls) found.unshift(hls);
                        for (const u of this.media(pbody, pu)) if (found.indexOf(u) < 0 && !/chaktt\.php/.test(u)) found.push(u);
                    } catch (e) {
                        logs.push(`플레이어화면 실패 ${String((e && e.message) || e).substring(0, 40)}`);
                    }
                }
                const res = [];
                const cand = found.slice(0, 3);
                const hlsRefs = this.player ? [this.player, ""] : [""];
                for (let k = 0; k < cand.length; k++) {
                    const u = cand[k];
                    for (let j = 0; j < refs.length; j++) {
                        const rf = refs[j];
                        if (/\.m3u8/i.test(u) && hlsRefs.indexOf(rf) < 0) continue;
                        const headers = { "User-Agent": UA, "Accept": "*/*" };
                        if (rf) {
                            headers["Referer"] = rf;
                            headers["Origin"] = rf.replace(/^(https?:\/\/[^/]+).*$/, "$1");
                        }
                        // 실제로 열리는지 앞 2바이트만 받아 봄
                        let st = "?";
                        let ct = "";
                        try {
                            const pr = await this.client.get(u, { ...headers, "Range": "bytes=0-1" });
                            st = String(pr.statusCode);
                            try { ct = String((pr.headers || {})["content-type"] || (pr.headers || {})["Content-Type"] || "").substring(0, 20); } catch (e) { ct = ""; }
                        } catch (e) {
                            st = "오류";
                        }
                        logs.push(`영상${k + 1} ${j === 0 && this.player ? "플레이어" : rf ? "사이트" : "없음"}Referer → ${st} ${ct}`);
                        res.push({
                            url: u,
                            originalUrl: u,
                            quality: `${/\.m3u8/i.test(u) ? "HLS" : "MP4"} ${k + 1} · ${rf ? (rf === this.player ? "플레이어" : "사이트") : "Referer 없음"} [${st}]`,
                            headers,
                            ok: st === "200" || st === "206",
                        });
                    }
                }
                this.diag(logs.join(" | "));
                // 열리는 것을 앞에, 안 열리는 것은 뒤에 (그래도 남겨 둠)
                res.sort((x, y) => (y.ok ? 1 : 0) - (x.ok ? 1 : 0));
                return res.map((x) => ({ url: x.url, originalUrl: x.originalUrl, quality: x.quality, headers: x.headers }));
            }
            const doc = new Document(body);
            for (const f of doc.select("iframe").slice(0, 6)) {
                const u = this.abs(f.attr("data-src") || f.attr("src"), item.url);
                if (u && !queued[u]) {
                    queued[u] = true;
                    queue.push({ url: u, referer: item.url });
                }
            }
            logs.push(`iframe ${doc.select("iframe").length}`);
        }
        const msg = `영상 주소를 찾지 못했어요 [${logs.join(" | ")}]`.substring(0, 900);
        this.diag(msg);
        throw new Error(msg);
    }

    getFilterList() {
        return [
            { type_name: "SelectFilter", name: F_CAT, state: 0, values: CATS.map((x) => ({ type_name: "SelectOption", name: x[0], value: x[1] })) },
            { type_name: "SelectFilter", name: F_ORDER, state: 0, values: ORDERS.map((x) => ({ type_name: "SelectOption", name: x[0], value: x[1] })) },
            ...[1, 2, 3].map(() => ({ type_name: "HeaderFilter", name: "　" })),
        ];
    }

    getSourcePreferences() {
        return [];
    }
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

// ---------- HLS 힌트 (정식판 hlsHint 와 같은 코드) ----------
// .m3u8 로 안 끝나는 HLS(.txt·/hls/·/m3/·master·playlist)는 originalUrl 끝에 "#download.m3u8" — 망가요미 재생기가 HLS 로 알아봄
(function () {
    const hint = (list) => {
        for (const v of list || []) {
            if (!v || !v.url) continue;
            const plain = String(v.url).replace(/#.*$/, "");
            const path = plain.split("?")[0];
            const hlsLike = /\.txt$|\/hls\/|\/m3\/|master|playlist|jmp2\.uk\/stvp-/i.test(path);
            if (/^https?:\/\//.test(plain) && hlsLike && !/\.(?:m3u8?|mp4|mkv|webm|mov|m4v|ts|flv|avi|mp3|aac)$/i.test(path)) v.originalUrl = plain + "#download.m3u8";
        }
        return list;
    };
    const base = DefaultExtension.prototype.getVideoList;
    DefaultExtension.prototype.getVideoList = async function () { return hint(await base.apply(this, arguments)); };
})();


// ---------- 0.1.0 정식 등록: 주소 따라가기 · 선호 화질 · 인기/최신 탭 규칙 · 📝 상태 줄 ----------
const ZZ_KEY = "zzap";
const ZZ_PREF_KEYS = ["zzap_domain", "zzap_auto", "zzap_quality"];
const ZZ_HOST_RE = /^(?:www\.)?zzap\d+\.[a-z]{2,6}$/i;
const ZZ_DOMAINS_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/domains.json";
const ZZ_NOTES_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/changelog.json";
const ZZ_INDEX_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/mangayomi/anime_index.json";
const QUALITY_CHOICES = ["자동", "1080p", "720p", "480p", "360p"];
const RULE_SIZES = [CATS.length, ORDERS.length];
const DEFAULT_POPULAR = [0, 1];
const DEFAULT_LATEST = [0, 0];
const RULE_CHOICES = [
    "저장하지 않음 (필터 결과만 보기)",
    "현재 조건을 인기 탭에 저장",
    "현재 조건을 최신 탭에 저장",
    "인기 탭을 기본값으로 복원",
    "최신 탭을 기본값으로 복원",
    "두 탭 모두 기본값으로 복원",
];
const RULE_NAME = "인기/최신 탭 규칙";

function zzPrefs() {
    try { return new SharedPreferences(); } catch (e) { return null; }
}
function zzGet(k, d) {
    // 확장이 저장한 값은 getString, 설정 화면에 직접 넣은 값은 get 으로만 읽힘 → 둘 다 봄 (2026-11-29)
    const dd = d === undefined ? "" : d;
    try {
        const p = zzPrefs();
        if (!p) return dd;
        const v = p.getString(k, "");
        if (v !== null && v !== undefined && v !== "") return String(v);
        // 0.1.4: get 은 설정 화면에 있는 키만 — 없는 키는 앱이 확장을 다시 실행해 기본값을 찾다가(생성자에서 또 읽으면 끝없이) 앱이 꺼짐
        if (ZZ_PREF_KEYS.indexOf(k) < 0) return dd;
        const g = p.get(k);
        return g === null || g === undefined || g === "" ? dd : String(g);
    } catch (e) { return dd; }
}
function zzSet(k, v) {
    try { const p = zzPrefs(); if (p) p.setString(k, String(v)); } catch (e) { /* 저장 실패는 무시 */ }
}
function zzHost(u) {
    return String(u || "").replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/^www\./, "").toLowerCase();
}
// 지금 쓸 주소: 직접 넣은 주소 > 자동으로 찾은 주소 > 기본 주소
function zzSync() {
    try {
        const d = zzHost(zzGet("zzap_domain")), a = zzHost(zzGet("zzap_auto_domain"));
        SITE = ZZ_HOST_RE.test(d) ? "https://" + d : ZZ_HOST_RE.test(a) ? "https://" + a : DEFAULT_SITE;
    } catch (e) {
        SITE = DEFAULT_SITE;
    }
    return SITE;
}
function zzNum(h) {
    const m = /^(?:www\.)?zzap(\d+)\./i.exec(zzHost(h));
    return m ? Number(m[1]) : -1;
}
function zzNote(msg) {
    const d = new Date(Date.now() + 9 * 3600000), p = (n) => String(n).padStart(2, "0");
    zzSet("zzap_listed_note", `${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} ${msg}`);
}
// 진짜 사이트인지: 목록 화면에 작품 주소(vodview.php)가 있으면 (보안 확인 화면 202 는 본문이 클 때만 인정)
async function zzIsSite(client, origin) {
    try {
        const r = await client.get(origin + START, zzSiteHeaders({ "User-Agent": UA, "Referer": origin + "/" }));
        const b = String(r.body || "");
        return (Number(r.statusCode) === 200 || (Number(r.statusCode) === 202 && b.length > 3000)) && /vodview\.php/i.test(b);
    } catch (e) {
        return false;
    }
}
// 0.1.6: 보안 확인 화면이 아닌 진짜 화면인지 (짭플릭스 화면은 링크가 많고 AWS 확인 글자가 없음)
// 0.1.9: 진짜 화면은 짭플릭스 고유 표시로 알아봄 — AWS 사이트는 정상 화면에도 감시 스크립트(AwsWafIntegration·captcha 글자)를 넣어,
// 그 글자로 판단하면 이미 통과한 화면도 "아직 확인 중"으로 보고 15초씩 기다렸음(웹뷰 직접 다녀오면 바로 뜨던 원인). 확인 화면 표시는 gokuProps.
function zzRealPage(h) {
    const s = String(h || "");
    return s.length > 3000 && /episode-content-item|share-title|vodview\.php|vodlist\.php/i.test(s) && !/gokuProps/.test(s);
}
// 숨은 웹뷰에서 사이트 보안 확인을 끝내고 진짜 화면 글을 받아 옴(티비착 viaWebview 와 같은 방식, 앱 웹뷰 그대로)
// 0.1.7: 사이트 요청 사이 0.35초 간격(티비착 siteWait 와 같음) · 방화벽 막힘 화면 알아보기(보안 확인 화면과 다름 — 웹뷰로도 못 넘김)
let ZZ_LAST_REQ = 0;
async function zzSiteWait() {
    const wait = ZZ_LAST_REQ + 350 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    ZZ_LAST_REQ = Date.now();
}
function zzHardBlock(res) {
    if (!res || Number(res.statusCode) !== 403) return false;
    const b = String(res.body || "");
    return /Request blocked|The request could not be satisfied|Generated by cloudfront/i.test(b) && !/awswaf|AwsWafIntegration|gokuProps|challenge-container|captcha/i.test(b);
}
async function zzViaWebview(url, waitMs) {
    if (typeof evaluateJavascriptViaWebview !== "function") return null;
    const script = "(function(){var done=false;function ok(h){return h&&h.length>3000&&/episode-content-item|share-title|vodview\\.php|vodlist\\.php/i.test(h)&&!/gokuProps/.test(h);}" +
        "function send(h){if(done)return;done=true;window.flutter_inappwebview.callHandler('setResponse',h);}" +
        "function f(){var h=document.documentElement.outerHTML;if(ok(h)){send(h);return true;}return false;}" +
        "if(f())return;var n=0;var t=setInterval(function(){if(done||f()){clearInterval(t);return;}n++;" +
        "if(n%5===0&&window.fetch){fetch(location.href,{credentials:'include'}).then(function(r){return r.text();})" +
        ".then(function(h){if(ok(h)){clearInterval(t);send(h);}}).catch(function(){});}},300);})();";
    try {
        const timeout = new Promise((r) => setTimeout(() => r(null), waitMs || 15000));
        const res = await Promise.race([evaluateJavascriptViaWebview(url, {}, [script], Math.ceil((waitMs || 15000) / 1000)), timeout]);
        return res ? String(res) : null;
    } catch (e) {
        return null;
    }
}
function zzAdopt(origin) {
    zzSet("zzap_auto_domain", origin);
    if (zzHost(zzGet("zzap_domain"))) zzSet("zzap_domain", origin); // 직접 넣은 주소도 새 주소로
    SITE = origin;
}
// ① 지금 주소가 다른 번호 주소로 넘겨 주는지(301·302) — 0.1.3: 목록이 안 열릴 때만, 10분에 한 번
// (평소에 Dart 통신으로 두드리면 보안 확인에 걸릴 수 있음). 바꿨으면 true
async function zzMovedCheck(client) {
    const cur = zzHost(SITE);
    if (Date.now() - (Number(zzGet("zzap_moved_at", "0")) || 0) < 600000) return false;
    zzSet("zzap_moved_at", Date.now());
    try {
        const c = new Client({ useDartHttpClient: true, followRedirects: false, timeout: 4, connectTimeout: 3 });
        const r = await c.get(SITE + "/", { "User-Agent": UA });
        const code = Number(r.statusCode);
        const loc = String(Object.entries(r.headers || {}).find(([k]) => k.toLowerCase() === "location")?.[1] || "");
        const to = zzHost(loc);
        if (code >= 300 && code < 400 && to && to !== cur && ZZ_HOST_RE.test(to)) {
            if (await zzIsSite(client, "https://" + to)) { zzAdopt("https://" + to); zzNote(`넘김 → ${to} 로 바꿈`); return true; }
            zzNote(`넘김 → ${to} (확인 안 돼 그대로)`);
        }
    } catch (e) { /* 넘김 확인 실패 */ }
    return false;
}
async function zzFollowWork(client) {
    const cur = zzHost(SITE);
    // ② 6시간에 한 번: 저장소 주소 목록(domains.json)에 번호가 더 큰 주소가 있고 진짜 사이트면 그 주소로
    if (Date.now() - (Number(zzGet("zzap_listed_at", "0")) || 0) < 6 * 3600000) return;
    zzSet("zzap_listed_at", Date.now());
    let listed = "";
    try {
        const r = await client.get(ZZ_DOMAINS_URL, {});
        listed = zzHost(((JSON.parse(String(r.body || "{}")).domains || {})[ZZ_KEY] || {}).baseUrl);
    } catch (e) { /* 아래에서 처리 */ }
    if (!listed) return zzNote("목록 못 받음");
    if (!ZZ_HOST_RE.test(listed) || zzNum(listed) <= zzNum(cur)) return zzNote(`같음 (${cur})`);
    if (await zzIsSite(client, "https://" + listed)) { zzAdopt("https://" + listed); return zzNote(`새 주소 ${listed} 로 바꿈`); }
    zzNote(`${listed} 가 아직 안 열려 그대로`);
}
async function zzNotesWork(client) {
    try { const r = await client.get(ZZ_NOTES_URL, {}), b = String(r.body || ""); if (Number(r.statusCode) === 200 && b.trim().startsWith("{")) zzSet("notes_json", b); } catch (e) { /* 다음 기회 */ }
    try {
        const r = await client.get(ZZ_INDEX_URL, {}), a = JSON.parse(String(r.body || "[]"));
        const hit = (Array.isArray(a) ? a : []).find((x) => x && String(x.sourceCodeUrl || "").endsWith("/zzapflix.js"));
        if (hit && hit.version) zzSet("ver_latest", String(hit.version));
    } catch (e) { /* 다음 기회 */ }
}
// 목록 첫 쪽을 열 때만, 7초 안에 (느리면 그냥 넘어감)
async function zzFollowAll(ext) {
    try {
        if (zzGet("zzap_listed_at", "") === "" && zzGet("notes_at", "") === "") { /* 처음 */ }
        const jobs = [];
        if (zzGet("zzap_auto", "true") !== "false") jobs.push(zzFollowWork(ext.client));
        if (Date.now() - (Number(zzGet("notes_at", "0")) || 0) >= 3600000) { zzSet("notes_at", Date.now()); jobs.push(zzNotesWork(ext.client)); }
        if (jobs.length) await Promise.race([Promise.all(jobs.map((j) => j.catch(() => 0))), new Promise((r) => setTimeout(r, 7000))]);
    } catch (e) { /* 다음 기회 */ }
}

// ---------- 인기/최신 탭 규칙 ----------
function ruleRead(popular) {
    const raw = zzGet(`${ZZ_KEY}_${popular ? "pop" : "latest"}_rule`, "");
    if (!raw) return null;
    const idx = raw.split(",").map((x) => parseInt(x, 10));
    if (idx.length !== RULE_SIZES.length || idx.some((v, i) => !(v >= 0 && v < RULE_SIZES[i]))) return null;
    return idx;
}
function ruleApply(rule, idx) {
    const pop = `${ZZ_KEY}_pop_rule`, latest = `${ZZ_KEY}_latest_rule`, v = idx.join(",");
    if (rule === 1) zzSet(pop, v);
    else if (rule === 2) zzSet(latest, v);
    else if (rule === 3) zzSet(pop, "");
    else if (rule === 4) zzSet(latest, "");
    else if (rule === 5) { zzSet(pop, ""); zzSet(latest, ""); }
}
function ruleText(i) {
    return [CATS[i[0]][0], i[1] > 0 ? ORDERS[i[1]][0] : null].filter((x) => x).join(" · ");
}
function ruleFilters() {
    const pop = ruleRead(true), latest = ruleRead(false);
    return [
        { type_name: "SeparatorFilter" },
        { type_name: "HeaderFilter", name: `현재 인기: ${pop ? ruleText(pop) : ruleText(DEFAULT_POPULAR) + " (기본)"}` },
        { type_name: "HeaderFilter", name: `현재 최신: ${latest ? ruleText(latest) : ruleText(DEFAULT_LATEST) + " (기본)"}` },
        { type_name: "SelectFilter", name: RULE_NAME, param: "rule", state: 0, values: RULE_CHOICES.map((c, i) => ({ type_name: "SelectOption", name: c, value: String(i) })) },
    ];
}
function ruleList(ext, idx, page) {
    const path = !idx[0] && !idx[1] ? START : ext.vodlist(CATS[idx[0]][1], ORDERS[idx[1]][1]);
    return ext.listing(path, page, "page");
}

// ---------- 선호 화질 ----------
function qualityWant() {
    let v = zzGet("zzap_quality", "자동");
    if (/^\d+$/.test(v)) v = QUALITY_CHOICES[Number(v)] || "자동";
    return QUALITY_CHOICES.includes(v) ? v : "자동";
}
function withRes(label, url) {
    let path = String(url || "").split("?")[0];
    try { path = decodeURIComponent(path); } catch (e) { /* 그대로 */ }
    const m = /(?:^|[^0-9])(2160|1440|1080|720|576|480|360|240)[pP](?![0-9a-zA-Z])/.exec(path);
    return m && !label.includes(`${m[1]}p`) ? `${label} ${m[1]}p` : label;
}
// HLS 마스터 목록에 화질이 여러 개면 따로 고를 수 있게 나눔 (하나뿐이거나 읽지 못하면 그대로)
async function hlsExpand(client, item) {
    const url = item.url, headers = item.headers, label = item.quality;
    const one = [{ ...item, quality: withRes(label, url) }];
    if (!/\.m3u8/i.test(url)) return one;
    let body = "";
    try {
        const res = await Promise.race([client.get(url, headers), new Promise((r) => setTimeout(() => r(null), 5000))]);
        if (!res || Number(res.statusCode) >= 400) return one;
        body = String(res.body || "").replace(/\r/g, "");
    } catch (e) { return one; }
    const seen = {}, variants = [], re = /#EXT-X-STREAM-INF:([^\n]*)\n\s*([^\s#][^\n]*)/g;
    let m;
    while ((m = re.exec(body))) {
        const h = /RESOLUTION=\d+x(\d+)/.exec(m[1]);
        if (!h || seen[h[1]]) continue;
        seen[h[1]] = true;
        let u = m[2].trim();
        if (!/^https?:\/\//.test(u)) u = u.startsWith("/") ? (/^(https?:\/\/[^/]+)/.exec(url) || [null, ""])[1] + u : url.replace(/[^/]*(?:\?.*)?$/, "") + u;
        variants.push({ h: Number(h[1]), u });
    }
    if (variants.length === 1) return [{ ...item, quality: `${label} ${variants[0].h}p` }];
    if (variants.length < 2) return one;
    variants.sort((a, b) => b.h - a.h);
    return [{ ...item, quality: `${label} 자동 (최대 ${variants[0].h}p)` }]
        .concat(variants.map((v) => ({ ...item, url: v.u, originalUrl: v.u, quality: `${label} ${v.h}p` })));
}
function qualitySort(list) {
    const want = qualityWant();
    if (want === "자동") return list;
    const hit = (x) => String(x.quality).endsWith(` ${want}`) || String(x.quality).includes(` ${want} `);
    return list.filter(hit).concat(list.filter((x) => !hit(x)));
}

// ---------- 필터 맨 위 📡·📝 줄 ----------
function zzVerCmp(a, b) {
    const x = String(a || "").split(".").map((n) => parseInt(n, 10) || 0), y = String(b || "").split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
}
function zzStatusLines() {
    const hd = (name) => ({ type_name: "HeaderFilter", name, _status: true });
    const note = zzGet("zzap_listed_note");
    const lines = [hd(`📡 주소: ${zzHost(SITE)} · 자동 찾기 ${zzGet("zzap_auto", "true") === "false" ? "꺼짐" : "켜짐"}${note ? " · 🔎 " + note : ""}`)];
    const mine = mangayomiSources[0].version, latest = zzGet("ver_latest");
    let last = null;
    try { last = ((JSON.parse(zzGet("notes_json", "{}")).items || {}).zzapflix || []).filter((n) => n && n.t)[0]; } catch (e) { last = null; }
    const tail = last ? ` · ${String(last.d || "").substring(5).replace("-", ".")} ${String(last.t).replace(/^망가요미:\s*/, "")}` : "";
    lines.push(hd(latest && zzVerCmp(latest, mine) > 0 ? `📝 ⚠️ OLD ${mine} → 새 버전 ${latest} 있음, 확장 화면에서 업데이트` : `📝 ${latest ? "🆕 NEW " : ""}${mine}${tail}`));
    lines.push(hd("검색어가 있으면 필터 무시 · 검색창에 새 주소를 붙여 넣으면 그 주소로 바꿈"));
    return lines;
}

// 0.1.3: 목록이 연결 실패·5xx·451 이면(보안 확인 202·403 은 아님) 주소가 넘어갔는지 한 번 보고, 바꿨으면 다시
async function zzListRetry(ext, run) {
    try {
        return await run();
    } catch (e) {
        const m = String((e && e.message) || e);
        if (zzGet("zzap_auto", "true") === "false" || !/사이트에 연결하지 못했어요|HTTP (5\d\d|451)/.test(m)) throw e;
        let moved = false;
        try { moved = await Promise.race([zzMovedCheck(ext.client), new Promise((r) => setTimeout(() => r(false), 8000))]); } catch (x) { moved = false; }
        if (!moved) throw e;
        return run();
    }
}

(function () {
    const proto = DefaultExtension.prototype;
    const gp = proto.getPopular, gl = proto.getLatestUpdates, se = proto.search, gd = proto.getDetail, gv = proto.getVideoList, gf = proto.getFilterList;

    proto.getPopular = async function (page) {
        zzSync();
        if (Number(page) === 1) await zzFollowAll(this);
        return zzListRetry(this, () => ruleList(this, ruleRead(true) || DEFAULT_POPULAR, page));
    };
    proto.getLatestUpdates = async function (page) {
        zzSync();
        if (Number(page) === 1) await zzFollowAll(this);
        return zzListRetry(this, () => ruleList(this, ruleRead(false) || DEFAULT_LATEST, page));
    };
    proto.search = async function (query, page, filters) {
        zzSync();
        let q = String(query || "").trim();
        // 새 주소를 붙여 넣으면 진짜 사이트 확인 후 그 주소로 (작품 주소면 그 작품)
        const m = /^(?:https?:\/\/)?((?:www\.)?zzap\d+\.[a-z]{2,6})(\/[^#]*)?$/i.exec(q);
        if (m) {
            const origin = "https://" + m[1].replace(/^www\./i, "").toLowerCase();
            if (origin !== SITE) {
                if (!(await zzIsSite(this.client, origin))) throw new Error("새 주소에서 작품 목록을 확인하지 못했습니다.");
                zzSet("zzap_domain", origin);
                zzAdopt(origin);
            }
            if (m[2] && /vodview\.php/i.test(m[2])) q = origin + m[2];
            else return Number(page) > 1 ? { list: [], hasNextPage: false } : ruleList(this, ruleRead(true) || DEFAULT_POPULAR, 1);
            return se.call(this, q, page, filters);
        }
        // 필터로 고른 분류·정렬을 탭 규칙으로 저장
        if (!q) {
            const fl = filters || [], get = (n) => fl.find((x) => x && x.name === n);
            const rf = get(RULE_NAME), rule = rf ? Number(rf.state) || 0 : 0;
            if (rule) {
                const c = get(F_CAT), o = get(F_ORDER);
                ruleApply(rule, [c ? Number(c.state) || 0 : 0, o ? Number(o.state) || 0 : 0]);
            }
        }
        return se.call(this, q || query, page, filters);
    };
    proto.getDetail = function () { zzSync(); return gd.apply(this, arguments); };
    proto.getVideoList = async function () {
        zzSync();
        let out = await gv.apply(this, arguments);
        if (!Array.isArray(out) || !out.length) return out;
        const want = qualityWant();
        if (want === "자동") return out;
        // 열리는(200·206) 영상만 화질 나누기 (HLS 마스터 목록을 읽어 화질별로), 안 되면 원래 그대로
        try {
            const res = [];
            let expanded = false;
            for (const it of out) {
                if (!expanded && /\.m3u8/i.test(it.url) && /\[(?:200|206)\]/.test(it.quality)) { expanded = true; res.push(...(await hlsExpand(this.client, it))); }
                else res.push({ ...it, quality: withRes(it.quality, it.url) });
            }
            out = res;
        } catch (e) { /* 원래 목록 */ }
        return qualitySort(out);
    };
    proto.getFilterList = function () {
        zzSync();
        let list = gf.apply(this, arguments) || [];
        list = list.filter((f) => !(f && f.type_name === "HeaderFilter" && /^\[시험\]/.test(String(f.name || ""))));
        let end = list.length;
        while (end > 0 && list[end - 1].type_name === "HeaderFilter" && /^[\s\u3000]*$/.test(String(list[end - 1].name || ""))) end--;
        list.splice(end, 0, ...ruleFilters());
        return zzStatusLines().concat(list);
    };
    const sp = proto.getSourcePreferences;
    proto.getSourcePreferences = function () {
        return (sp.apply(this, arguments) || []).concat([
            { key: "zzap_domain", editTextPreference: { title: "짭플릭스 주소", summary: "비워 두면 기본·자동 주소를 씁니다. 직접 넣은 주소가 우선이고, 더 새 번호 주소가 확인되면 자동으로 바뀝니다.", value: "", dialogTitle: "사이트 주소", dialogMessage: "예: https://zzap208.com" } },
            { key: "zzap_auto", listPreference: { title: "새 주소 자동 따라가기", summary: "저장소 주소 목록·넘겨 주는 주소를 확인해 새 주소로 바꿉니다.", valueIndex: 0, entries: ["켬", "끔"], entryValues: ["true", "false"] } },
            { key: "zzap_quality", listPreference: { title: "선호 화질", summary: "영상이 여러 화질을 제공할 때 이 화질을 먼저 재생합니다. 없으면 원래 순서.", valueIndex: 0, entries: QUALITY_CHOICES, entryValues: QUALITY_CHOICES } },
        ]);
    };
})();
// ── 인증 알림 (2026-11-30, 사용자 "인증 유지 시간을 늘릴 수 없으면 빨리 알려 주기"): 인증(보안 확인) 화면을 본 때·지나간 때를 기록해
// 필터에 "🛡 마지막 인증 HH:mm · 보통 약 N분 유지 → HH:mm쯤 다시 필요" 를 보여 줌. 유지 시간은 사이트가 정해 늘릴 수 없음.
function authKit(get, set) {
    const hm = (t) => { const d = new Date(Number(t) + 9 * 3600000), p = (n) => String(n).padStart(2, "0"); return p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()); };
    const kept = () => { try { const a = JSON.parse(get("kept", "[]")); return Array.isArray(a) ? a.filter((x) => x > 0) : []; } catch (e) { return []; } };
    return {
        mark(need) {
            const now = Date.now(), wait = get("wait", "") === "1";
            if (need) {
                if (wait) return;
                const pass = Number(get("pass_at", "0")) || 0;
                if (pass) { const a = kept(); a.push(Math.max(1, Math.round((now - pass) / 60000))); set("kept", JSON.stringify(a.slice(-5))); }
                set("wait", "1"); set("need_at", String(now));
            } else if (wait) { set("wait", "0"); set("pass_at", String(now)); }
        },
        line() {
            const a = kept().sort((x, y) => x - y), med = a.length ? a[Math.floor(a.length / 2)] : 0;
            const keep = med ? " · 보통 약 " + (med >= 120 ? Math.round(med / 60) + "시간" : med + "분") + " 유지" : "";
            if (get("wait", "") === "1") return "🛡 인증 필요 (" + hm(get("need_at", "0")) + "부터) — 오른쪽 위 지구본(웹뷰)으로 통과한 뒤 다시" + keep;
            const pass = Number(get("pass_at", "0")) || 0;
            if (!pass) return "";
            return "🛡 마지막 인증 " + hm(pass) + (med ? keep + " → " + hm(pass + med * 60000) + "쯤 다시 필요" : " · 유지 시간 재는 중");
        },
    };
}
function authInsert(list, line) {
    if (!line || !Array.isArray(list)) return list;
    let i = list.findIndex((f) => f && f.type_name === "HeaderFilter" && /^📝/.test(String(f.name || "")));
    if (i < 0) i = list.findIndex((f) => f && f.type_name === "HeaderFilter" && /^📡/.test(String(f.name || "")));
    const out = list.slice();
    out.splice(i + 1, 0, { type_name: "HeaderFilter", name: line });
    return out;
}
const AUTH_SLOW = "응답이 6초 넘게 없어요 — 사이트가 인증(보안 확인)을 기다리거나 느린 것 같아요. 오른쪽 위 지구본(웹뷰)으로 한 번 열어 확인한 뒤 다시 불러오세요.";
(function () {
    const ext = DefaultExtension.prototype;
    const A = authKit((k, d) => zzGet("zzap_auth_" + k, d), (k, v) => zzSet("zzap_auth_" + k, v));
    const page = ext.page;
    ext.page = async function (url, stage, referer) {
        try {
            const b = await page.call(this, url, stage, referer);
            if (String(b || "").length > 2000) A.mark(false);
            return b;
        } catch (e) {
            { const m = String((e && e.message) || e); if (!/6초 넘게/.test(m) && /보안 확인|인증/.test(m)) A.mark(true); }
            throw e;
        }
    };
    const filters = ext.getFilterList;
    ext.getFilterList = function () { return authInsert(filters.call(this), A.line()); };
})();
// ── 요청 줄이기 (0.1.10, 2026-11-30 사용자 "1 2 진행"): 목록 화면 5분·작품 화면 3분 기억 — 같은 화면을 다시 열 때 사이트에 다시 묻지 않음
// (요청이 몰리면 보안 확인·방화벽 막힘이 잦아짐). 회차·플레이어 화면(재생)은 매번 새로. 요청 간격 0.35초는 0.1.7 부터.
(function () {
    const ext = DefaultExtension.prototype;
    const PAGES = new Map();
    const page = ext.page;
    ext.page = async function (url, stage) {
        const ttl = stage === "목록" ? 300000 : stage === "작품" ? 180000 : 0;
        if (!ttl) return page.apply(this, arguments);
        const key = String(url), hit = PAGES.get(key);
        if (hit && Date.now() - hit.at < ttl) return hit.body;
        const body = await page.apply(this, arguments);
        if (typeof body === "string" && body.length > 2000) {
            PAGES.set(key, { at: Date.now(), body });
            if (PAGES.size > 40) PAGES.delete(PAGES.keys().next().value);
        }
        return body;
    };
})();
// ── 앱을 꺼도 남는 기억 (2026-11-30 사용자 "앱 킬하면 다시 요청하지 않도록"): 다 읽은 목록(5분)·작품(3분) 결과를 휴대폰 저장 칸에 작게 저장 →
// 앱을 껐다 켜도 그 안이면 사이트에 다시 묻지 않음(요청이 줄어 보안 확인이 덜 뜸). 화면 글 전체가 아니라 결과만, 한 개 60KB·최대 15개, 재생 주소는 저장 안 함.
// 탭 규칙을 저장·복원하면 목록 기억을 비움.
(function (PFX) {
    const ext = DefaultExtension.prototype;
    const sp = () => { try { return new SharedPreferences(); } catch (e) { return null; } };
    const h32 = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
    const idx = () => { try { const a = JSON.parse((sp() && sp().getString(PFX + "keep_idx", "[]")) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    const get = (key, ttl) => {
        try {
            const raw = sp() && sp().getString(PFX + "keep_" + h32(key), "");
            if (!raw) return null;
            const e = JSON.parse(raw);
            return e && e.k === key && Date.now() - e.t < ttl ? e.v : null;
        } catch (e) { return null; }
    };
    const put = (key, v, kind) => {
        try {
            const p = sp(); if (!p) return;
            const raw = JSON.stringify({ k: key, t: Date.now(), kind, v });
            if (raw.length > 60000) return;
            const id = h32(key);
            p.setString(PFX + "keep_" + id, raw);
            const a = idx().filter((x) => x && x.id !== id);
            a.push({ id, kind });
            while (a.length > 15) { const old = a.shift(); p.setString(PFX + "keep_" + old.id, ""); }
            p.setString(PFX + "keep_idx", JSON.stringify(a));
        } catch (e) { /* 저장 못 해도 동작엔 영향 없음 */ }
    };
    const clearLists = () => {
        try {
            const p = sp(); if (!p) return;
            const a = idx();
            for (const x of a) if (x.kind === "list") p.setString(PFX + "keep_" + x.id, "");
            p.setString(PFX + "keep_idx", JSON.stringify(a.filter((x) => x.kind !== "list")));
        } catch (e) { /* 넘어감 */ }
    };
    const base = (self) => { try { return String(self.getBaseUrl ? self.getBaseUrl() : self.baseUrl || ""); } catch (e) { return ""; } };
    const wrapList = (name) => {
        const fn = ext[name];
        if (typeof fn !== "function") return;
        ext[name] = async function (page) {
            const key = name + "|" + base(this) + "|" + page;
            const hit = get(key, 300000);
            if (hit) return hit;
            const r = await fn.apply(this, arguments);
            if (r && Array.isArray(r.list) && r.list.length) put(key, r, "list");
            return r;
        };
    };
    wrapList("getPopular");
    wrapList("getLatestUpdates");
    const detail = ext.getDetail;
    if (typeof detail === "function") {
        ext.getDetail = async function (url) {
            const key = "detail|" + base(this) + "|" + String(url);
            const hit = get(key, 180000);
            if (hit) return hit;
            const d = await detail.apply(this, arguments);
            if (d && ((Array.isArray(d.chapters) && d.chapters.length) || (Array.isArray(d.episodes) && d.episodes.length))) put(key, d, "detail");
            return d;
        };
    }
    const search = ext.search;
    if (typeof search === "function") {
        ext.search = function (q, page, filters) {
            try {
                if ((filters || []).some((f) => f && /탭 규칙|탭에 저장|규칙/.test(String(f.name || "")) && Number(f.state) > 0)) clearLists();
            } catch (e) { /* 넘어감 */ }
            return search.apply(this, arguments);
        };
    }
})("zzap_");
// ── AWS 인증 미리 연장 (2026-11-30 사용자 "우회가 아니라 인증 유효 시간을 늘린다" → "1 2 진행"): AWS 인증 표시(토큰)는 짧게 끝나고,
// 브라우저에서는 사이트 화면 속 사이트 자체 장치(AwsWafIntegration.getToken)가 저절로 다시 받아 연장함 — 앱 통신은 스크립트를 못 돌려 연장이 안 됨.
// → 🛡 줄에서 잰 "보통 유지 시간"의 80% 가 지났을 때 목록 첫 쪽을 열면 숨은 웹뷰로 첫 화면을 잠깐(최대 6초) 열어 그 장치를 실행(체크칸·우회 없음, 사람이 보고 있을 때와 같음).
// 효과가 없으면(장치 없음·실패 두 번) 하루 쉼. 결과는 🛡 줄 끝에 "미리 연장 N번".
(function (get, set, home) {
    const ext = DefaultExtension.prototype;
    const med = () => { let a = []; try { a = JSON.parse(get("kept", "[]")).filter((x) => x > 0).sort((x, y) => x - y); } catch (e) { a = []; } return a.length ? a[Math.floor(a.length / 2)] : 0; };
    const script = "(function(){var done=false;function send(x){if(done)return;done=true;window.flutter_inappwebview.callHandler('setResponse',x);}" +
        "function go(){try{if(window.AwsWafIntegration&&typeof AwsWafIntegration.getToken==='function'){AwsWafIntegration.getToken().then(function(t){send('ok:'+(t?String(t).length:0));},function(){send('fail');});return true;}}catch(e){}return false;}" +
        "if(go())return;var n=0;var t=setInterval(function(){n++;if(go()){clearInterval(t);return;}if(n>16){clearInterval(t);send('none');}},300);})();";
    const refresh = async function (self) {
        if (typeof evaluateJavascriptViaWebview !== "function" || get("wait", "") === "1") return;
        const m = med(), pass = Number(get("pass_at", "0")) || 0, now = Date.now();
        if (!m || !pass || now - pass < m * 60000 * 0.8) return;
        if (now - (Number(get("pre_at", "0")) || 0) < Math.max(60000, m * 30000)) return;
        if (now < (Number(get("pre_off_until", "0")) || 0)) return;
        set("pre_at", String(now));
        let r = null;
        try { r = await Promise.race([evaluateJavascriptViaWebview(home(self), {}, [script], 6), new Promise((ok) => setTimeout(() => ok(null), 6500))]); } catch (e) { r = null; }
        const res = String(r || "");
        if (/^ok:[1-9]/.test(res)) {
            set("pass_at", String(Date.now()));
            set("pre_ok", String((Number(get("pre_ok", "0")) || 0) + 1));
            set("pre_fail", "0");
        } else {
            const f = (Number(get("pre_fail", "0")) || 0) + 1;
            set("pre_fail", String(f));
            if (f >= 2 || res === "none") { set("pre_off_until", String(Date.now() + 86400000)); set("pre_fail", "0"); }
        }
        set("pre_last", res === "none" ? "사이트에 연장 장치 없음" : /^ok:/.test(res) ? "성공" : "실패");
    };
    for (const name of ["getPopular", "getLatestUpdates"]) {
        const fn = ext[name];
        if (typeof fn !== "function") continue;
        ext[name] = async function (page) {
            if (Number(page) === 1) { try { await refresh(this); } catch (e) { /* 연장 못 해도 목록은 그대로 */ } }
            return fn.apply(this, arguments);
        };
    }
    const filters = ext.getFilterList;
    ext.getFilterList = function () {
        const list = filters.call(this);
        const ok = Number(get("pre_ok", "0")) || 0, last = get("pre_last", "");
        if (!ok && !last) return list;
        return list.map((f) => f && f.type_name === "HeaderFilter" && /^🛡 마지막 인증/.test(String(f.name || "")) ? Object.assign({}, f, { name: f.name + " · 미리 연장 " + ok + "번" + (last && last !== "성공" ? " (마지막: " + last + ")" : "") }) : f);
    };
})(
    (k, d) => zzGet("zzap_auth_" + k, d),
    (k, v) => zzSet("zzap_auth_" + k, v),
    () => SITE + START
);
// ── 웹뷰의 진짜 브라우저 표시 (2026-11-30 사용자 "1 3 진행" — 인증 유효 시간을 끝까지 쓰기): 보안 확인 통과 쿠키는 웹뷰의 브라우저 표시(User-Agent)에 묶임.
// 확장 코드에 박힌 가짜 표시(Pixel 7 크롬 등)로 보내면 그 요청은 인증이 안 맞음 → 숨은 웹뷰에서 navigator.userAgent 를 한 번 읽어(1주일마다 다시) 저장하고,
// 표지·고정 표시 모드 등 표시를 넣는 모든 곳에 그 값을 씀(애니요미 WebUa 와 같은 생각). 못 읽으면 예전 값 그대로.
var WEB_UA_CACHE = null;
function webUa() {
    if (WEB_UA_CACHE === null) {
        WEB_UA_CACHE = "";
        try { WEB_UA_CACHE = String(new SharedPreferences().getString("webview_ua", "") || ""); } catch (e) { WEB_UA_CACHE = ""; }
    }
    return WEB_UA_CACHE;
}
function uaFix(h) {
    const ua = webUa();
    if (!ua || !h || typeof h !== "object") return h;
    const out = {};
    for (const k in h) out[k] = k.toLowerCase() === "user-agent" ? ua : h[k];
    return out;
}
async function webUaLearn() {
    if (typeof evaluateJavascriptViaWebview !== "function") return;
    let sp;
    try { sp = new SharedPreferences(); } catch (e) { return; }
    if (webUa() && Date.now() - (Number(sp.getString("webview_ua_at", "0")) || 0) < 7 * 86400000) return;
    if (Date.now() - (Number(sp.getString("webview_ua_try", "0")) || 0) < 3600000) return;
    sp.setString("webview_ua_try", String(Date.now()));
    try {
        const r = await Promise.race([
            evaluateJavascriptViaWebview("https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/domains.json", {}, ["window.flutter_inappwebview.callHandler('setResponse','UA:'+navigator.userAgent);"], 5),
            new Promise((ok) => setTimeout(() => ok(null), 5500)),
        ]);
        const s = String(r || "");
        if (s.startsWith("UA:") && /^Mozilla\/5\.0 /.test(s.slice(3)) && s.length < 400) {
            WEB_UA_CACHE = s.slice(3);
            sp.setString("webview_ua", WEB_UA_CACHE);
            sp.setString("webview_ua_at", String(Date.now()));
        }
    } catch (e) { /* 다음에 다시 */ }
}
(function () {
    const ext = DefaultExtension.prototype;
    for (const name of ["getHeaders", "headers"]) {
        const fn = ext[name];
        if (typeof fn !== "function") continue;
        ext[name] = function () { return uaFix(fn.apply(this, arguments)); };
    }
    for (const name of ["getPopular", "getLatestUpdates"]) {
        const fn = ext[name];
        if (typeof fn !== "function") continue;
        ext[name] = async function (page) {
            if (Number(page) === 1) { try { await webUaLearn(); } catch (e) { /* 목록은 그대로 */ } }
            return fn.apply(this, arguments);
        };
    }
})();

// ---------- 진단 기록·대신 받아 오기 (2026-11-30) ----------
// 오류가 나면 짧은 진단 한 줄(단계·오류 글, 주소의 ? 뒤는 지움)을 보냄 — 같은 오류는 10분에 한 번, 최대 1.5초.
// 인기 1쪽을 열 때(10분에 한 번) 개발자가 맡긴 "이 주소 받아 와"가 있으면 이 확장 사이트 주소만 받아 올림(쿠키·개인 정보 없음).
(function (P) {
    const DIAG_URL = "https://wc812c4af1e.k8293d9725b.workers.dev", DIAG_KEY = "zzapflix", S = mangayomiSources[0], TO = { to: 1 };
    const race = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(TO), ms))]);
    const sp = () => { try { return new SharedPreferences(); } catch (_) { return null; } };
    const gs = (k, d) => { try { const v = sp()?.getString("diag_" + k, d); return v == null ? d : String(v); } catch (_) { return d; } };
    const ss = (k, v) => { try { sp()?.setString("diag_" + k, String(v)); } catch (_) {} };
    const clean = (s) => String(s || "").replace(/\?[^\s\]\)"'<>]*/g, "?…").replace(/[A-Za-z0-9_\-]{48,}/g, "…").slice(0, 600);
    const host = (u) => (/^https?:\/\/([^/?#:]+)/i.exec(String(u || "")) || [])[1]?.toLowerCase().replace(/^www\./, "") || "";
    const fam = (h) => h.replace(/\d+/g, "").split(".").slice(-2).join(".");
    const seen = {}, ORIG = {};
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
                // 2026-12-01: "ext:popular:1"·"ext:latest:1"·"ext:search:검색어" = 사이트 화면 대신 이 확장의 목록 기능 결과(이름·주소)를 올림
                // (확장이 보안 확인을 웹뷰로 통과하므로 AWS·Cloudflare 사이트도 비교 가능, 최대 15초)
                const em = /^ext:(popular|latest|search):?([\s\S]*)$/.exec(String(t.url || ""));
                if (em) {
                    const t1 = Date.now(); let out;
                    try {
                        const fn = em[1], arg = em[2];
                        const run = fn === "search" ? ORIG.search.call(self, arg, 1, []) : fn === "latest" ? ORIG.getLatestUpdates.call(self, Number(arg) || 1) : ORIG.getPopular.call(self, Number(arg) || 1);
                        const r = await race(run, 15000);
                        out = r === TO ? { e: "15초 시간 초과" } : { s: 200, u: t.url, h: {}, b: JSON.stringify(((r && r.list) || []).map((x) => [x.name, x.link])) };
                    } catch (e) { out = { e: String((e && e.message) || e).slice(0, 300) }; }
                    out.ms = Date.now() - t1; out.a = "mg";
                    await race(new Client().post(DIAG_URL + "/r/" + t.id + "?k=" + DIAG_KEY, { "Content-Type": "application/json" }, out), 4000);
                    continue;
                }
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
        ORIG[name] = f;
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
