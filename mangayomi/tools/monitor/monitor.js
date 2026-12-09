// 확장 감시: 사이트 주소 자동 갱신(domains) / 확장 동작 점검(health)
// 사용: node monitor.js <config.json> <상태 폴더> <모드: all|domains|health>
// 결과는 실행 기록에만 남기고, 상태는 상태 폴더(state.json, status.json)에 저장한다.
"use strict";
const fs = require("fs");
const path = require("path");
const { loadExtension, request } = require("./runtime");

const [configPath, stateDir, mode = "all"] = process.argv.slice(2);
const ROOT = process.env.REPO_ROOT || process.cwd();
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const statePath = path.join(stateDir, "state.json");
const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, "utf8")) : {};
state.domains = state.domains || {};
state.health = state.health || {};
state.prefs = state.prefs || {};
const summary = { changedFiles: [], domainChanges: [], notes: [] };
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

// ---------- 기록 ----------
function notify(title, message) {
    console.log(`[알림] ${title} | ${message}`);
}

function withTimeout(promise, ms, label) {
    return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error(`${label} 시간 초과`)), ms))]);
}

// ---------- 1) 사이트 주소 감시 ----------
function decodeAny(buf) {
    const u = buf.toString("utf8");
    try {
        return u + "\n" + new TextDecoder("euc-kr").decode(buf);
    } catch (e) {
        return u;
    }
}

async function probeSite(site, origin) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
        const res = await fetch(origin + (site.probe || "/"), { headers: { "User-Agent": UA }, redirect: "follow", signal: ctrl.signal });
        const text = decodeAny(Buffer.from(await res.arrayBuffer()));
        const finalOrigin = (/^(https?:\/\/[^/]+)/.exec(res.url) || [null, origin])[1];
        const cf = res.headers.get("cf-mitigated") || (/cloudflare/i.test(res.headers.get("server") || "") && /challenge|Just a moment/i.test(text));
        const marker = new RegExp(site.marker, "i").test(text);
        return { status: res.status, finalOrigin, marker, blocked: !!cf && (res.status === 403 || res.status === 503 || res.status === 429) };
    } catch (e) {
        return { status: 0, error: e.name === "AbortError" ? "시간 초과" : e.message };
    } finally {
        clearTimeout(timer);
    }
}

function siteNumber(site, origin) {
    const m = new RegExp(site.pattern).exec(origin);
    return m ? parseInt(m[1], 10) : null;
}

function siteOrigin(site, n) {
    return site.format.replace("{n}", String(n).padStart(site.pad || 0, "0"));
}

function currentOrigin(site) {
    const text = fs.readFileSync(path.join(ROOT, site.currentFrom.file), "utf8");
    const m = new RegExp(site.currentFrom.regex).exec(text);
    if (!m) throw new Error(`${site.name}: 현재 주소를 ${site.currentFrom.file} 에서 찾지 못함`);
    return m[1];
}

