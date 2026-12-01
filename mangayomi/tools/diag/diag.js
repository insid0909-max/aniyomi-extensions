#!/usr/bin/env node
// 진단 기록 읽기·대신 받아 오기 맡기기 (Cloudflare 관리 통로, 토큰은 환경 변수 CLOUDFLARE_API_TOKEN — 저장소에 비밀값 없음)
// 서버 이름은 확장 코드의 DIAG_URL 에서 읽고, 저장 공간은 서버 설정(bindings)에서 찾음.
//   node diag.js list [시간=24] [키]      최근 진단 기록
//   node diag.js task 키 주소 [Referer]    휴대폰 확장에 "이 주소 받아 와" 맡기기 (그 확장 사이트 주소만 받아 줌)
//   node diag.js tasks                     기다리는 일
//   node diag.js result 번호 [파일]        받아 온 결과 (본문은 파일로)
//   node diag.js cancel 번호               맡긴 일 취소
//   node diag.js watch 주소목록키 확장키 주소 표시글자   휴대폰 감시 일 바로 맡기기 (원래는 서버가 매일 06:17 에 맡김)
//   node diag.js sum                       휴대폰 감시 요약(공개 입구 /s)
//   node diag.js on|off                    전체 켜기·끄기
const fs = require("fs"), path = require("path");
const T = process.env.CLOUDFLARE_API_TOKEN;
if (!T) { console.error("CLOUDFLARE_API_TOKEN 없음"); process.exit(1); }
const CF = "https://api.cloudflare.com/client/v4", H = { Authorization: "Bearer " + T };
const dir = path.join(__dirname, "../../javascript/anime/src/ko");
const WURL = process.env.DIAG_URL || fs.readdirSync(dir).map((f) => /DIAG_URL\s*=\s*"([^"]+)"/.exec(fs.readFileSync(path.join(dir, f), "utf8"))?.[1]).find(Boolean);
const api = async (p, o = {}) => { const r = await fetch(CF + p, { ...o, headers: { ...H, ...(o.headers || {}) } }); return r; };
async function ctx() {
  const acc = (await (await api("/accounts")).json()).result[0].id;
  const name = /https:\/\/([^.]+)\./.exec(WURL)[1];
  const st = await (await api(`/accounts/${acc}/workers/scripts/${name}/settings`)).json();
  const ns = st.result.bindings.find((b) => b.type === "kv_namespace").namespace_id;
  return { kv: `/accounts/${acc}/storage/kv/namespaces/${ns}` };
}
const keys = async (c, prefix) => { let out = [], cur = ""; do { const j = await (await api(`${c.kv}/keys?prefix=${encodeURIComponent(prefix)}&limit=1000${cur ? "&cursor=" + cur : ""}`)).json(); out = out.concat(j.result); cur = j.result_info?.cursor || ""; } while (cur); return out; };
const get = async (c, k) => (await api(`${c.kv}/values/${encodeURIComponent(k)}`)).text();
const put = (c, k, v, ttl) => api(`${c.kv}/values/${encodeURIComponent(k)}${ttl ? "?expiration_ttl=" + ttl : ""}`, { method: "PUT", body: v });
const kst = (t) => new Date(t + 9 * 3600e3).toISOString().slice(5, 16).replace("T", " ");
(async () => {
  const [cmd, a, b, c2] = process.argv.slice(2), c = await ctx();
  if (cmd === "list") {
    const since = Date.now() - Number(a || 24) * 3600e3;
    const ks = (await keys(c, "d:")).filter((x) => Number(x.name.split(":")[1]) >= since && (!b || x.name.split(":")[2] === b));
    for (const x of ks) { const r = JSON.parse(await get(c, x.name)); console.log(`${kst(r.t)} ${r.k} ${r.v} [${r.a}] ${r.s}: ${r.m}`); }
    console.log(`(${ks.length}개)`);
  } else if (cmd === "task") {
    const id = [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await put(c, `t:${a}:${id}`, JSON.stringify({ url: b, h: c2 ? (c2.trim().startsWith("{") ? JSON.parse(c2) : { Referer: c2 }) : {} }), 3 * 86400);
    console.log("맡김", id);
  } else if (cmd === "tasks") {
    for (const x of await keys(c, "t:")) console.log(x.name, await get(c, x.name));
  } else if (cmd === "result") {
    const r = JSON.parse(await get(c, `r:${a}`));
    const body = r.b || ""; delete r.b;
    console.log(JSON.stringify({ ...r, 받은때: kst(r.t), 본문길이: body.length }, null, 1));
    if (b) { fs.writeFileSync(b, body); console.log("본문 →", b); } else console.log(body.slice(0, 1500));
  } else if (cmd === "watch") {
    // 예약 실행(매일 06:17)을 기다리지 않고 휴대폰 감시 일을 바로 맡김: watch 주소목록키 확장키 주소 표시글자(정규식)
    const id = [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await put(c, `t:${b}:${id}`, JSON.stringify({ url: c2, h: {} }), 3 * 86400);
    await put(c, `w:${id}`, JSON.stringify({ dk: a, k: b, path: "", mark: process.argv[6] || ".", base: c2, at: Date.now() }), 3 * 86400);
    console.log("감시 맡김", id);
  } else if (cmd === "sum") {
    console.log(JSON.stringify(await (await fetch(WURL + "/s")).json(), null, 1));
  } else if (cmd === "cancel") {
    for (const x of await keys(c, "t:")) if (x.name.endsWith(":" + a)) { await api(`${c.kv}/values/${encodeURIComponent(x.name)}`, { method: "DELETE" }); console.log("취소", x.name); }
  } else if (cmd === "on" || cmd === "off") {
    await put(c, "cfg", JSON.stringify({ on: cmd === "on" }));
    console.log("전체", cmd);
  } else console.log("list|task|tasks|result|cancel|watch|sum|on|off");
})();
