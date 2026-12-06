// changelog.json → 업데이트내역.md (사람이 읽는 전체 업데이트 내역 페이지)
// 사용: node changelog.js <changelog.json> <업데이트내역.md> (감시 작업이 주소를 바꾸면 자동으로 내역 추가)
// 같은 폴더에 애니요미 전용 페이지(애니요미업데이트내역.md)도 함께 만듦 — 망가요미에만 해당하는 줄("망가요미…"로 시작)은 뺌 (2026-12-06, 사용자 "3 진행")
const fs = require("fs");
const path = require("path");
const APP_FILE = "애니요미업데이트내역.md";

function render(data) {
    const names = data.names || {};
    const rows = [];
    for (const [key, list] of Object.entries(data.items || {})) {
        for (const n of list || []) if (n && n.t) rows.push({ d: n.d || "", t: n.t, name: names[key] || key });
    }
    rows.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
    const out = ["# 업데이트 내역", "", "확장앱 필터 화면 맨 위 📝 줄에는 소스마다 최근 3개가 보입니다. 이 페이지는 전체 내역입니다.", ""];
    let day = null;
    for (const r of rows) {
        if (r.d !== day) {
            day = r.d;
            out.push(`## ${day}`, "");
        }
        out.push(`- **${r.name}**: ${r.t}`);
        const next = rows[rows.indexOf(r) + 1];
        if (!next || next.d !== day) out.push("");
    }
    return out.join("\n");
}

/** 애니요미 전용 내역: 망가요미에만 해당하는 줄을 빼고, 있으면 지금 애니요미 확장 버전(build.gradle.kts extCode)을 맨 위에 */
function renderApp(data, root) {
    const only = { names: data.names, items: {} };
    for (const [key, list] of Object.entries(data.items || {})) only.items[key] = (list || []).filter((n) => n && n.t && !/^망가요미/.test(String(n.t).trim()));
    const body = render(only).split("\n").slice(4);
    const vers = [];
    for (const [mod, label] of [["tvroom", "TVroom(애니·드라마)"], ["livesports", "LiveSports(스포츠·삼성 TV 플러스)"]]) {
        try {
            const m = /val extCode = (\d+)/.exec(fs.readFileSync(path.join(root || ".", "src/ko", mod, "build.gradle.kts"), "utf8"));
            if (m) vers.push(`${label} ${m[1]}`);
        } catch (e) { /* 없는 저장소 */ }
    }
    return [
        "# 애니요미 업데이트 내역",
        "",
        "애니요미 앱에 해당하는 내역만 모았어요(망가요미에만 해당하는 줄은 뺌). 확장 필터 맨 위 📝 줄에는 소스마다 최근 3개가 보여요.",
        ...(vers.length ? ["", `지금 최신 버전: ${vers.join(" · ")} — 애니요미 확장 화면의 버전 숫자가 이보다 작으면 업데이트하세요.`] : []),
        "",
        ...body,
    ].join("\n");
}

/** 전체 내역과 애니요미 전용 내역을 함께 씀 → 쓴 파일 이름들 */
function writeAll(data, mdFile, root) {
    fs.writeFileSync(mdFile, render(data));
    const app = path.join(path.dirname(mdFile), APP_FILE);
    fs.writeFileSync(app, renderApp(data, root || path.dirname(mdFile)));
    return [path.basename(mdFile), APP_FILE];
}

/** 새 내역을 맨 앞에 넣음 (같은 날 같은 글은 한 번만) */
function addNote(data, key, date, text) {
    data.items = data.items || {};
    const list = (data.items[key] = data.items[key] || []);
    if (!list.some((n) => n.d === date && n.t === text)) list.unshift({ d: date, t: text });
    return data;
}

module.exports = { render, renderApp, writeAll, addNote, APP_FILE };

if (require.main === module) {
    const data = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
    writeAll(data, process.argv[3]);
}