async function checkDomains() {
    for (const site of config.sites || []) {
        let cur;
        try {
            cur = currentOrigin(site);
        } catch (e) {
            console.log(e.message);
            continue;
        }
        const r = await probeSite(site, cur);
        let verdict;
        let found = null;
        if (r.blocked) verdict = "blocked";
        else if (r.status === 200 && r.marker && r.finalOrigin !== cur && new RegExp(site.pattern).test(r.finalOrigin)) {
            verdict = "moved";
            found = r.finalOrigin;
        } else if (r.status >= 200 && r.status < 400 && r.marker) verdict = "alive";
        else verdict = "dead";
        console.log(`[주소] ${site.name} ${cur} → ${verdict} (HTTP ${r.status}${r.error ? " " + r.error : ""})`);

        if (verdict === "dead") {
            const n = siteNumber(site, cur) ?? 0;
            const [lo, hi] = site.range || [-3, 40];
            const cands = [];
            for (let i = Math.max(site.min ?? 1, n + lo); i <= n + hi; i++) if (i !== n) cands.push(siteOrigin(site, i));
            const hits = [];
            for (let i = 0; i < cands.length; i += 12) {
                const batch = await Promise.all(cands.slice(i, i + 12).map(async (c) => {
                    const p = await probeSite(site, c);
                    return p.status === 200 && p.marker && new RegExp(site.pattern).test(p.finalOrigin) ? p.finalOrigin : null;
                }));
                hits.push(...batch.filter((x) => x));
            }
            hits.sort((a, b) => (siteNumber(site, b) ?? 0) - (siteNumber(site, a) ?? 0));
            found = hits[0] || null;
            if (found) {
                const again = await probeSite(site, found);
                if (!(again.status === 200 && again.marker)) found = null;
            }
        }

        const prev = state.domains[site.name] || {};
        if (found && found !== cur) {
            const files = replaceOrigin(cur, found).concat(noteDomainChange(site, found));
            summary.domainChanges.push({ name: site.name, from: cur, to: found, files });
            state.domains[site.name] = { origin: found, status: "alive", since: new Date().toISOString() };
            notify(`🔁 ${site.name} 주소 변경`, `${cur.replace("https://", "")} → ${found.replace("https://", "")}\n확장 기본 주소를 바꿔 다시 배포합니다.`, found, "arrows_counterclockwise");
        } else if (verdict === "dead") {
            if (prev.status !== "dead") {
                notify(`⚠️ ${site.name} 접속 불가`, `${cur.replace("https://", "")} 가 열리지 않고 새 주소도 찾지 못했습니다 (HTTP ${r.status}${r.error ? ", " + r.error : ""}).`, null, "warning");
            }
            state.domains[site.name] = { origin: cur, status: "dead", since: prev.status === "dead" ? prev.since : new Date().toISOString() };
        } else {
            if (prev.status === "dead") notify(`✅ ${site.name} 다시 열림`, cur.replace("https://", ""), cur, "white_check_mark");
            state.domains[site.name] = { origin: cur, status: verdict, since: prev.status === verdict ? prev.since : new Date().toISOString() };
        }
    }
}

/**
 * 안내 글 주소 따라가기(2026-11-11, 후후티비): 해외(깃허브)에선 사이트가 막혀 열어 볼 수 없지만, 어디서나 열리는
 * 안내 글(텔레그래프)에 적힌 주소가 domains.json 과 다르면 domains.json 만 바꿈. 확장이 실제로 열어 확인한 뒤에만 쓰므로 안전.
 */
// 같은 사이트 이름(숫자 뺀 가장 긴 이름 칸)이고 숫자들을 앞에서부터 비교해 a 가 b 보다 크면 true (k07.kotbc2 > k05.kotbc2, 확장과 같은 방식)
function hostNewer(a, b) {
    const brand = (h) => h.replace(/\d+/g, "").split(".").slice(0, -1).sort((x, y) => y.length - x.length)[0] || "";
    const nums = (h) => (h.match(/\d+/g) || []).map(Number);
    if (a === b || !brand(a) || brand(a) !== brand(b)) return false;
    const x = nums(a);
    const y = nums(b);
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] > y[i];
    return x.length > y.length;
}

/**
 * 휴대폰 감시 (2026-11-30): 해외에서 막혀 여기서 못 보는 사이트는 진단 서버가 매일 휴대폰 확장에 "지금 주소 첫 화면 받아 와"를 맡기고,
 * 결과 요약(HTTP·최종 주소·진짜 화면 표시)만 공개 입구 /s 로 내보냄. 3일 안의 결과가 진짜 화면이고 최종 주소가 지금보다 새 번호면 domains.json 을 고침.
 */
async function checkPhone() {
    const file = path.join(ROOT, "domains.json");
    const dir = path.join(ROOT, "mangayomi/javascript/anime/src/ko");
    let url = "";
    try {
        url = fs.readdirSync(dir).map((f) => /DIAG_URL\s*=\s*"([^"]+)"/.exec(fs.readFileSync(path.join(dir, f), "utf8"))?.[1]).find(Boolean) || "";
    } catch (e) {
        url = "";
    }
    if (!url || !fs.existsSync(file)) return;
    let sites = {};
    try {
        sites = (await (await withTimeout(fetch(url + "/s"), 15000, "휴대폰 감시")).json()).sites || {};
    } catch (e) {
        console.log(`[휴대폰 감시] 요약 못 받음: ${e.message}`);
        return;
    }
    const plainHost = (u) => String(u || "").replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/^www\./, "").toLowerCase();
    for (const [dk, r] of Object.entries(sites)) {
        if (!r) continue;
        const age = (Date.now() - Number(r.t || 0)) / 3600000;
        const state = r.ok ? "진짜 화면" : r.challenge ? "보안 확인 화면" : r.e ? `오류 ${r.e}` : `HTTP ${r.s}`;
        console.log(`[휴대폰 감시] ${dk} ${age.toFixed(0)}시간 전 ${r.a || ""} → ${r.host || "-"} ${state} (${r.ms ?? "-"}ms)`);
        if (age > 72 || !r.ok || !r.host) continue;
        const data = JSON.parse(fs.readFileSync(file, "utf8"));
        const cur = (data.domains[dk] || {}).baseUrl || "";
        const curHost = plainHost(cur);
        if (!curHost || r.host === curHost || !hostNewer(r.host, curHost)) continue;
        const to = "https://" + r.host;
        data.domains[dk] = { ...(data.domains[dk] || {}), baseUrl: to, updated: new Date(Date.now() + 9 * 3600000).toISOString().substring(0, 10) };
        fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
        if (!summary.changedFiles.includes("domains.json")) summary.changedFiles.push("domains.json");
        summary.domainChanges.push({ name: dk + " (휴대폰 감시)", from: cur, to, files: ["domains.json"] });
    }
}

