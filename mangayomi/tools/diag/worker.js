// 진단 기록·대신 받아 오기 (쓰는 입구만, 읽기는 Cloudflare 관리 통로로). 공개 확장이 쓰므로 비밀값 없음: 크기·형식·하루 횟수 제한.
// 휴대폰 감시(2026-11-30): 매일 예약 실행으로 해외에서 막힌 사이트마다 "지금 주소 첫 화면 받아 와"를 맡기고,
// 휴대폰 결과가 오면 요약(HTTP·최종 주소·진짜 화면 표시·보안 확인 여부)만 sum: 에 저장 → GET /s 로 공개(화면 내용은 비공개 그대로).
const DOMAINS = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/domains.json";
const WATCH = [
  { dk: "tvchak", k: "tvchak", path: "/", mark: "티비착[\\s\\S]*/vod/detail/|/vod/detail/[\\s\\S]*티비착" },
  { dk: "hoohootv", k: "hoohootv", path: "/home", mark: "/detail/" },
  { dk: "anilife", k: "anilife", path: "/", mark: "애니라이프" },
  { dk: "kotbc", k: "kotbc", path: "/", mark: "sister_sites" },
  { dk: "aniweek", k: "aniweek", path: "/", mark: "sister_sites" },
  { dk: "ohli24", k: "ohli24", path: "/", mark: "show-item|애니24" },
];
const CHALLENGE = /<title>\s*Just a moment|cf-chl|cf_chl_opt|gokuProps|awswaf/i;
async function plan(env) {
  let d = {};
  try { d = (await (await fetch(DOMAINS, { cf: { cacheTtl: 0 } })).json()).domains || {}; } catch (e) { return; }
  for (const w of WATCH) {
    const base = String((d[w.dk] || {}).baseUrl || "").replace(/\/+$/, "");
    if (!/^https:\/\//.test(base)) continue;
    const pend = await env.KV.list({ prefix: `t:${w.k}:` });
    let busy = false;
    for (const x of pend.keys) if (await env.KV.get("w:" + x.name.split(":")[2])) busy = true;
    if (busy) continue;
    const id = rnd();
    await env.KV.put(`t:${w.k}:${id}`, JSON.stringify({ url: base + w.path, h: {} }), { expirationTtl: 3 * 86400 });
    await env.KV.put("w:" + id, JSON.stringify({ ...w, base, at: Date.now() }), { expirationTtl: 3 * 86400 });
  }
}
async function summarize(env, id, k, j) {
  const w = await env.KV.get("w:" + id, { type: "json" });
  if (!w) return;
  // 응답에 charset 이 없으면 망가요미가 글자를 Latin-1 로 넘겨 한글이 깨짐(애니라이프) → UTF-8 로 되돌려 표시 글자 확인 (2026-12-04)
  const b = fixUtf8(String(j.b || "")), host = (/^https?:\/\/([^/?#:]+)/i.exec(String(j.u || "")) || [])[1] || "";
  const sum = { t: Date.now(), dk: w.dk, k, base: w.base, s: j.s ?? null, host: host.toLowerCase(), ok: Number(j.s) === 200 && new RegExp(w.mark, "i").test(b),
    challenge: CHALLENGE.test(b.slice(0, 20000)) || (Number(j.s) === 202 && b.length < 3000), len: b.length, ms: j.ms ?? null, e: cut(j.e, 200), a: cut(j.a, 4) };
  await env.KV.put("sum:" + w.dk, JSON.stringify(sum), { expirationTtl: 30 * 86400 });
  await env.KV.delete("w:" + id);
}
function fixUtf8(s) {
  if (!/[\u00c0-\u00ff][\u0080-\u00bf]/.test(s.slice(0, 20000)) || /[^\u0000-\u00ff]/.test(s)) return s;
  try { return new TextDecoder("utf-8", { fatal: false }).decode(Uint8Array.from(s, (c) => c.charCodeAt(0))); } catch (e) { return s; }
}
const H = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
const J = (o, c = 200) => new Response(JSON.stringify(o), { status: c, headers: { ...H, "Content-Type": "application/json" } });
const KEY = /^[a-z0-9_]{2,24}$/;
const cut = (s, n) => String(s ?? "").slice(0, n);
const rnd = () => { const b = new Uint8Array(6); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); };
// 하루 기록 300개(2026-12-01): 같은 계정의 티비룸 열쇠 중계 서버와 무료 KV 쓰기 한도(하루 1,000)를 함께 쓰므로 진단은 약 600번 안으로
async function budget(env, kind, max) {
  const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), k = `n:${kind}:${d}`;
  const n = Number((await env.KV.get(k)) || 0);
  if (n >= max) return false;
  await env.KV.put(k, String(n + 1), { expirationTtl: 172800 });
  return true;
}
async function body(req, max) {
  const t = await req.text();
  if (t.length > max) throw 413;
  try { return JSON.parse(t); } catch (e) { throw 400; }
}
// GitHub 점검 깨우기 (2026-12-04, 사용자 "진행"): GitHub 이 "30분마다" 예약을 몇 시간씩 미뤄서 상태판·주소 확인이 늦음 →
// 이 서버가 정해진 시각에 그 작업들을 바로 시작시킴(workflow_dispatch). 토큰은 서버 비밀값 GH_TOKEN(저장소 Actions 실행 권한만) —
// 없으면 아무것도 안 함. 저장 공간(KV)은 쓰지 않음. :07·:37 = 애니 합친 목록·웹툰 주소 빠른 확인(늦은 하루 점검도 이 작업이 대신 시작),
// :22·:52 = 상태판(앞 작업 결과를 받아 만듦)
const WAKE_CRON = "7,22,37,52 * * * *";
const GH_OWNER = "insid0909-max";
async function wake(env, at) {
  const tok = String(env.GH_TOKEN || "").trim();
  if (!tok) return;
  const min = new Date(at || Date.now()).getUTCMinutes();
  const jobs = min % 30 === 7
    ? [["aniyomi-extensions", "combined-index.yml", "master"], ["aniyomi-manga-extensions", "quick-domains.yml", "main"]]
    : [["my-ext", "status.yml", "main"]];
  await Promise.all(jobs.map(([repo, wf, ref]) => fetch(`https://api.github.com/repos/${GH_OWNER}/${repo}/actions/workflows/${wf}/dispatches`, {
    method: "POST",
    headers: { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json", "User-Agent": "wake", "Content-Type": "application/json" },
    body: JSON.stringify({ ref }),
  }).catch(() => null)));
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname;
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
    const cfg = (await env.KV.get("cfg", { type: "json" })) || { on: true };
    if (p === "/h") return J({ ok: true, on: !!cfg.on });
    if (req.method === "GET" && p === "/s") {
      const l = await env.KV.list({ prefix: "sum:" }), out = {};
      for (const x of l.keys) out[x.name.slice(4)] = await env.KV.get(x.name, { type: "json" });
      return J({ on: !!cfg.on, sites: out });
    }
    if (!cfg.on) return J({ on: false });
    try {
      if (req.method === "POST" && p === "/d") {
        const j = await body(req, 4000), k = cut(j.k, 24);
        if (!KEY.test(k)) return J({ e: "key" }, 400);
        if (!(await budget(env, "d", 300))) return J({ e: "limit" }, 429);
        const rec = { t: Date.now(), k, v: cut(j.v, 16), a: cut(j.a, 16), s: cut(j.s, 40), m: cut(j.m, 700) };
        await env.KV.put(`d:${rec.t}:${k}:${rnd()}`, JSON.stringify(rec), { expirationTtl: 14 * 86400 });
        return J({ ok: true });
      }
      if (req.method === "GET" && p === "/t") {
        const k = u.searchParams.get("k") || "";
        if (!KEY.test(k)) return J({ e: "key" }, 400);
        const l = await env.KV.list({ prefix: `t:${k}:`, limit: 3 }), tasks = [];
        for (const x of l.keys) { const v = await env.KV.get(x.name, { type: "json" }); if (v && v.url) tasks.push({ id: x.name.split(":")[2], url: cut(v.url, 500), h: v.h || {} }); }
        return J({ on: true, tasks });
      }
      const m = /^\/r\/([a-f0-9]{12})$/.exec(p);
      if (req.method === "POST" && m) {
        const k = u.searchParams.get("k") || "", tk = `t:${k}:${m[1]}`;
        if (!KEY.test(k) || !(await env.KV.get(tk))) return J({ e: "no task" }, 404);
        const j = await body(req, 900000);
        await env.KV.put(`r:${m[1]}`, JSON.stringify({ t: Date.now(), k, s: j.s, u: cut(j.u, 500), h: j.h || {}, ms: j.ms, b: cut(j.b, 800000), e: cut(j.e, 300) }), { expirationTtl: 7 * 86400 });
        await env.KV.delete(tk);
        await summarize(env, m[1], k, j);
        return J({ ok: true });
      }
    } catch (e) {
      return J({ e: "bad" }, typeof e === "number" ? e : 400);
    }
    return J({ e: "nf" }, 404);
  },
  async scheduled(event, env, ctx) {
    if (event.cron === WAKE_CRON) return ctx.waitUntil(wake(env, event.scheduledTime));
    const cfg = (await env.KV.get("cfg", { type: "json" })) || { on: true };
    if (cfg.on) ctx.waitUntil(plan(env));
  },
};
