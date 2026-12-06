#!/usr/bin/env node
// 색인(anime_index.json)의 baseUrl 을 주소 목록(domains.json)과 맞춤 (2026-12-06, 후후티비 웹뷰가 작품 대신 홈으로 가던 일)
// 망가요미는 작품 화면의 "웹뷰" 버튼에 확장이 지금 쓰는 주소가 아니라, 설치·업데이트 때 색인에서 받아 둔 baseUrl 을 씀(추정) →
// 주소가 바뀌어도 색인이 옛 주소면 옛 주소로 열려 새 주소 홈으로 넘어감. 버전은 올리지 않음(새로 설치하거나 다음 업데이트 때 반영).
// 사용: node syncbase.js anime_index.json domains.json 확장폴더  → 바꾼 게 있으면 "CHANGED" 와 "바꿈 이름 옛주소 → 새주소"
"use strict";
const fs = require("fs");
const path = require("path");
const [indexFile, domainsFile, srcDir] = process.argv.slice(2);
const raw = fs.readFileSync(indexFile, "utf8");
const index = JSON.parse(raw);
const domains = (JSON.parse(fs.readFileSync(domainsFile, "utf8")).domains) || {};
const keyOf = (file) => {
    try {
        const s = fs.readFileSync(path.join(srcDir, file), "utf8");
        const m = /DIAG_KEY = "([a-z0-9_]+)"/.exec(s) || /listedDomain\([^,]*,\s*"([a-z0-9_]+)"/.exec(s);
        return m ? m[1] : "";
    } catch (e) {
        return "";
    }
};
const out = [];
for (const e of index) {
    const file = String(e.sourceCodeUrl || "").split("?")[0].split("/").pop();
    if (!file) continue;
    const d = domains[keyOf(file)] || domains[file.replace(/\.js$/, "")];
    const to = d && String(d.baseUrl || "").replace(/\/+$/, "");
    if (!to || !/^https:\/\/[a-z0-9.-]+$/i.test(to) || to === String(e.baseUrl || "").replace(/\/+$/, "")) continue;
    out.push(`바꿈 ${e.name} ${e.baseUrl} → ${to}`);
    e.baseUrl = to;
}
if (out.length) {
    fs.writeFileSync(indexFile, JSON.stringify(index, null, 2) + (raw.endsWith("\n") ? "\n" : ""));
    console.log("CHANGED\n" + out.join("\n"));
} else console.log("같음");