/**
 * 안내 페이지(텔레그래프·korsite·tvchak.org 등)에 적힌 주소 중 가장 새 주소가 지금 domains.json 주소보다 옛 번호가 아니면 domains.json 을 고침.
 * verify 가 있으면 그 주소 첫 화면이 200 + 표시 글자일 때만(미미티비 "다음 주소"처럼 미리 적힌 주소 거름, 해외에서 열리는 사이트만),
 * 없으면(해외 차단 사이트) 그대로 적음 — 확장이 휴대폰에서 진짜 사이트인지 확인한 뒤에만 씀
 */
async function checkGuides() {
    const file = path.join(ROOT, "domains.json");
    if (!fs.existsSync(file)) return;
    const plainHost = (u) => String(u || "").replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/^www\./, "").toLowerCase();
    for (const g of config.guides || []) {
        try {
            const res = await withTimeout(fetch(g.url, { headers: { "User-Agent": UA } }), 20000, g.name);
            const text = await res.text();
            const hosts = [...new Set((text.match(new RegExp(g.regex, "gi")) || []).map((h) => plainHost(h)))];
            hosts.sort((a, b) => (hostNewer(a, b) ? -1 : hostNewer(b, a) ? 1 : 0));
            const data = JSON.parse(fs.readFileSync(file, "utf8"));
            const cur = (data.domains[g.key] || {}).baseUrl || "";
            const curHost = plainHost(cur);
            console.log(`[안내 글] ${g.name} HTTP ${res.status} → ${hosts.join(", ") || "주소 없음"} (지금 ${cur})`);
            if (res.status !== 200 || !hosts.length) continue;
            let to = "";
            for (const h of hosts) {
                if (h === curHost || (curHost && hostNewer(curHost, h))) continue;
                if (g.verify) {
                    let ok = false;
                    try {
                        const r = await withTimeout(fetch("https://" + h + "/", { headers: { "User-Agent": UA } }), 15000, h);
                        ok = r.status === 200 && plainHost(r.url) === h && (await r.text()).includes(g.verify);
                    } catch (e) {
                        ok = false;
                    }
                    console.log(`[안내 글] ${g.name} ${h} 확인 ${ok ? "열림" : "안 열림(건너뜀)"}`);
                    if (!ok) continue;
                }
                to = "https://" + h;
                break;
            }
            if (!to) continue;
            data.domains[g.key] = { ...(data.domains[g.key] || {}), baseUrl: to, updated: new Date(Date.now() + 9 * 3600000).toISOString().substring(0, 10) };
            fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
            if (!summary.changedFiles.includes("domains.json")) summary.changedFiles.push("domains.json");
            summary.domainChanges.push({ name: g.name, from: cur, to, files: ["domains.json"] });
        } catch (e) {
            console.log(`[안내 글] ${g.name} 실패: ${e.message}`);
        }
    }
}

