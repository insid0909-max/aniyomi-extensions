// 진단 기록·대신 받아 오기 (쓰는 입구만, 읽기는 Cloudflare 관리 통로로). 공개 확장이 쓰므로 비밀값 없음: 크기·형식·하루 횟수 제한.
const H = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
const J = (o, c = 200) => new Response(JSON.stringify(o), { status: c, headers: { ...H, "Content-Type": "application/json" } });
const KEY = /^[a-z0-9_]{2,24}$/;
const cut = (s, n) => String(s ?? "").slice(0, n);
const rnd = () => { const b = new Uint8Array(6); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); };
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
export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname;
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
    const cfg = (await env.KV.get("cfg", { type: "json" })) || { on: true };
    if (p === "/h") return J({ ok: true, on: !!cfg.on });
    if (!cfg.on) return J({ on: false });
    try {
      if (req.method === "POST" && p === "/d") {
        const j = await body(req, 4000), k = cut(j.k, 24);
        if (!KEY.test(k)) return J({ e: "key" }, 400);
        if (!(await budget(env, "d", 3000))) return J({ e: "limit" }, 429);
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
        return J({ ok: true });
      }
    } catch (e) {
      return J({ e: "bad" }, typeof e === "number" ? e : 400);
    }
    return J({ e: "nf" }, 404);
  },
};