/** 주소가 자동으로 바뀌면 업데이트 내역(changelog.json → 업데이트내역.md)에도 적음 (확장 필터 맨 위 📝 줄) */
function noteDomainChange(site, to) {
    const file = path.join(ROOT, "changelog.json");
    if (!fs.existsSync(file)) return [];
    try {
        const { writeAll, addNote } = require("./changelog.js");
        const data = JSON.parse(fs.readFileSync(file, "utf8"));
        const day = new Date(Date.now() + 9 * 3600000).toISOString().substring(0, 10);
        for (const key of site.noteKeys || [site.key]) addNote(data, key, day, `기본 주소 ${to.replace("https://", "")} 로 자동 변경`);
        fs.writeFileSync(file, JSON.stringify(data, null, 1) + "\n");
        const rel = ["changelog.json", ...writeAll(data, path.join(ROOT, "업데이트내역.md"), ROOT)];
        for (const f of rel) if (!summary.changedFiles.includes(f)) summary.changedFiles.push(f);
        return rel;
    } catch (e) {
        console.log("업데이트 내역 적기 실패:", e.message);
        return [];
    }
}

/** 저장소 안 텍스트 파일에서 옛 주소를 새 주소로 바꾸고, 바뀐 망가요미 확장은 버전을 올림 */
function replaceOrigin(from, to) {
    const changed = [];
    for (const rel of config.replaceIn || []) {
        const file = path.join(ROOT, rel);
        if (!fs.existsSync(file)) continue;
        const text = fs.readFileSync(file, "utf8");
        if (!text.includes(from)) continue;
        fs.writeFileSync(file, text.split(from).join(to));
        changed.push(rel);
    }
    for (const rel of changed.filter((f) => f.endsWith(".js"))) bumpJsVersion(rel);
    for (const f of changed) if (!summary.changedFiles.includes(f)) summary.changedFiles.push(f);
    return changed;
}

function bumpVersion(v) {
    const p = String(v).split(".").map((x) => parseInt(x, 10) || 0);
    while (p.length < 3) p.push(0);
    p[2] += 1;
    return p.join(".");
}

function bumpJsVersion(rel) {
    const file = path.join(ROOT, rel);
    let text = fs.readFileSync(file, "utf8");
    const m = /"version":\s*"([\d.]+)"/.exec(text);
    if (!m) return;
    const next = bumpVersion(m[1]);
    text = text.replace(m[0], `"version": "${next}"`);
    fs.writeFileSync(file, text);
    // 색인 파일이 저장소에 따로 있으면(애니 저장소) 같이 올림
    for (const idxRel of config.indexFiles || []) {
        const idxFile = path.join(ROOT, idxRel);
        if (!fs.existsSync(idxFile)) continue;
        const idx = JSON.parse(fs.readFileSync(idxFile, "utf8"));
        let touched = false;
        for (const e of idx) {
            if (String(e.sourceCodeUrl || "").endsWith("/" + path.basename(rel))) {
                e.version = next;
                touched = true;
            }
        }
        if (touched) {
            fs.writeFileSync(idxFile, JSON.stringify(idx, null, 2) + "\n");
            if (!summary.changedFiles.includes(idxRel)) summary.changedFiles.push(idxRel);
        }
    }
}

// ---------- 2) 확장 동작 점검 ----------
function prefsFor(name) {
    state.prefs[name] = state.prefs[name] || {};
    return state.prefs[name];
}

// depth "alive": 해외(GitHub)에서 막히는 사이트는 목록까지 볼 수 없으니 "사이트가 살아 있는지"만 봄 (2026-11-25 애니24, 사용자 "2번 진행")
// 200 이나 해외 차단 응답(Cloudflare 1005 등 403)이 오면 정상(살아 있음), 연결 실패·5xx·그 밖의 코드는 문제
async function runAlive(item) {
    let base = item.url || "";
    try {
        const d = JSON.parse(fs.readFileSync(path.join(ROOT, "domains.json"), "utf8")).domains[item.key];
        if (d && d.baseUrl) base = d.baseUrl;
    } catch (e) {}
    if (!base) throw new Error("확인할 주소 없음");
    let res;
    let body = "";
    try {
        res = await fetch(base.replace(/\/$/, "") + "/", {
            headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36" },
            redirect: "manual",
            signal: AbortSignal.timeout(20000),
        });
        body = (await res.text()).substring(0, 3000);
    } catch (e) {
        throw new Error(`연결 실패 (${base.replace(/^https?:\/\//, "")}) ${String(e && e.cause && e.cause.code || e && e.message || e).substring(0, 60)}`);
    }
    const host = base.replace(/^https?:\/\//, "");
    if (res.status === 200) return `${host} 열림 (HTTP 200)`;
    const blocked = res.status === 403 && /error code: 10(05|06|09|20)|Sorry, you have been blocked|Access denied/i.test(body);
    if (blocked) return `${host} 살아 있음 (해외 접속 차단 응답 — 목록·회차는 휴대폰에서만 확인 가능)`;
    // 무엇이 왔는지 알 수 있게 Cloudflare 표시·응답 앞부분을 붙임 (2026-12-04)
    const cf = res.headers.get("cf-mitigated") ? ` cf-mitigated=${res.headers.get("cf-mitigated")}` : "";
    const peek = body.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().substring(0, 60);
    throw new Error(`${host} HTTP ${res.status}${res.headers.get("location") ? " → " + res.headers.get("location") : ""}${cf}${peek ? " [" + peek + "]" : ""}`);
}

async function runHealth(item) {
    if (item.depth === "alive") return runAlive(item);
    const { ext } = loadExtension(path.join(ROOT, item.file), prefsFor(item.name));
    const T = 120000;
    const popular = await withTimeout(ext.getPopular(1), T, "목록");
    const list = (popular && popular.list) || [];
    if (!list.length) {
        if (item.allowEmpty) return "목록 비어 있음(정상 범위)";
        throw new Error("목록: 작품 0개");
    }
    if (item.depth === "list") return `목록 ${list.length}개`;
    const first = list[0];
    const detail = await withTimeout(ext.getDetail(first.link), T, "상세");
    const eps = (detail && (detail.chapters || detail.episodes)) || [];
    if (!eps.length) throw new Error(`상세: 회차 0개 (${first.name})`);
    const st = { 0: "연재", 1: "완결" }[detail.status] || "상태 미확인";
    if (item.depth === "detail") return `목록 ${list.length}개, 회차 ${eps.length}개, ${st}`;
    const ep = eps[0];
    if (item.depth === "pages") {
        const pages = await withTimeout(ext.getPageList(ep.url), T, "이미지");
        if (!pages || !pages.length) throw new Error(`이미지 0개 (${first.name} ${ep.name})`);
        return `목록 ${list.length}개, 회차 ${eps.length}개, 이미지 ${pages.length}장, ${st}`;
    }
    const videos = await withTimeout(ext.getVideoList(ep.url), T, "영상");
    if (!videos || !videos.length) throw new Error(`영상 주소 0개 (${first.name} ${ep.name})`);
    if (item.play === false) return `목록 ${list.length}개, 회차 ${eps.length}개, 영상 ${videos.length}개, ${st}`;
    // 영상 주소만이 아니라 영상 서버가 실제로 열어 주는지까지 (2026-12-09, 사용자 "진행" — Javtiful 처럼 영상 서버가 머리글을 바꿔 막는 경우)
    let why = "";
    let abroad = "";
    for (const v of videos.slice(0, 3)) {
        const o = await withTimeout(openVideo(v), 60000, "영상 열기").catch((e) => ({ ok: false, msg: String(e.message || e).substring(0, 60) }));
        if (o.ok) return `목록 ${list.length}개, 회차 ${eps.length}개, 영상 ${videos.length}개(${o.msg}), ${st}`;
        if (o.abroad) abroad = o.msg;
        why = o.msg;
    }
    if (abroad) return `목록 ${list.length}개, 회차 ${eps.length}개, 영상 ${videos.length}개(영상 서버 해외 차단 — 휴대폰에서만 확인), ${st}`;
    throw new Error(`영상 주소는 받았지만 안 열림 [${why}] (${first.name} ${ep.name})`);
}

// 영상 서버에 앞 2바이트만 달라고 하고 머리글만 본 뒤 끊음 (Range 를 무시하고 전체를 보내는 서버도 있음).
// 403 + Cloudflare 접속 거부(해외 차단)면 abroad
async function peekVideo(url, headers) {
    const h = Object.assign({ "Range": "bytes=0-1" }, headers || {});
    if (!Object.keys(h).some((k) => k.toLowerCase() === "user-agent")) h["User-Agent"] = UA;
    const res = await fetch(url, { headers: h, redirect: "follow", signal: AbortSignal.timeout(20000) });
    const type = res.headers.get("content-type") || "";
    let text = "";
    if (res.status >= 400 || /mpegurl|text|json/i.test(type)) text = (await res.text()).substring(0, 4000);
    else await res.body.cancel().catch(() => {});
    const abroad = res.status === 403 && /error code: 10(05|06|09|20)|Access denied|Sorry, you have been blocked/i.test(text);
    return { status: res.status, type, text, url: res.url, abroad };
}

// mp4 는 앞부분, m3u8 은 목록 → (화질 목록이면 첫 화질) → 첫 조각까지
async function openVideo(v) {
    const headers = Object.assign({}, v.headers || {});
    let url = v.url || v.originalUrl;
    if (!/^https?:/.test(url)) return { ok: true, msg: "앱 안 주소" };
    for (let i = 0; i < 4; i++) {
        const r = await peekVideo(url, headers);
        if (r.status !== 200 && r.status !== 206) return { ok: false, abroad: r.abroad, msg: `${i ? "영상 조각" : "영상"} HTTP ${r.status}` };
        if (!/^#EXTM3U/.test(r.text.trim())) {
            if (/text\/html|json/i.test(r.type)) return { ok: false, msg: "영상 대신 화면이 옴" };
            return { ok: true, msg: i ? `HLS 조각 ${r.status}` : `영상 ${r.status}` };
        }
        const line = r.text.split(/\r?\n/).find((l) => l.trim() && !l.startsWith("#"));
        if (!line) return { ok: false, msg: "영상 목록이 비어 있음" };
        url = new URL(line.trim(), r.url || url).href;
    }
    return { ok: false, msg: "영상 목록이 계속 다른 목록을 가리킴" };
}

async function checkHealth() {
    const report = [];
    for (const item of config.health || []) {
        let ok = true;
        let msg;
        try {
            msg = await runHealth(item);
        } catch (e) {
            ok = false;
            msg = String(e && e.message || e).substring(0, 200);
        }
        console.log(`[점검] ${item.name}: ${ok ? "정상" : "문제"} - ${msg}`);
        report.push(`${ok ? "✅" : "❌"} ${item.name}`);
        const prev = state.health[item.name];
        if (prev && prev.ok && !ok) notify(`❌ ${item.name} 고장 의심`, msg, null, "x");
        if (prev && !prev.ok && ok) notify(`✅ ${item.name} 정상으로 돌아옴`, msg, null, "white_check_mark");
        state.health[item.name] = { ok, msg, at: new Date().toISOString(), since: prev && prev.ok === ok ? prev.since : new Date().toISOString() };
    }
    if (!state.healthStarted) {
        state.healthStarted = new Date().toISOString();
        notify(`🩺 ${config.label} 확장 점검 시작`, report.join("\n"), null, "stethoscope");
    }
}

// ---------- 확장이 읽어 가는 상태 요약 (status.json) ----------
// 확장 필터 화면 맨 위에 "주소 · 점검 결과"를 보여 주는 데 쓰인다. key 는 config 의 sites/health 항목에 적은 값.
function writeStatus() {
    const items = {};
    for (const site of config.sites || []) {
        if (!site.key) continue;
        const d = state.domains[site.name];
        if (!d) continue;
        items[site.key] = Object.assign(items[site.key] || {}, { origin: d.origin, domain: d.status, domainSince: d.since });
    }
    for (const h of config.health || []) {
        if (!h.key) continue;
        const r = state.health[h.name];
        if (!r) continue;
        items[h.key] = Object.assign(items[h.key] || {}, { ok: r.ok, msg: r.msg, checkedAt: r.at });
    }
    const prevPath = path.join(stateDir, "status.json");
    const prev = fs.existsSync(prevPath) ? fs.readFileSync(prevPath, "utf8") : "";
    const next = JSON.stringify({ items }, null, 1) + "\n";
    if (prev !== next) fs.writeFileSync(prevPath, next);
}

(async () => {
    if (mode === "all" || mode === "domains") await checkDomains();
    if (mode === "all" || mode === "domains") await checkGuides();
    if (mode === "all" || mode === "domains") await checkPhone();
    if (mode === "all" || mode === "health") await checkHealth();
    writeStatus();
    if (mode === "all") state.lastRun = { mode, at: new Date().toISOString() };
    fs.writeFileSync(statePath, JSON.stringify(state, null, 1) + "\n");
    fs.writeFileSync(path.join(stateDir, "summary.json"), JSON.stringify(summary, null, 1) + "\n");
    console.log("요약:", JSON.stringify(summary));
    // 시간 제한용 타이머가 남아 프로세스가 늦게 끝나지 않도록 바로 종료
    process.exit(0);
})().catch((e) => {
    console.error("오류", e);
    process.exit(1);
});
