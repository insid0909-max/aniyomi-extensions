const mangayomiSources = [{
    "name": "후후티비",
    "lang": "ko",
    "baseUrl": "https://aio.hoohootv483.xyz",
    "apiUrl": "",
    "iconUrl": "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/src/ko/tvroom/res/mipmap-xxhdpi/tv_icon.png",
    "typeSource": "single",
    "itemType": 1,
    "isNsfw": false,
    "hasCloudflare": false,
    "version": "0.2.32",
    "dateFormat": "",
    "dateFormatLocale": "",
    "pkgPath": "anime/src/ko/hoohootv.js"
}];
const HH_UA="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
const HH_CATS=[["TV 전체","/tv/all"],["드라마","/tv/드라마"],["예능","/tv/Reality"],["토크쇼","/tv/Talk"],["TV 코미디","/tv/코미디"],["TV 애니메이션","/tv/애니메이션"],["TV 다큐멘터리","/tv/다큐멘터리"],["키즈","/tv/Kids"],["영화 전체","/movie/all"],["영화 - 액션","/movie/액션"],["영화 - 코미디","/movie/코미디"],["영화 - 스릴러","/movie/스릴러"],["영화 - 로맨스","/movie/로맨스"],["영화 - 공포","/movie/공포"],["영화 - 범죄","/movie/범죄"],["영화 - 애니메이션","/movie/애니메이션"],["영화 - 다큐멘터리","/movie/다큐멘터리"]];
const first=(n,s)=>{const a=n?n.select(s):[];return a.length?a[0]:null},attr=(n,k)=>String(n?.attr(k)||"").trim(),text=n=>String(n?.text||"").replace(/\s+/g," ").trim(),decode=s=>String(s||"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#0?39;/g,"'").replace(/\\\//g,"/"),origin=u=>/^https?:\/\/[^/?#]+/i.exec(String(u||""))?.[0]||"",site=u=>/^https:\/\/[a-z][a-z0-9]{1,7}\.hoohootv\d{2,}\.[a-z]{2,6}$/i.test(String(u));
function absolute(b,v){const u=decode(v).trim();if(/^https?:\/\//i.test(u))return u;if(u.startsWith("//"))return "https:"+u;if(!u||u.startsWith("#")||/^[a-z][a-z0-9+.-]*:/i.test(u))return "";const o=origin(b),p=u.startsWith("/")?u:b.slice(o.length).replace(/[?#].*$/,"").replace(/[^/]*$/,"")+u,a=[];for(const x of p.split("/")){if(x==="..")a.pop();else if(x&&x!==".")a.push(x)}return o+"/"+a.join("/")}
function detail(u){const m=/\/detail\/([A-Za-z0-9_-]+)\/?/.exec(String(u||""));if(!m)throw Error("작품 주소 오류");return "/detail/"+m[1]+"/"}
function date(s){const m=/(20\d{2})[-.](\d{1,2})[-.](\d{1,2})/.exec(String(s||""));if(!m)return null;const t=Date.UTC(+m[1],+m[2]-1,+m[3]),d=new Date(t);return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3]?String(t-32400000):null}
function episodes(html){const m=/<script\b(?=[^>]*\bid\s*=\s*["']episodes-data["'])[^>]*>([\s\S]*?)<\/script\s*>/i.exec(html);if(!m)throw Error("회차 JSON(episodes-data)이 없습니다.");let d;try{d=JSON.parse(m[1])}catch(_){throw Error("회차 JSON 형식 오류")}const map=new Map();for(const k of Object.keys(d||{}))for(const e of Array.isArray(d[k])?d[k]:[]){if(e.episode==null)continue;const season=Number(k)||1,episode=String(e.episode),day=date(e.date)||date(e.label),id=season+":"+episode,old=map.get(id);if(!old||(!old.date&&day))map.set(id,{season,episode,label:String(e.label||episode+"화"),date:day})}return [...map.values()].sort((a,b)=>a.season-b.season||Number(a.episode)-Number(b.episode)||a.episode.localeCompare(b.episode))}
function jwObserve(){let done=false,n=0,play=false,last="";const urls=[],tracks=[],children=[],timeline=[],errors=[],started=Date.now();const cut=u=>String(u||"").split(/[?#]/)[0],err=(stage,e)=>{const s=stage+": "+String(e?.name||"Error")+" "+String(e?.message||e||"");if(!errors.includes(s)&&errors.length<8)errors.push(s)};function state(){const frames=[];for(const f of document.querySelectorAll("iframe")){const o={src:cut(f.src),url:"",readyState:"",access:""};try{const w=f.contentWindow;if(w){o.url=cut(w.location.href);o.readyState=w.document.readyState;o.access="same-origin"}else o.access="no-window"}catch(e){o.access=e.name||"restricted"}frames.push(o);if(frames.length>=4)break}return {url:cut(location.href),readyState:String(document.readyState||""),title:String(document.title||"").slice(0,80),referrer:cut(document.referrer),topLevel:window===window.top,scriptCount:document.scripts?.length||0,frameCount:document.querySelectorAll("iframe").length,frames}}
try{window.addEventListener("error",e=>err("JS",e.error||{name:"Error",message:e.message}));window.addEventListener("unhandledrejection",e=>err("Promise",e.reason))}catch(e){err("listeners",e)}
function add(u,explicit){try{u=new URL(String(u||""),location.href).href;if(!/^https?:/.test(u))return;const p=u.split(/[?#]/)[0];if((/\.m3u8$/i.test(p)||explicit)&&!urls.some(x=>x.url===u))urls.push({url:u,explicit:!!explicit});const m=/[?&]mu=([^&]+)/i.exec(u);if(m)add(decodeURIComponent(m[1].replace(/\+/g," ")),false)}catch(e){err("URL",e)}}
function item(x){if(!x)return;add(x.file,x.type==="hls");for(const s of x.sources||[])add(s.file,s.type==="hls"||/mpegurl/i.test(s.type||""));for(const t of x.tracks||[])if(/^(?:captions|subtitles)$/.test(t.kind||"")){try{const u=new URL(t.file,location.href).href;if(/^https?:/.test(u)&&!tracks.some(x=>x.file===u))tracks.push({file:u,label:String(t.label||"자막")})}catch(e){err("subtitle",e)}}}
function tick(){if(done)return;n++;let jw=false;try{if(typeof jwplayer==="function"){const p=jwplayer();jw=!!p;if(p){item(p.getPlaylistItem&&p.getPlaylistItem());for(const x of p.getPlaylist&&p.getPlaylist()||[])item(x);if(!play&&p.setMute&&p.play){play=true;p.setMute(true);p.play()}}}}catch(e){err("JW",e)}try{for(const v of document.querySelectorAll("video")){add(v.currentSrc,false);add(v.src,false);if(!v.__hhPlay){v.__hhPlay=true;v.muted=true;const p=v.play();if(p&&p.catch)p.catch(e=>err("video play",e))}}for(const s of document.querySelectorAll("video source[src]"))add(s.src,/mpegurl/i.test(s.type||""));for(const e of performance.getEntriesByType("resource"))add(e.name,false);for(const f of document.querySelectorAll("iframe")){const u=f.src;if(/^https?:/.test(u)&&!children.includes(u))children.push(u)}}catch(e){err("scan",e)}let page;try{page=state();const key=JSON.stringify([page.url,page.readyState,page.title,page.frameCount,jw]);if(key!==last){last=key;timeline.push({ms:Date.now()-started,url:page.url,readyState:page.readyState});if(timeline.length>6)timeline.shift()}}catch(e){err("state",e);page={url:cut(location.href),readyState:"state-error"}}if((urls.length||n>=35)&&window.flutter_inappwebview&&window.flutter_inappwebview.callHandler){done=true;window.flutter_inappwebview.callHandler("setResponse",JSON.stringify({urls:urls.slice(0,4),subtitles:tracks.slice(0,8),children:children.slice(0,4),ua:navigator.userAgent,jw,videoCount:document.querySelectorAll("video").length,page,timeline,errors}));return}if(n<40)setTimeout(tick,350)}tick()}
// ── 보안 확인 공통 (2026-11-29, 티비착 방식): Cloudflare "Just a moment"·AWS 보안확인(202) 화면이면
// 숨은 웹뷰로 같은 주소를 열어 통과시키고(통과 쿠키는 앱 통신과 같이 씀) 진짜 화면 글을 받는다. 매번 시간 제한 안에서만, 한 번에 하나만.
const SEC_RE = /<title>\s*Just a moment|id=["']cf-chl|challenge-platform|cf_chl_opt|awswaf|AwsWafIntegration|gokuProps/i;
function secIs(code, body) {
    code = Number(code); body = String(body || "");
    if (SEC_RE.test(body)) return true;
    if (code === 202 && body.length < 3000) return true;
    return code === 403 && (body.length < 30000 || /cloudflare|cf-ray/i.test(body));
}
function secKind(code, body) {
    body = String(body || "");
    return /awswaf|AwsWaf|gokuProps/i.test(body) || Number(code) === 202 ? "AWS 보안 확인" : /Just a moment|cf-chl|challenge-platform|cf_chl/i.test(body) ? "Cloudflare 보안 확인" : "접근 막힘";
}
let SEC_BUSY = null;
async function secPass(url, waitMs) {
    if (typeof evaluateJavascriptViaWebview !== "function") return null;
    if (SEC_BUSY) { try { await SEC_BUSY; } catch (e) { /* 앞 통과 실패 */ } }
    const re = SEC_RE.source.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const script = "(function(){var R=new RegExp('" + re + "','i'),done=false;function ok(h){return h&&h.length>3000&&!R.test(h);}" +
        "function send(h){if(done)return;done=true;window.flutter_inappwebview.callHandler('setResponse',h);}" +
        "function f(){var h=document.documentElement.outerHTML;if(ok(h)){send(h);return true;}return false;}" +
        "if(f())return;var n=0,t=setInterval(function(){if(done||f()){clearInterval(t);return;}n++;" +
        "if(n%5===0&&window.fetch){fetch(location.href,{credentials:'include'}).then(function(r){return r.text();})" +
        ".then(function(h){if(ok(h)){clearInterval(t);send(h);}}).catch(function(){});}},300);})();";
    const ms = Math.max(3000, waitMs || 15000);
    const job = (async () => {
        try {
            const timeout = new Promise((ok) => setTimeout(() => ok(null), ms));
            const r = await Promise.race([evaluateJavascriptViaWebview(url, {}, [script], Math.ceil(ms / 1000)), timeout]);
            const h = r == null ? "" : String(r);
            return h.length > 3000 && !SEC_RE.test(h) ? h : null;
        } catch (e) {
            return null;
        }
    })();
    SEC_BUSY = job;
    try { return await job; } finally { if (SEC_BUSY === job) SEC_BUSY = null; }
}
class DefaultExtension extends MProvider{
pref(k,d=""){try{const sp=new SharedPreferences(),v=sp.getString("hh_"+k,"");if(v!==""&&v!=null)return String(v);if(["domain","auto","quality"].indexOf(k)<0)return d;const g=sp.get("hh_"+k);return String(g??d)}catch(_){return d}}
save(k,v){try{new SharedPreferences().setString("hh_"+k,String(v))}catch(_){}}
getBaseUrl(){const m=this.pref("domain").trim().replace(/\/+$/,"");if(m&&!site(m))throw Error("후후티비의 https 주소를 입력해 주세요.");const a=this.pref("auto_domain");return m||this._site||(site(a)?a:mangayomiSources[0].baseUrl)}
get client(){return this._client||(this._client=new Client({timeout:6,connectTimeout:4}))}
getHeaders(u){const o=origin(u)||this.getBaseUrl();return {"User-Agent":HH_UA,Referer:o+"/"}}
async request(u,r){const h={Referer:r||this.getBaseUrl()+"/"};try{return await this.client.get(u,h)}catch(_){if(/timeout|timed out|redirect/i.test(String((_&&_.message)||_)))throw _;return this.client.get(u,{...h,"User-Agent":webUa()||HH_UA})}}
async adopt(u){if(!site(u))return false;const r=await this.request(u+"/home",u+"/");if(Number(r.statusCode)!==200||!String(r.body).includes("/detail/"))return false;this._site=u;this.save("auto_domain",u);this._cache?.clear();return true}
async discover(){if(this.pref("auto","true")==="false"||Date.now()-Number(this.pref("discover_at","0"))<60000)return false;this.save("discover_at",Date.now());const c=[];try{const r=await this.client.get("https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/domains.json",{}),u=String(JSON.parse(String(r.body||"{}")).domains?.hoohootv?.baseUrl||"").replace(/\/+$/,"");if(site(u))c.push(u)}catch(_){}try{const r=await this.request("https://telegra.ph/%ED%9B%84%ED%9B%84%ED%8B%B0%EB%B9%84-%EC%B5%9C%EC%8B%A0-%EC%A3%BC%EC%86%8C-09-03");for(const u of String(r.body||"").match(/https:\/\/[a-z][a-z0-9]{1,7}\.hoohootv\d{2,}\.[a-z]{2,6}/gi)||[])c.push(u.toLowerCase())}catch(_){}for(const u of [...new Set(c)].slice(0,4))if(u!==this.getBaseUrl()&&await this.adopt(u)){if(this.pref("domain").trim())this.save("domain",u);return true}return false}
async html(p,page=1){let r;const U=this.getBaseUrl()+String(p).replace(/[^\x00-\x7f]+/g,encodeURIComponent);if(this.gateOn(U)){const g0=await this.gatePage(U,true);if(g0.html)return g0.html}try{r=await this.request(U)}catch(_){const em=String((_&&_.message)||_);if(/timeout|timed out/i.test(em))throw Error(AUTH_SLOW+" [목록·작품 · "+U.replace(/^https?:\/\//,"").split("?")[0].substring(0,50)+"]");if(/redirect/i.test(em)){this.save("gate_at",Date.now());const g=await this.gatePage(U);if(g.html)return g.html;throw Error("후후티비 작품 화면을 받지 못했어요(사이트가 다른 주소로 계속 넘김). 웹뷰로 이 작품을 한 번 연 뒤 다시 불러오세요. [넘김 "+g.hops.join(" → ").substring(0,110)+"]")}if(await this.discover())return this.html(p,page);throw Error("후후티비 연결 실패. 현재 주소를 확인해 주세요. ["+em.replace(/\s+/g," ").substring(0,90)+"]")}let s=Number(r.statusCode),b=String(r.body||"");if(s===451)throw Error("HTTP 451: 접근이 제한되었습니다.");if(secIs(s,b)){const w=await secPass(U,15000);if(w)return w;try{const r2=await this.request(U);s=Number(r2.statusCode);b=String(r2.body||"")}catch(_){}if(secIs(s,b))throw Error(secKind(s,b)+"을 자동으로 마치지 못했어요. 오른쪽 위 지구본(웹뷰)으로 한 번 열었다 닫은 뒤 다시 불러오세요. [목록·작품 · HTTP "+s+" · "+U.replace(/^https?:\/\//,"").split("?")[0].substring(0,50)+"]")}if(s===404&&page>1)return "";if(s>=500&&await this.discover())return this.html(p,page);if(s!==200)throw Error("후후티비 HTTP "+s);return b}
cards(h){const out=[],seen=new Set(),hit=this.cards0(h,out,seen);if(out.length)return out;for(const a of new Document(h).select("a[href*='/detail/']")){const i=first(a,"img");if(!i)continue;let link;try{link=detail(attr(a,"href"))}catch(_){continue}const name=attr(i,"alt")||attr(a,"title");if(!name||seen.has(link))continue;seen.add(link);out.push({name,link,imageUrl:absolute(this.getBaseUrl()+"/",attr(i,"data-src")||attr(i,"src"))})}return out}
cards0(h,out,seen){for(const box of new Document(h).select("li")){const a=first(box,"a.thumb[href*='/detail/']")||first(box,"a[href*='/detail/']"),i=first(a,"img");if(!a||!i)continue;let link;try{link=detail(attr(a,"href"))}catch(_){continue}const name=text(first(box,".subject a"))||attr(i,"alt")||attr(a,"title");if(!name||seen.has(link))continue;seen.add(link);out.push({name,link,imageUrl:absolute(this.getBaseUrl()+"/",attr(i,"data-src")||attr(i,"src"))})}return out}
async listing(p,n){if(!Number.isSafeInteger(n)||n<1)throw Error("목록 페이지 오류");const c=this._cache||(this._cache=new Map()),k=p+"|"+n,h=c.get(k);if(h&&Date.now()-h.t<300000)return h.v;const b=await this.html(p+(p.includes("?")?"&":"?")+"page="+n,n),list=this.cards(b),v={list,hasNextPage:list.length>0&&[...b.matchAll(/[?&](?:amp;)?page=(\d+)/g)].some(m=>+m[1]>n)};if(list.length){c.set(k,{t:Date.now(),v});if(c.size>20)c.delete(c.keys().next().value)}return v}
get supportsLatest(){return true}
getPopular(n){const i=Number(this.pref("popular","-1"));return this.listing(HH_CATS[i]?.[1]||"/popular",n)}
getLatestUpdates(n){const i=Number(this.pref("latest","-1"));return this.listing(HH_CATS[i]?.[1]||"/tv/all",n)}
async search(q,n,f){q=String(q||"").trim();const m=/^(?:https?:\/\/)?([a-z][a-z0-9]{1,7}\.hoohootv\d{2,}\.[a-z]{2,6})(\/[^#]*)?$/i.exec(q);if(m){if(!await this.adopt("https://"+m[1]))throw Error("새 주소에서 작품 목록을 확인하지 못했습니다.");this.save("domain","https://"+m[1]);if((m[2]||"").startsWith("/detail/")){if(n>1)return {list:[],hasNextPage:false};const d=await this.getDetail(m[2]);return {list:[{name:d.name,link:d.link,imageUrl:d.imageUrl}],hasNextPage:false}}return this.getPopular(n)}if(q)return this.listing("/search?sfl=common_title%7C%7Cseason_title%7C%7Ctag_title&sop=and&query="+encodeURIComponent(q),n);const state=t=>Number((f||[]).find(x=>x.type===t)?.state)||0,i=Math.max(0,Math.min(state("category"),HH_CATS.length-1)),r=state("rule");if(r===1)this.save("popular",i);if(r===2)this.save("latest",i);if(r===3||r===5)this.save("popular",-1);if(r===4||r===5)this.save("latest",-1);return this.listing(HH_CATS[i][1],n)}
async getDetail(u){const p=detail(u),h=await this.html(p),d=new Document(h),name=(attr(first(d,"meta[property='og:title']"),"content")||text(first(d,".share-title h1"))).replace(/\s*-\s*후후티비\s*$/,"").trim(),a=episodes(h);if(!name||!a.length)throw Error("작품 또는 회차 정보를 읽지 못했습니다.");const movie=a.length===1&&!a[0].date&&(!String(a[0].episode||"").trim()||Number(a[0].episode)===0||d.select(".share-title .datetime-hit a[href*='/movie/']").length>0||new RegExp("(^|[^0-9])"+String(a[0].episode).trim().replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"($|[^0-9])").test(name)),multi=new Set(a.map(e=>e.season)).size>1,list=a.map((e,i)=>({name:movie?"1. 본편":i+1+". "+e.label,url:p+"?season="+e.season+"&episode="+encodeURIComponent(e.episode),dateUpload:e.date,scanlator:multi?"시즌"+e.season:""})).reverse(),latest=Math.max(0,...a.map(e=>Number(e.date)||0));return {name,link:p,imageUrl:absolute(this.getBaseUrl()+"/",attr(first(d,"meta[property='og:image']"),"content")),description:text(first(d,".overview")),genre:d.select(".share-title .datetime-hit a").map(text).filter(Boolean),status:movie?1:latest?(Date.now()-latest<21*86400000?0:1):5,episodes:list,chapters:list}}
async castVideo(t, e, r) {
    if ("function" != typeof createHlsProxyUrl)
      throw new Error(
        "후후티비 재생에는 HLS 프록시를 지원하는 최신 Mangayomi가 필요합니다. 앱을 업데이트해 주세요.",
      );
    let s;
    try {
      s = JSON.parse(
        /window\.TVP_CONFIG\s*=\s*(\{[^\n]*?\})\s*;/.exec(t)?.[1] || "",
      );
    } catch (t) {
      throw new Error("플레이어 설정을 읽지 못했습니다.");
    }
    if (
      !s.id ||
      "e" !== s.pathType ||
      !/^every[1-9]\.poorcdn\.com$/.test(s.host || "") ||
      !/^[a-f0-9]{32}$/.test(s.contentId || "")
    )
      throw new Error("지원하지 않는 후후티비 재생 설정입니다.");
    const i = e.replace(/^(https?:\/\/[^/]+).*/, "$1"),
      a = {
        "User-Agent": HH_UA,
        Referer: i + "/",
        Origin: i,
        Accept: "*/*",
      },
      n = async (t, e, r = {}) => {
        const s = await this.client.post(
          t,
          { ...a, "Content-Type": "application/json", ...r },
          e,
        );
        if (200 !== s.statusCode)
          throw new Error(`재생권 요청에 실패했습니다 (HTTP ${s.statusCode}).`);
        try {
          return JSON.parse(s.body);
        } catch (t) {
          throw new Error("재생권 응답을 읽지 못했습니다.");
        }
      },
      o = await n(
        i + "/player/api/cast.php",
        { id: String(s.id) },
        { "X-Player-Cast": "1" },
      ),
      c = "https://" + s.host;
    if (
      1 !== o?.version ||
      String(o.server) !== String(s.server) ||
      o.contentId !== s.contentId ||
      o.origin !== c ||
      o.registerUrl !== c + "/v/cast-register" ||
      "string" != typeof o.grant ||
      !o.grant.startsWith("r1.") ||
      o.grant.length > 384
    )
      throw new Error("올바른 재생권이 아닙니다.");
    const l = await n(o.registerUrl, { cast_grant: o.grant });
    if (
      !0 !== l?.ok ||
      l.contentId !== s.contentId ||
      "string" != typeof l.token ||
      !/^p1\.[A-Za-z0-9_.-]+$/.test(l.token) ||
      l.token.length > 384
    )
      throw new Error("재생권 등록에 실패했습니다.");
    const p = `${c}/v/e/${s.contentId}/c.html?cast=${encodeURIComponent(l.token)}`,
      h = await hhProxy(p, a);
    if ("string" != typeof h || !/^http:\/\/127\.0\.0\.1:\d+\//.test(h))
      throw new Error(
        "HLS 프록시를 시작하지 못했습니다. Mangayomi를 업데이트해 주세요.",
      );
    return [
      {
        url: h,
        originalUrl: p,
        quality: "자동 (HLS)",
        headers: a,
        subtitles: r,
      },
    ];
  }
safeUrl(u){return String(u||"").split(/[?#]/)[0].replace(/^(https?:\/\/)[^/@]+@/i,"$1").replace(/\/[A-Za-z0-9_.~-]{20,}/g,"/[id]").slice(0,140)}
safeError(e){return String(e?.message||e||"").replace(/https?:\/\/[^\s"'<>]+/gi,"[URL 생략]").replace(/\b(?:t|sig|token|grant|key|cast)=[^&\s]+/gi,"[인증값 생략]").replace(/\b[pr]1\.[A-Za-z0-9_.-]+/g,"[재생권 생략]").replace(/\s+/g," ").slice(0,180)}
responseKind(r){const b=String(r?.body||"").trim();if(b.startsWith("#EXTM3U"))return "HLS";if(/^<!doctype\s+html|^<html|<head\b|<body\b/i.test(b))return "HTML";if(/^[\[{]/.test(b))return "JSON";const h=r?.headers||{},raw=String(Object.entries(h).find(([k])=>k.toLowerCase()==="content-type")?.[1]||"").split(";")[0].trim();return /^[\w.+-]+\/[\w.+-]+$/.test(raw)?raw:"기타"}
isJw(u){return /^https:\/\/(?:[a-z0-9-]+\.)*(?:jwpcdn\.net\/video\/embed|creatorofvideo\.com\/play)\//i.test(String(u))}
mediaCandidates(body,page,doc){const out=[],seen=new Set(),add=(value,explicit=false)=>{const u=absolute(page,value),p=u.split(/[?#]/)[0];if(!/^https?:\/\//i.test(u)||/\.(?:js|css|png|jpe?g|webp|svg|vtt|srt)$/i.test(p)||(!explicit&&!/\.m3u8$/i.test(p))||seen.has(u))return;seen.add(u);out.push(u)};for(const n of doc.select("[data-m3u8]"))add(attr(n,"data-m3u8"),true);for(const n of doc.select("video[src],source[src]"))add(attr(n,"src"),/^application\/(?:x-mpegurl|vnd\.apple\.mpegurl)(?:;|$)/i.test(attr(n,"type")));const s=decode(body);for(const m of s.matchAll(/https?:\/\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/gi))add(m[0]);if(this.isJw(page))for(const m of s.matchAll(/[?&]mu=([^&"'\s<>\\]+)/gi)){try{add(decodeURIComponent(m[1].replace(/\+/g," ")))}catch(_){}}return out.slice(0,4)}
async playbackSession(frame,page){let data;try{data=JSON.parse(decode(attr(frame,"data-session1")))}catch(_){throw Error("재생 세션 JSON 오류")}if(!data?.idx)throw Error("재생 세션 idx가 없습니다.");const o=origin(page),h={...this.getHeaders(page),Referer:page,Origin:o,"Content-Type":"application/json",Accept:"application/json"},r=await this.client.post(o+"/api/create_session.php",h,data);if(Number(r.statusCode)!==200)throw Error("재생 세션 HTTP "+r.statusCode);let s;try{s=JSON.parse(r.body)}catch(_){throw Error("재생 세션 응답 오류")}if(!s?.success||!/^https:\/\//.test(String(s.player_url||"")))throw Error("재생 세션 생성 실패");const url=String(s.player_url)+(s.player_url.includes("?")?"&":"?")+"t="+encodeURIComponent(s.t??"")+"&sig="+encodeURIComponent(s.sig??"");return {url,referer:page,subtitles:typeof data.vtt==="string"&&/^https?:\/\//.test(data.vtt)?[{file:data.vtt,label:"자막"}]:[]}}
async directVideo(url,page,subs,ua=HH_UA){const h={"User-Agent":ua,Referer:page,Origin:origin(page),Accept:"*/*"},r=await this.client.get(url,h),body=String(r.body||"").trim();if(Number(r.statusCode)!==200||!body.startsWith("#EXTM3U"))throw Error("HLS 확인 HTTP "+r.statusCode+" / 응답 "+this.responseKind(r));const out=[{url,originalUrl:url.replace(/#.*$/,"")+"#download.m3u8",quality:"자동 (HLS)",headers:h,subtitles:subs}],lines=body.split(/\r?\n/);for(let i=0;i<lines.length-1;i++){if(!lines[i].startsWith("#EXT-X-STREAM-INF:"))continue;const n=/RESOLUTION=\d+x(\d+)/.exec(lines[i])?.[1];let j=i+1;while(j<lines.length&&!lines[j].trim())j++;if(j<lines.length&&!lines[j].startsWith("#")){const u=absolute(url,lines[j].trim());if(u)out.push({url:u,originalUrl:u.replace(/#.*$/,"")+"#download.m3u8",quality:n?n+"p":"화질 "+j,headers:h,subtitles:subs})}}const want=this.pref("quality","자동");return want==="자동"?out:out.filter(x=>x.quality===want).concat(out.filter(x=>x.quality!==want))}
async observeJw(item){if(typeof evaluateJavascriptViaWebview!=="function")throw Error("앱 웹뷰 실행 기능 없음");const raw=await evaluateJavascriptViaWebview(item.url,{Referer:item.referer},["("+jwObserve.toString()+")();"],16);let r;try{r=typeof raw==="string"?JSON.parse(raw):raw;if(typeof r==="string")r=JSON.parse(r)}catch(_){throw Error("JW 웹뷰 응답 JSON 오류")}if(!r||!Array.isArray(r.urls))throw Error("JW 웹뷰 응답 없음");return r}
recordPage(r,record){for(const t of Array.isArray(r.timeline)?r.timeline.slice(-4):[])record("로딩이력",t.url,"ms "+Number(t.ms||0)+" / "+String(t.readyState||"미수신"));const p=r.page||{};for(const f of Array.isArray(p.frames)?p.frames.slice(0,3):[])record("프레임",f.url||f.src,"접근 "+String(f.access||"미수신")+" / 상태 "+String(f.readyState||"미수신")+" / src "+this.safeUrl(f.src));for(const e of Array.isArray(r.errors)?r.errors.slice(-2):[])record("JS오류","",e);record("관찰종료문서",p.url||"(주소 미수신)","상태 "+String(p.readyState||"미수신")+" / 제목 "+String(p.title||"없음")+" / top "+String(p.topLevel??"미수신")+" / scripts "+String(p.scriptCount??"미수신")+" / frames "+String(p.frameCount??"미수신"))}
async getVideoList(u){const p=detail(u),q=/\?([^#]*)/.exec(String(u))?.[1]||"",path=p+(q?"?"+q:""),page=this.getBaseUrl()+path,logs=[],record=(stage,url,message)=>{logs.push(stage+" "+this.safeUrl(url)+" · "+this.safeError(message));if(logs.length>16)logs.shift();this.save("playback_diag",logs.join("\n"))};this.save("playback_diag","");let body;try{body=await this.html(path)}catch(e){record("회차",page,e);throw this.playbackError(logs)}const queue=[{url:page,body,referer:this.getBaseUrl()+"/",subtitles:[]}],queued=new Set([page]),seen=new Set(),mediaSeen=new Set(),enqueue=x=>{if(queue.length<12&&!queued.has(x.url)){queued.add(x.url);queue.push(x)}};let observed=false;for(let i=0;i<queue.length&&i<6;i++){if(this.__deadline&&Date.now()>this.__deadline-5000){record("시간",page,"앱 제한 40초 앞 — 중단");break}const item=queue[i];if(seen.has(item.url))continue;seen.add(item.url);let b=item.body;try{if(b===undefined){const r=await this.client.get(item.url,{...this.getHeaders(item.referer),Referer:item.referer,Origin:origin(item.referer)});record("플레이어",item.url,"HTTP "+r.statusCode+" / 응답 "+this.responseKind(r));if(Number(r.statusCode)!==200)continue;b=String(r.body||"")}}catch(e){record("플레이어",item.url,e);continue}let doc;try{doc=new Document(b)}catch(e){record("문서",item.url,e);continue}for(const frame of doc.select("iframe").slice(0,6)){if(attr(frame,"data-session1")){try{enqueue(await this.playbackSession(frame,item.url))}catch(e){record("세션",item.url,e)}}const target=absolute(item.url,attr(frame,"data-src")||attr(frame,"src"));if(target)enqueue({url:target,referer:item.url,subtitles:item.subtitles})}if(this.isJw(item.url))for(const m of decode(b).matchAll(/https:\/\/(?:[a-z0-9-]+\.)*creatorofvideo\.com\/play\/[A-Za-z0-9_-]+(?:\?[^"'\s<>\\]*)?/gi))enqueue({url:m[0],referer:item.url,subtitles:item.subtitles});if(/window\.TVP_CONFIG\s*=/.test(b)){try{const v=await this.castVideo(b,item.url,item.subtitles);record("완료",item.url,"TVP 인계");return v}catch(e){record("TVP",item.url,e)}}try{const sv=await this.streamVideo(b,item.url);if(sv){record("완료",item.url,"stream/m3u8 키 방식");return sv}}catch(e){record("stream",item.url,e)}const candidates=this.mediaCandidates(b,item.url,doc);for(const m of candidates){if(mediaSeen.has(m))continue;mediaSeen.add(m);try{const v=await this.directVideo(m,item.url,item.subtitles);record("완료",m,"HLS 확인");return v}catch(e){record("HLS 후보",m,e)}}if(this.isJw(item.url)&&!observed&&!this.__noJw&&!(/jwpcdn\.net\/video\/embed/.test(item.url)&&queue.some(x=>/creatorofvideo\.com\/play\//.test(x.url)))){observed=true;try{const r=await this.observeJw(item);record("웹뷰요청",item.url,"관찰 진입");this.recordPage(r,record);record("JW 관찰",item.url,"JW "+(r.jw?"있음":"없음")+" / video "+Number(r.videoCount||0)+" / 후보 "+r.urls.length);const subs=Array.isArray(r.subtitles)?r.subtitles.filter(x=>x&&/^https?:\/\//.test(String(x.file||""))).slice(0,8):item.subtitles;for(const x of r.urls.slice(0,4)){const m=absolute(item.url,x?.url),p=m.split(/[?#]/)[0];if(!/^https?:\/\//.test(m)||(!/\.m3u8$/i.test(p)&&!x?.explicit)||/\.(?:js|css|png|vtt|srt)$/i.test(p))continue;try{const v=await this.directVideo(m,item.url,subs,typeof r.ua==="string"&&r.ua?r.ua:HH_UA);record("완료",m,"JW 영상 확인");return v}catch(e){record("JW HLS",m,e)}}for(const target of Array.isArray(r.children)?r.children.slice(0,4):[])if(/^https:\/\/(?:[a-z0-9-]+\.)*(?:jwpcdn\.net|creatorofvideo\.com)\//i.test(target))enqueue({url:target,referer:item.url,subtitles:subs})}catch(e){record("JW 관찰",item.url,e)}}if(!candidates.length)record("탐색",item.url,"TVP "+(/window\.TVP_CONFIG\s*=/.test(b)?"있음":"없음")+" / 후보 0 / iframe "+doc.select("iframe").length)}throw this.playbackError(logs)}
getFilterList(){return [{type_name:"SelectFilter",type:"category",name:"분류",state:0,values:HH_CATS.map(([name,value])=>({type_name:"SelectOption",name,value}))},{type_name:"SelectFilter",type:"rule",name:"인기/최신 탭 규칙",state:0,values:["저장하지 않음 (필터 결과만 보기)","현재 조건을 인기 탭에 저장","현재 조건을 최신 탭에 저장","인기 탭을 기본값으로 복원","최신 탭을 기본값으로 복원","두 탭 모두 기본값으로 복원"].map((name,i)=>({type_name:"SelectOption",name,value:String(i)}))},...Array.from({length:3},()=>({type_name:"HeaderFilter",name:" "}))]}
getSourcePreferences(){return [{key:"hh_domain",editTextPreference:{title:"후후티비 주소",summary:"비워 두면 기본 주소 사용. 직접 지정한 주소가 우선입니다.",value:"",dialogTitle:"사이트 주소",dialogMessage:"예: https://fl.hoohootv464.xyz"}},{key:"hh_auto",listPreference:{title:"주소 안내 확인",summary:"접속 실패 시 공개 안내 글을 확인합니다.",valueIndex:0,entries:["켬","끔"],entryValues:["true","false"]}},{key:"hh_quality",listPreference:{title:"선호 화질",summary:"직접 HLS에만 적용. TVP 캐스트는 앱의 자동 화질을 사용합니다.",valueIndex:0,entries:["자동","1080p","720p","480p","360p"],entryValues:["자동","1080p","720p","480p","360p"]}}]}
}
DefaultExtension.prototype.playbackError=function(logs){const rows=Array.isArray(logs)?logs:[],frames=rows.filter(x=>String(x).startsWith("프레임 ")),last=prefix=>rows.filter(x=>String(x).startsWith(prefix)).slice(-1)[0]||"",tail=row=>String(row).split(" · ").slice(1).join(" · "),frame=row=>{const i=row.indexOf(" · "),actual=row.slice(4,i<0?undefined:i).trim(),info=i<0?"접근·상태 미수신":row.slice(i+3),m=/ \/ src (.*)$/.exec(info),src=m?.[1]||actual;return "프레임: "+(src||"주소 미수신")+"\n"+info.replace(/ \/ src .*$/,"")+(actual&&actual!==src?"\n실제: "+actual:"")},lines=[];if(frames.length)lines.push(frame(frames[0]));else lines.push("프레임 세부정보 미수신");const jw=tail(last("JW 관찰 "));if(jw)lines.push(jw);const doc=last("관찰종료문서 ");if(doc){const state=/상태 ([^/]+)/.exec(tail(doc))?.[1]?.trim();if(state)lines.push("문서 상태: "+state)}for(const row of frames.slice(1))lines.push(frame(row));const js=tail(last("JS오류 "));if(js)lines.push("JS: "+js);if(!frames.length){const detail=last("JW 관찰 ")||last("회차 ")||last("플레이어 ")||rows.slice(-1)[0];if(detail&&!lines.includes(detail))lines.push(String(detail));if(doc)lines.push(doc)}return new Error("[후후티비] 재생 실패\n"+lines.join("\n"))};

// ---------- 0.0.7 웹뷰 보강 재생 (야툰 영상에서 휴대폰 재생에 성공한 방식) ----------
// 기존 방식(재생 세션·TVP·JW 관찰)이 모두 실패했을 때만 실행: 플레이어 화면을 웹뷰로 열어 불러온 m3u8/mp4 를 모으고,
// m3u8 길이를 재서 가장 긴 것을 본편으로 고름(광고·맛보기 거름). 실패하면 원래 오류 뒤에 웹뷰 진단을 붙임.
const HH_WEBVIEW = false;
(function () {
    const UA2 = HH_UA;
    const mk = (self) => ({ capture: async (url, referer) => {
        if (typeof evaluateJavascriptViaWebview !== "function") return null;
        const script = "(function(){var n=0;function found(){var r=performance.getEntriesByType('resource'),o=[];" +
            "for(var i=0;i<r.length;i++){var u=r[i].name;if((/\\.(m3u8|mp4|m4v|webm)(\\?|$)|\\/(hls|playlist|manifest|master)[^\\/]*$/.test(u)||r[i].initiatorType==='video')&&!/_preview\\.mp4/.test(u)&&o.indexOf(u)<0)o.push(u);}" +
            "var v=document.querySelector('video');var s=v&&(v.currentSrc||v.src);if(s&&/^https?:/.test(s)&&o.indexOf(s)<0)o.push(s);return o;}" +
            "var t=setInterval(function(){n++;var o=found();var v0=document.querySelector('video');var du=v0?v0.duration:0;if((o.length&&n>=2&&du>=120)||(o.length&&n>=40&&!(du>0))||(o.length&&n>=76)||n>=80){clearInterval(t);" +
            "if(!o.length){var h=document.documentElement.outerHTML.replace(/\\\\\\//g,'/').match(/https?:[^\"'\\s<>\\\\]+?\\.(m3u8|mp4)[^\"'\\s<>\\\\]*/g)||[];for(var k=0;k<h.length;k++)if(!/_preview\\.mp4/.test(h[k])&&o.indexOf(h[k])<0)o.push(h[k]);}" +
            "window.flutter_inappwebview.callHandler('setResponse',JSON.stringify({list:o,href:location.href,title:document.title,len:document.documentElement.outerHTML.length,ifr:document.querySelectorAll('iframe').length,vid:document.querySelectorAll('video').length,vs:String((document.querySelector('video')||{}).currentSrc||(document.querySelector('video')||{}).src||'').substring(0,120),rs:performance.getEntriesByType('resource').map(function(x){return x.initiatorType+':'+x.name}).filter(function(x){return !/\\.(css|js|png|jpe?g|gif|svg|woff2?|ico)(\\?|$)/.test(x)}).slice(-6)}));return;}" +
            "if(n===2||n===6||n===12||n===20||n===40||n===80){var v=document.querySelector('video');if(v){v.muted=true;try{v.play();}catch(e){}}" +
            "var b=document.querySelector('.vjs-big-play-button,.plyr__control--overlaid,.jw-icon-display,.art-state,[class*=play]');if(b)b.click();}},250);})();";
        const timeout = new Promise((r) => setTimeout(() => r(null), Math.max(6000, Math.min(24000, (self.__deadline || 0) - Date.now()))));
        try {
            const res = await Promise.race([evaluateJavascriptViaWebview(url, { "Referer": referer }, [script], 18), timeout]);
            return res ? (typeof res === "string" ? JSON.parse(res) : res) : null;
        } catch (e) { return null; }
    } });
    const dur = async (self, u, h, depth) => {
        try {
            const r = await self.client.get(u, h);
            if (Number(r.statusCode) >= 400) return -1;
            const t = String(r.body || "");
            if (/#EXT-X-STREAM-INF/.test(t) && !depth) {
                const m = /#EXT-X-STREAM-INF[^\n]*\n([^\n#][^\n]*)/.exec(t);
                return m ? dur(self, new URL(m[1].trim(), u).href, h, 1) : -1;
            }
            let sum = 0, re = /#EXTINF:([\d.]+)/g, x;
            while ((x = re.exec(t))) sum += parseFloat(x[1]);
            return sum > 0 ? sum : -1;
        } catch (e) { return -1; }
    };
    DefaultExtension.prototype.webFallback = async function (u) {
        const p = detail(u), q = /\?([^#]*)/.exec(String(u))?.[1] || "", path = p + (q ? "?" + q : "");
        const page = this.getBaseUrl() + path;
        const doc = new Document(await this.html(path));
        const targets = [];
        const add = (url, ref) => { if (url && !targets.some((t) => t.url === url)) targets.push({ url, ref }); };
        for (const f of doc.select("iframe").slice(0, 4)) {
            if (attr(f, "data-session1")) { try { const s = await this.playbackSession(f, page); add(s.url, page); } catch (e) { /* 다음 */ } }
            add(absolute(page, attr(f, "data-src") || attr(f, "src")), page);
        }
        add(page, this.getBaseUrl() + "/");
        const tool = mk(this);
        const diag = [];
        for (const t of targets.slice(0, 2)) {
            if (this.__deadline - Date.now() < 6000) { diag.push("시간 부족(앱 제한 40초)"); break; }
            const info = await tool.capture(t.url, t.ref);
            const list = ((info && info.list) || []).filter((x) => /^https?:\/\//.test(x));
            const host = (/^https?:\/\/([^/]+)/.exec(t.url) || [])[1] || "?";
            if (!list.length) { diag.push(info ? `${host}: 제목="${String(info.title || "").substring(0, 20)}" iframe=${info.ifr} video=${info.vid} src=${info.vs || "없음"}` : `${host}: 웹뷰 응답 없음`); continue; }
            const o = origin(t.url);
            const h = { "User-Agent": UA2, "Referer": o + "/", "Origin": o, "Accept": "*/*" };
            const rows = [];
            for (const x of list.slice(0, 3)) rows.push({ x, sec: /m3u8/i.test(x) ? await dur(this, x, h, 0) : -1 });
            rows.sort((a, b) => b.sec - a.sec);
            const fmt = (s) => s > 0 ? ` ${Math.floor(s / 60)}분${Math.round(s % 60)}초` : "";
            return rows.map((r, i) => ({ url: r.x, originalUrl: /m3u8/i.test(r.x) ? r.x.replace(/#.*$/, "") + "#download.m3u8" : r.x,
                quality: `웹뷰${/m3u8/i.test(r.x) ? " HLS" : " MP4"}${fmt(r.sec)}${r.sec > 0 && r.sec < 60 ? " (광고?)" : ""}${i ? " #" + (i + 1) : ""}`, headers: h, subtitles: [] }));
        }
        this.__fbWhy = diag.join(" | ") || "후보 없음";
        return null;
    };
    // 티비룸 방식: 플레이어 HTML 의 /stream/m3u8/ 주소 + 암호 키(X-Hls-Key) 복원 + HLS 프록시
    // play 화면 인라인 스크립트의 window._HLS_PLAYLIST_TOKEN(JWT) 로 영상 주소를 직접 만듦:
    // https://creatorofvideo.com/hls/<segment_uuid>/<화질>.m3u8?token=<토큰>&t=0 (사용자가 브라우저에서 확인한 주소 형식)
    DefaultExtension.prototype.hlsTokenInfo = function (body) {
        const m = /_HLS_PLAYLIST_TOKEN\s*=\s*["']([^"']+)["']/.exec(String(body));
        if (!m) return null;
        let pl; try { pl = JSON.parse(String.fromCharCode(...hhB64(m[1].split(".")[1] || ""))); } catch (e) { return { err: "토큰 해석 실패" }; }
        return { tok: m[1], seg: pl.segment_uuid, master: pl.master_m3u8_uuid, exp: pl.exp };
    };
    DefaultExtension.prototype.playTokenVideo = async function (body, pageUrl) {
        const info = this.hlsTokenInfo(body);
        if (!info || !info.seg) return null;
        const o = pageUrl.replace(/^(https?:\/\/[^/]+).*/, "$1");
        if (this.__noVerify) {
            // 재생목록(약 270KB)을 확장에서 먼저 받아 확인하지 않고 바로 넘김(재생기가 받음) — 약 5초 단축, 화질 목록은 1080p 우선
            const h = { "User-Agent": HH_UA, Referer: pageUrl, Origin: o, Accept: "*/*" };
            return ["1080p", "720p", "480p"].map((q) => {
                const u = o + "/hls/" + info.seg + "/" + q + ".m3u8?token=" + info.tok + "&t=0";
                return { url: u, originalUrl: u + "#download.m3u8", quality: q, headers: h, subtitles: [] };
            });
        }
        const errs = [];
        for (const q of ["1080p", "720p", "480p", "360p"]) {
            const u = o + "/hls/" + info.seg + "/" + q + ".m3u8?token=" + info.tok + "&t=0";
            try { const v = await this.directVideo(u, pageUrl, [], HH_UA); if (v && v.length) { v.forEach((x) => { x.quality = x.quality === "자동 (HLS)" ? q : x.quality; }); return v; } }
            catch (e) { errs.push(q + ":" + String((e && e.message) || e).substring(0, 40)); }
        }
        throw new Error("토큰 주소 실패 " + errs.join(" / "));
    };
    DefaultExtension.prototype.streamVideo = async function (body, pageUrl) {
        const ptv = await this.playTokenVideo(body, pageUrl);
        if (ptv) return ptv;
        const c = /https?:\/\/[^"'\s<>\\]+\/stream\/m3u8\/[^"'\s<>\\]+/.exec(String(body).replace(/\\\//g, "/"))?.[0];
        if (!c) return null;
        const n = pageUrl.replace(/^(https?:\/\/[^/]+).*/, "$1");
        const a = { "User-Agent": UA2, Referer: n + "/", Origin: n, Accept: "*/*" };
        const l = await this.client.get(c, a);
        if (Number(l.statusCode) !== 200 || !/^#EXTM3U/.test(String(l.body).trim())) throw new Error("stream 재생목록 HTTP " + l.statusCode);
        const h = { ...a };
        const ku = /#EXT-X-KEY:[^\n]*URI="(https?:\/\/[^"]+)"/.exec(l.body)?.[1];
        if (ku) {
            const k = await this.client.get(ku, a);
            if (Number(k.statusCode) !== 200) throw new Error("stream 키 HTTP " + k.statusCode);
            h["X-Hls-Key"] = hhUnscramble(k.body);
        }
        if (typeof createHlsProxyUrl !== "function") return [{ url: c, originalUrl: c.replace(/#.*$/, "") + "#download.m3u8", quality: "자동 (HLS)", headers: a, subtitles: [] }];
        const g = await hhProxy(c, h);
        if (typeof g !== "string" || !/^http:\/\/127\.0\.0\.1:\d+\//.test(g)) throw new Error("HLS 프록시 시작 실패");
        return [{ url: g, originalUrl: c, quality: "자동 (HLS)", headers: a, subtitles: [] }];
    };
    // 같은 재생 세션을 두 번 만들지 않게(두 경로가 동시에 같은 세션을 씀) 한 번만 만들어 공유
    const ps = DefaultExtension.prototype.playbackSession;
    DefaultExtension.prototype.playbackSession = function (frame, page) {
        const key = attr(frame, "data-session1") + "|" + page;
        const m = this.__sess || (this.__sess = new Map());
        if (!m.has(key)) m.set(key, ps.call(this, frame, page));
        return m.get(key);
    };
    const base = DefaultExtension.prototype.getVideoList;
    // 앱 제한 40초 안에 끝내기: 기존 방식(세션·TVP·stream·JW 정적 분석)과 웹뷰 수집을 동시에 시작, 먼저 성공한 것을 사용
    // 단계 시험(설정 > 재생 단계): 어디서 멈추는지 가르기 위해 일부 단계까지만 하고 결과를 오류로 보여 줌
    const stageRun = async (self, u, stage) => {
        const t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 100) / 10 + "초";
        const out = ["[후후티비] 단계 " + stage + " 시험"];
        if (stage === "1") { out.push("재생 함수 진입 확인됨"); return hhDiag(out); }
        const p = detail(u), q = /\?([^#]*)/.exec(String(u))?.[1] || "", path = p + (q ? "?" + q : "");
        const page = self.getBaseUrl() + path;
        out.push("주소 " + self.getBaseUrl());
        let body = "";
        try { body = String(await self.html(path)); out.push("회차 화면 " + body.length + "자 (" + sec() + ")"); }
        catch (e) { out.push("회차 화면 실패: " + String((e && e.message) || e).substring(0, 80) + " (" + sec() + ")"); return hhDiag(out); }
        const frames = body.match(/<iframe[^>]*>/gi) || [];
        out.push("iframe " + frames.length + "개");
        frames.slice(0, 3).forEach((f) => out.push("  " + f.replace(/\s+/g, " ").substring(0, 150)));
        out.push("data-session1 " + (/data-session1/.test(body) ? "있음" : "없음") + " / TVP " + (/TVP_CONFIG/.test(body) ? "있음" : "없음") + " / m3u8 글자 " + (body.match(/\.m3u8/g) || []).length);
        if (stage === "2") return hhDiag(out);
        const m = /<iframe[^>]*?(?:data-src|src)=["']([^"']+)["']/i.exec(body);
        const target = m ? absolute(page, m[1]) : "";
        if (!target) { out.push("플레이어 주소 없음"); return hhDiag(out); }
        out.push("플레이어 " + target.replace(/^https?:\/\//, "").substring(0, 70));
        try {
            const r = await self.client.get(target, { "User-Agent": HH_UA, Referer: page, Accept: "text/html,*/*" });
            const b = String(r.body || "");
            out.push("플레이어 응답 HTTP " + r.statusCode + " " + b.length + "자 (" + sec() + ")");
            const hits = (b.replace(/\\\//g, "/").match(/https?:\/\/[^"'\s<>\\]*(?:m3u8|creatorofvideo|\/play\/|\/hls\/|\/stream\/)[^"'\s<>\\]*/g) || []);
            hits.slice(0, 4).forEach((h) => out.push("  주소 " + h.replace(/token=[^&]*/, "token=…").substring(0, 120)));
            out.push("jwplayer " + (/jwplayer/i.test(b) ? "있음" : "없음") + " / setup " + (/\.setup\(/.test(b) ? "있음" : "없음") + " / 앞부분 " + b.replace(/\s+/g, " ").substring(0, 160));
            if (stage === "3" || stage === "4") {
                const cl = (x) => String(x).replace(/\\u0026/g, "&").replace(/\\\//g, "/");
                const pm = /https?:\/\/[^"'\s<>\\]*creatorofvideo\.com\/play\/[^"'\s<>\\]*/.exec(cl(b));
                if (!pm) out.push("creatorofvideo play 주소 없음");
                else {
                    const pu = pm[0];
                    out.push("[4] play " + pu.replace(/^https?:\/\//, "").substring(0, 60));
                    const r2 = await self.client.get(pu, { "User-Agent": HH_UA, Referer: target, Accept: "text/html,*/*" });
                    const b2 = cl(r2.body || "");
                    out.push("[4] play 응답 HTTP " + r2.statusCode + " " + b2.length + "자 (" + sec() + ")");
                    const hl = b2.match(/https?:\/\/[^"'\s<>\\]*\.m3u8[^"'\s<>\\]*/g) || [];
                    out.push("[4] m3u8 " + hl.length + "개");
                    hl.slice(0, 3).forEach((h) => out.push("  " + h.replace(/token=[^&]*/, "token=…").substring(0, 130)));
                    const sm = /(?:sources?|file|playlist)["']?\s*[:=]\s*[\[{"'][^\n]{0,140}/i.exec(b2);
                    out.push("[4] 설정 " + (sm ? sm[0].replace(/token=[^&"']*/g, "token=…") : "없음") + " / 앞부분 " + b2.replace(/\s+/g, " ").substring(0, 120));
                    const mk = (t) => String(t).replace(/token=[^&"'\s]*/g, "token=…").replace(/\s+/g, " ");
                    const srcs = [...b2.matchAll(/<script[^>]*\ssrc=["']([^"']+)["']/gi)].map((x) => x[1]);
                    out.push("[5] script src " + srcs.length + "개");
                    srcs.slice(0, 5).forEach((x) => out.push("  " + x.replace(/^https?:\/\//, "").substring(0, 90)));
                    const eps = [...new Set([...b2.matchAll(/["'`]((?:https?:)?\/[A-Za-z0-9_\-\/.?=&:%]*(?:api|hls|player|source|config|m3u8|master|token|stream|video|play)[A-Za-z0-9_\-\/.?=&:%]*)["'`]/gi)].map((x) => x[1]))].filter((x) => !/\.(?:css|png|jpg|svg|ico|woff2?)(?:\?|$)/i.test(x));
                    out.push("[5] 경로 후보 " + eps.length + "개");
                    eps.slice(0, 8).forEach((x) => out.push("  " + mk(x).substring(0, 100)));
                    const kw = ["fetch(", "XMLHttpRequest", "new Hls", "Hls.", "jwplayer", "atob(", "eval(", "<video", "postMessage", "createHlsProxy", "master_m3u8", "player_uuid"].filter((k) => b2.includes(k));
                    out.push("[5] 단서 " + (kw.join(" · ") || "없음"));
                    const fi = b2.indexOf("fetch(");
                    if (fi >= 0) out.push("[5] fetch 주변 " + mk(b2.substring(Math.max(0, fi - 30), fi + 150)));
                    const vi = b2.indexOf("<video");
                    if (vi >= 0) out.push("[5] video 태그 " + mk(b2.substring(vi, vi + 160)));
                    // [6] play 화면 인라인 스크립트와 자체 플레이어 스크립트(/static/player-js/…)에서 영상 주소를 만드는 요청 찾기
                    const inl = [...b2.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((x) => x[1].trim()).filter((x) => x);
                    out.push("[6] 인라인 script " + inl.length + "개 (글자수 " + inl.map((x) => x.length).slice(0, 6).join(",") + ")");
                    inl.slice(0, 3).forEach((x) => out.push("  " + mk(x).substring(0, 170)));
                    const pj = /\/static\/player-js\/[A-Za-z0-9_\-\/.]+/.exec(b2);
                    if (pj) {
                        const ju = "https://creatorofvideo.com" + pj[0];
                        out.push("[6] 자체 스크립트 " + pj[0].substring(0, 70));
                        try {
                            const r4 = await self.client.get(ju, { "User-Agent": HH_UA, Referer: pu, Accept: "*/*" });
                            const b4 = String(r4.body || "");
                            out.push("[6] 응답 HTTP " + r4.statusCode + " " + b4.length + "자 (" + sec() + ")");
                            out.push("[6] 단서 " + (["fetch(", "XMLHttpRequest", "/api/", "m3u8", "atob(", "token", "sources", "createHlsProxy", "master", "/hls/"].filter((k) => b4.includes(k)).join(" · ") || "없음"));
                            for (const k of ["fetch(", "/api/", "m3u8", "/hls/"]) {
                                const i4 = b4.indexOf(k);
                                if (i4 >= 0) out.push("[6] " + k + " 주변 " + mk(b4.substring(Math.max(0, i4 - 40), i4 + 130)));
                            }
                            out.push("[6] 앞부분 " + mk(b4).substring(0, 140));
                        } catch (e) { out.push("[6] 스크립트 요청 실패 " + String((e && e.message) || e).substring(0, 60)); }
                    } else out.push("[6] player-js 경로 없음");
                    try {
                        const ti = self.hlsTokenInfo(b2);
                        if (!ti) out.push("[7] _HLS_PLAYLIST_TOKEN 없음");
                        else if (ti.err) out.push("[7] " + ti.err);
                        else {
                            out.push("[7] 토큰 있음 / segment " + String(ti.seg).substring(0, 10) + "… / 만료까지 " + Math.round(ti.exp - Date.now() / 1000) + "초");
                            const mu = "https://creatorofvideo.com/hls/" + ti.seg + "/1080p.m3u8?token=" + ti.tok + "&t=0";
                            const r5 = await self.client.get(mu, { "User-Agent": HH_UA, Referer: pu, Origin: "https://creatorofvideo.com", Accept: "*/*" });
                            const b5 = String(r5.body || "");
                            out.push("[7] 1080p.m3u8 HTTP " + r5.statusCode + " " + b5.length + "자 (" + sec() + ")");
                            out.push("[7] 앞부분 " + b5.replace(/\s+/g, " ").substring(0, 150));
                            out.push("[7] EXTINF " + (b5.match(/#EXTINF/g) || []).length + "개 / KEY " + (/#EXT-X-KEY/.test(b5) ? "있음" : "없음"));
                            const kl = /#EXT-X-KEY:[^\n]*/.exec(b5);
                            out.push("[8] KEY줄 " + (kl ? kl[0].replace(/token=[^&"]*/g, "token=…").substring(0, 150) : "없음"));
                            const hh = { "User-Agent": HH_UA, Referer: pu, Origin: "https://creatorofvideo.com", Accept: "*/*" };
                            const ku = /URI="([^"]+)"/.exec(kl ? kl[0] : "")?.[1];
                            if (ku) {
                                const kabs = absolute(mu, ku);
                                try {
                                    const rk = await self.client.get(kabs, hh);
                                    const kb = String(rk.body || "");
                                    out.push("[8] 키 요청 HTTP " + rk.statusCode + " " + kb.length + "자 / 앞 " + kb.replace(/[^\x20-\x7e]/g, "?").substring(0, 60));
                                } catch (e) { out.push("[8] 키 요청 실패 " + String((e && e.message) || e).substring(0, 60)); }
                            }
                            const seg = (b5.split(/\r?\n/).filter((l) => l && l[0] !== "#")[0]) || "";
                            out.push("[8] 첫 조각 " + seg.replace(/token=[^&"]*/g, "token=…").substring(0, 110));
                            if (seg) {
                                try {
                                    const rs = await self.client.get(absolute(mu, seg), hh);
                                    out.push("[8] 조각 요청 HTTP " + rs.statusCode + " " + String(rs.body || "").length + "자");
                                    const sb = String(rs.body || "");
                                    out.push("[9] 조각 앞 16글자 코드 " + Array.from(sb.substring(0, 16)).map((c) => c.charCodeAt(0).toString(16)).join(" "));
                                    const g = sb.indexOf("G@"), g2 = sb.search(/\u0047[\s\S]{186}\u0047/);
                                    out.push("[9] 'G' 동기 후보 위치 " + g2 + " / 앞부분 글자 " + sb.substring(0, 12).replace(/[^\x20-\x7e]/g, "?"));
                                    out.push("[9] 조각 주소 끝 " + absolute(mu, seg).replace(/token=[^&"]*/g, "token=…").slice(-60));
                                    out.push("[9] m3u8 태그 " + [...new Set((b5.match(/#EXT[A-Z0-9-]+/g) || []))].join(" "));
                                } catch (e) { out.push("[8] 조각 요청 실패 " + String((e && e.message) || e).substring(0, 60)); }
                            }
                        }
                    } catch (e) { out.push("[7] 요청 실패 " + String((e && e.message) || e).substring(0, 70)); }
                    if (hl[0]) {
                        const o2 = hl[0].replace(/^(https?:\/\/[^/]+).*/, "$1");
                        for (const ref of [pu, target, o2 + "/"]) {
                            try {
                                const r3 = await self.client.get(hl[0], { "User-Agent": HH_UA, Referer: ref, Origin: ref.replace(/^(https?:\/\/[^/]+).*/, "$1"), Accept: "*/*" });
                                out.push("[4] m3u8 요청(Referer " + ref.replace(/^https?:\/\//, "").substring(0, 25) + ") HTTP " + r3.statusCode + " " + String(r3.body || "").replace(/\s+/g, " ").substring(0, 70));
                                if (Number(r3.statusCode) === 200) break;
                            } catch (e) { out.push("[4] m3u8 요청 실패 " + String((e && e.message) || e).substring(0, 50)); }
                        }
                    }
                }
            }
        } catch (e) { out.push("플레이어 요청 실패: " + String((e && e.message) || e).substring(0, 80) + " (" + sec() + ")"); }
        return hhDiag(out);
    };
    const slowFlow = function (u) {
        const args = arguments, self = this, t0 = Date.now();
        const stg = String(this.pref("stage", "0")).charAt(0);
        if (stg !== "0") return stageRun(this, u, stg);
        // 멈춤 위치 기록: 단계마다 직전에 적어 두고, 40초 초과로 끊기면 다음 시도(재시도)에서 마지막 단계를 바로 보여 줌
        const prev = String(self.pref("trail", "") || "");
        if (prev && !prev.includes("종료")) {
            self.save("trail", "");
            return Promise.reject(new Error("[후후티비] 직전 시도가 멈춘 곳(마지막 줄이 응답 없던 단계):\n" + prev.split("|").slice(-8).join("\n") + "\n※ 다시 눌러야 새로 시도합니다"));
        }
        let trail = [];
        const mark = (m) => { trail.push(Math.round((Date.now() - t0) / 100) / 10 + "초 " + m); self.save("trail", trail.slice(-14).join("|")); };
        globalThis.__hhMark = mark;
        mark("시작 " + String(u).substring(0, 60));
        const c0 = self.client;
        if (!c0.__w) {
            c0.__w = true;
            for (const k of ["get", "post"]) {
                if (typeof c0[k] !== "function") continue;
                const f = c0[k].bind(c0);
                c0[k] = async function (url) {
                    mark(k + " 요청 " + String(url).replace(/^https?:\/\//, "").substring(0, 70));
                    try { const r = await f.apply(null, arguments); mark("응답 " + r.statusCode + " " + String((r.body || "").length) + "자"); return r; }
                    catch (e) { mark("오류 " + String((e && e.message) || e).substring(0, 50)); throw e; }
                };
            }
        }
        
        self.__noJw = false; self.__sess = new Map(); self.__deadline = t0 + 30000;
        return new Promise((resolve, reject) => {
            let bErr = null, fErr = null, bDone = false, fDone = false, fVal = null, fin = false, grace = null;
            const ok = (v) => { if (fin) return; mark("종료 성공"); fin = true; clearTimeout(tm); clearTimeout(grace); resolve(v); };
            const bad = () => {
                if (fin) return; mark("종료 실패"); fin = true; clearTimeout(tm); clearTimeout(grace);
                reject(new Error(String((bErr && bErr.message) || bErr || "기존 방식 응답 없음") + "\n[웹뷰 보강] " + (fErr || self.__fbWhy || "응답 없음") + " (" + Math.round((Date.now() - t0) / 1000) + "초)"));
            };
            const tm = setTimeout(bad, 37000);
            let bp;
            try { bp = base.apply(self, args); } catch (e) { bp = Promise.reject(e); }
            bp.then((v) => { bDone = true; ok(v); }, (e) => { bDone = true; bErr = e; if (fDone) { fVal ? ok(fVal) : bad(); } });
            (HH_WEBVIEW ? self.webFallback(u) : (self.__fbWhy = "웹뷰 끔(0.0.12 구분 시험)", Promise.resolve(null))).then((v) => {
                fDone = true;
                if (v && v.length) { fVal = v; if (bDone) ok(v); else grace = setTimeout(() => ok(v), 2500); }
                else if (bDone) bad();
            }, (e) => { fDone = true; fErr = String((e && e.message) || e).substring(0, 100); if (bDone) bad(); });
        });
    };

    // 빠른 길(사이트 구조 확인됨): 회차 화면 → 플레이어 embed → creatorofvideo play 화면 → 인라인 토큰으로 m3u8 주소 조립.
    // 기존 분석(mediaCandidates 등)은 큰 페이지에서 오래 멈출 수 있어(진단 단계 3 은 10초에 끝남) 먼저 이 길만 직접 탐
    const fastPath = async function (self, u) {
        const p = detail(u), q = /\?([^#]*)/.exec(String(u))?.[1] || "", path = p + (q ? "?" + q : "");
        const page = self.getBaseUrl() + path;
        const mark = globalThis.__hhMark || (() => {});
        const cl = (x) => String(x).replace(/\\u0026/g, "&").replace(/\\\//g, "/");
        const body = String(await self.html(path));
        mark("빠른길 회차 화면 " + body.length);
        const m = /<iframe[^>]*?(?:data-src|src)=["']([^"']+)["']/i.exec(body);
        const target = m ? absolute(page, m[1]) : "";
        if (!target) throw new Error("iframe 없음");
        const r = await self.client.get(target, { "User-Agent": HH_UA, Referer: page, Accept: "text/html,*/*" });
        if (Number(r.statusCode) !== 200) throw new Error("플레이어 HTTP " + r.statusCode);
        mark("빠른길 플레이어 " + String(r.body || "").length);
        let pu = target, b2 = cl(r.body || "");
        const pm = /https?:\/\/[^"'\s<>\\]*creatorofvideo\.com\/play\/[^"'\s<>\\]*/.exec(b2);
        if (pm && !/_HLS_PLAYLIST_TOKEN/.test(b2)) {
            pu = pm[0];
            const r2 = await self.client.get(pu, { "User-Agent": HH_UA, Referer: target, Accept: "text/html,*/*" });
            if (Number(r2.statusCode) !== 200) throw new Error("play HTTP " + r2.statusCode);
            b2 = cl(r2.body || "");
            mark("빠른길 play " + b2.length);
        }
        self.__noVerify = true;
        let v;
        try { v = await self.playTokenVideo(b2, pu); } finally { self.__noVerify = false; }
        if (!v || !v.length) throw new Error("토큰 없음");
        mark("종료 성공(빠른길)");
        return v;
    };
    DefaultExtension.prototype.getVideoList = async function (u) {
        const stg = String(this.pref("stage", "0")).charAt(0);
        if (stg !== "0") return slowFlow.apply(this, arguments);
        try { return await fastPath(this, u); }
        catch (e) { this.__fastErr = String((e && e.message) || e).substring(0, 80); }
        return slowFlow.apply(this, arguments).catch((err) => { throw new Error(String((err && err.message) || err) + "\n[빠른길] " + this.__fastErr); });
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


// ---------- 티비룸 키 복원 도우미 ----------
function hhBytesOf(t) { const e = []; for (let r = 0; r < t.length; r++) e.push(255 & t.charCodeAt(r)); return e; }
function hhHex(t) { return t.map((x) => x.toString(16).padStart(2, "0")).join(""); }
function hhB64(t) {
    const e = String(t).replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/]/g, ""), r = [];
    let s = 0, i = 0;
    for (const ch of e) { i = (i << 6) | "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".indexOf(ch); s += 6; if (s >= 8) { s -= 8; r.push((i >> s) & 255); } }
    return r;
}
function hhUnscramble(t) {
    const e = String(t || "");
    if (16 === e.length && !/^[A-Za-z0-9+/=\s]+$/.test(e)) return hhHex(hhBytesOf(e));
    let r; try { r = JSON.parse(String.fromCharCode(...hhB64(e))); } catch (x) { r = null; }
    const s = r?.rule, i = s?.segment_sizes, n = s?.permutation, a = Number(s?.noise_length || 0);
    if (!Array.isArray(i) || !Array.isArray(n) || n.length !== i.length || [...n].sort((x, y) => x - y).some((x, y) => x !== y)) throw new Error("지원하지 않는 재생 키 형식");
    const o = hhB64(String(r.encrypted_key || "")), c = new Array(n.length);
    let l = 0;
    i.forEach((x, y) => { c[n[y]] = o.slice(l, l + x); l += x + a; });
    const h = c.flat();
    if (h.length !== (Number(s.key_length) || 16) || l > o.length) throw new Error("재생 키 복원 실패");
    return hhHex(h);
}

async function hhProxy(u, h) {
    if (globalThis.__hhMark) globalThis.__hhMark("HLS 프록시 생성 요청");
    const r = await createHlsProxyUrl(u, h);
    if (globalThis.__hhMark) globalThis.__hhMark("HLS 프록시 응답");
    return r;
}

// ---------- 0.0.16 HLS 확인 Referer 대안 ----------
// 사용자 확인: 실제 영상은 creatorofvideo.com/hls/<해시>/1080p.m3u8?token=… (토큰은 접속자 IP 대역·30분 제한).
// 재생 목록 요청이 거절되면(403 등) Referer·Origin 을 creatorofvideo.com, vid.jwpcdn.net 으로 바꿔 다시 확인
(function () {
    const base = DefaultExtension.prototype.directVideo;
    DefaultExtension.prototype.directVideo = async function (url, page, subs, ua) {
        try { return await base.call(this, url, page, subs, ua); }
        catch (err) {
            if (!/creatorofvideo\.com|jwpcdn\.net/i.test(String(url) + String(page))) throw err;
            for (const alt of ["https://creatorofvideo.com/", "https://vid.jwpcdn.net/"]) {
                if (String(page).startsWith(alt)) continue;
                try { return await base.call(this, url, alt, subs, ua); } catch (e) { /* 다음 */ }
            }
            throw err;
        }
    };
})();

// 앱 오류 화면은 4줄쯤만 보여 줘서, 진단은 "영상 목록" 한 줄씩으로 돌려줌(재생 불가 표시용 가짜 항목)
function hhDiag(lines) {
    return lines.map((t, i) => ({ url: "https://0.0.0.0/diag" + i, originalUrl: "https://0.0.0.0/diag" + i, quality: String(t).trim().substring(0, 200), headers: {}, subtitles: [] }));
}

// ---------- 0.2.0 작품 화면 표지 (사이트 기본 로고 대신 목록 카드의 실제 표지) ----------
// 작품 화면의 og:image 는 사이트 기본 로고(검은 바탕 붉은 글씨 hoohoo) → 목록·검색에서 본 카드 표지를 기억해 두었다가 사용,
// 없으면 작품 화면 안 /media/ 이미지(백드롭 등)로 대체
(function () {
    const posters = (globalThis.__hhPosters = globalThis.__hhPosters || {});
    const bad = (u) => !u || /static\/ogimage/i.test(u);
    // 0.2.20: 망가요미는 부를 때마다 확장을 새로 띄워 위 메모리 기억이 늘 비어 있음 → 휴대폰 저장 칸(hh_posters)에 최대 400개 기억
    const PKEY = "hh_posters";
    const loadP = () => { try { const o = JSON.parse(new SharedPreferences().getString(PKEY, "{}") || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } };
    const saveP = (add) => {
        try {
            const o = loadP(); let n = 0;
            for (const k in add) { if (o[k] === add[k]) continue; delete o[k]; o[k] = add[k]; n++; }
            if (!n) return;
            const ks = Object.keys(o); for (let i = 0; i < ks.length - 400; i++) delete o[ks[i]];
            new SharedPreferences().setString(PKEY, JSON.stringify(o));
        } catch (e) { /* 저장 못 해도 동작엔 영향 없음 */ }
    };
    const nowHost = (self, u) => { try { return String(u).replace(/^https?:\/\/[a-z][a-z0-9]{1,7}\.hoohootv\d{2,}\.[a-z]{2,6}/i, self.getBaseUrl()); } catch (e) { return u; } };
    const cardsBase = DefaultExtension.prototype.cards;
    DefaultExtension.prototype.cards = function () {
        const out = cardsBase.apply(this, arguments), add = {};
        for (const c of out || []) if (c && c.link && !bad(c.imageUrl)) { posters[c.link] = c.imageUrl; add[c.link] = c.imageUrl; }
        saveP(add);
        return out;
    };
    const gd = DefaultExtension.prototype.getDetail;
    DefaultExtension.prototype.getDetail = async function (url) {
        const d = await gd.apply(this, arguments);
        if (d && bad(d.imageUrl)) {
            const stored = loadP();
            const known = posters[d.link] || posters[detail(url)] || stored[d.link] || stored[detail(url)];
            if (known) d.imageUrl = nowHost(this, known);
            else {
                // 포스터 파일 이름은 /media/poster_image/<제목>_poster_image(_임의).jpg → 제목이 같은 파일만 사용
                const norm = (t) => String(t || "").replace(/[^0-9A-Za-z\u3131-\u318e\uac00-\ud7a3]+/g, "").toLowerCase();
                const want = norm(d.name);
                const pick = (h) => {
                    const re = /(?:https?:)?\/\/[^"'\s<>]*\/media\/poster_image\/[^"'\s<>]+?\.(?:jpe?g|png|webp)|\/media\/poster_image\/[^"'\s<>]+?\.(?:jpe?g|png|webp)/gi;
                    let m;
                    while ((m = re.exec(h))) {
                        let f = m[0].split("/").pop();
                        try { f = decodeURIComponent(f); } catch (e) { /* 그대로 */ }
                        const t = f.replace(/\.[a-z]+$/i, "").replace(/_poster_image.*$/i, "");
                        if (want && norm(t) === want) return absolute(this.getBaseUrl() + "/", m[0]);
                    }
                    return "";
                };
                const tries = [
                    async () => pick(await this.html(detail(url))),
                    async () => {
                        const h = await this.html("/search?sfl=common_title%7C%7Cseason_title%7C%7Ctag_title&sop=and&query=" + encodeURIComponent(d.name));
                        for (const c of this.cards(h) || []) if ((c.link === d.link || norm(c.name) === want) && !bad(c.imageUrl)) return c.imageUrl;
                        return pick(h);
                    },
                    async () => pick(await this.html("/home")),
                ];
                for (const f of tries) {
                    try { const u = await f(); if (u) { d.imageUrl = u; saveP({ [d.link]: u }); break; } } catch (e) { /* 다음 */ }
                }
            }
        }
        return d;
    };
})();

// ---------- 0.2.0 정식판 추가: 선호 화질 · 탭 규칙 표시 · 주소 따라가기 · 📝 상태 줄 ----------
const HH_QUALITY = ["자동", "1080p", "720p", "480p", "360p"];
const HH_DOMAINS_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/domains.json";
const HH_NOTES_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/changelog.json";
const HH_INDEX_URL = "https://raw.githubusercontent.com/insid0909-max/aniyomi-extensions/master/mangayomi/anime_index.json";
const HH_GUIDE_URL = "https://telegra.ph/%ED%9B%84%ED%9B%84%ED%8B%B0%EB%B9%84-%EC%B5%9C%EC%8B%A0-%EC%A3%BC%EC%86%8C-09-03";
(function () {
    const proto = DefaultExtension.prototype;
    const hostOf = (u) => String(u || "").replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").toLowerCase();
    // 후후티비 주소는 앞 글자(hs→ht→…→ih→aio, 2026-12-29 세 글자로 늘어남)와 가운데 번호(483)가 바뀜 → 번호가 크거나, 같으면 앞 글자가 길거나 뒤인 것이 새 주소
    const keyOf = (h) => { const m = /^([a-z][a-z0-9]{1,7})\.hoohootv(\d{2,})\.[a-z]{2,6}$/.exec(h); return m ? [Number(m[2]), m[1]] : null; };
    const newer = (a, b) => { const x = keyOf(a), y = keyOf(b); if (!x || !y) return false; return x[0] !== y[0] ? x[0] > y[0] : x[1].length !== y[1].length ? x[1].length > y[1].length : x[1] > y[1]; };
    // 안내 글에 적힌 주소는 늘 지금 쓰는 주소라, 번호가 같으면 앞 글자 순서와 상관없이 따라감 (글자가 vd→ct 처럼 되돌아가기도 함)
    const fromGuide = (h, cur) => { const x = keyOf(h), y = keyOf(cur); return h !== cur && !!x && (!y || x[0] >= y[0]); };
    const stamp = () => { const d = new Date(Date.now() + 9 * 3600000), p = (n) => String(n).padStart(2, "0"); return p(d.getUTCMonth() + 1) + "." + p(d.getUTCDate()) + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()); };

    // ① 주소 따라가기: 6시간에 한 번 저장소 주소 목록(domains.json)과 공개 안내 글을 보고, 지금 주소보다 새 주소가 진짜 사이트로 열리면 바꿈
    proto.followWork = async function () {
        const cur = hostOf(this.getBaseUrl());
        const found = new Set(), guide = new Set();
        try {
            const r = await this.client.get(HH_DOMAINS_URL, {});
            const j = JSON.parse(String(r.body || "{}"));
            const h = hostOf(j && j.domains && j.domains.hoohootv && j.domains.hoohootv.baseUrl);
            if (keyOf(h)) found.add(h);
        } catch (_) { /* 안내 글로 */ }
        try {
            const r = await this.client.get(HH_GUIDE_URL, { "User-Agent": HH_UA });
            for (const h of String(r.body || "").match(/[a-z0-9.-]*hoohootv\d+\.[a-z]{2,6}/gi) || []) if (keyOf(h.toLowerCase())) { found.add(h.toLowerCase()); guide.add(h.toLowerCase()); }
        } catch (_) { /* 목록만 */ }
        if (!found.size) return this.save("listed_note", stamp() + " 목록 못 받음");
        const cands = [...found].filter((h) => (guide.has(h) ? fromGuide(h, cur) : newer(h, cur) && !guide.has(cur))).sort((a, b) => keyOf(b)[0] - keyOf(a)[0] || guide.has(b) - guide.has(a) || (newer(a, b) ? -1 : 1));
        if (!cands.length) return this.save("listed_note", stamp() + " 같음 (" + cur + ")");
        for (const h of cands) {
            if (await this.adopt("https://" + h)) {
                if (this.pref("domain").trim()) this.save("domain", "https://" + h); // 직접 넣은 주소도 새 주소로
                return this.save("listed_note", stamp() + " 새 주소 " + h + " 로 바꿈");
            }
        }
        this.save("listed_note", stamp() + " " + cands[0] + " 가 아직 안 열려 그대로");
    };
    // ② 업데이트 내역·최신 버전: 1시간에 한 번
    proto.notesWork = async function () {
        try { const r = await this.client.get(HH_NOTES_URL, {}), b = String(r.body || ""); if (Number(r.statusCode) === 200 && b.trim().startsWith("{")) this.save("notes_json", b); } catch (_) { /* 다음 기회 */ }
        try {
            const r = await this.client.get(HH_INDEX_URL, {}), a = JSON.parse(String(r.body || "[]"));
            const hit = (Array.isArray(a) ? a : []).find((x) => x && String(x.sourceCodeUrl || "").endsWith("/hoohootv.js"));
            if (hit && hit.version) this.save("ver_latest", String(hit.version));
        } catch (_) { /* 다음 기회 */ }
    };
    proto.followAll = async function () {
        try {
            const now = Date.now(), jobs = [];
            if (this.pref("auto", "true") !== "false" && now - Number(this.pref("listed_at", "0")) >= 6 * 3600000) { this.save("listed_at", now); jobs.push(this.followWork()); }
            if (now - Number(this.pref("notes_at", "0")) >= 3600000) { this.save("notes_at", now); jobs.push(this.notesWork()); }
            if (jobs.length) await Promise.race([Promise.all(jobs.map((j) => j.catch(() => 0))), new Promise((r) => setTimeout(r, 7000))]);
        } catch (_) { /* 다음 기회 */ }
    };
    const ls = proto.listing;
    // 0.2.20: 주소·내역 확인을 목록 받기와 동시에(전엔 끝난 뒤에 목록) — 기다림이 "더하기"에서 "둘 중 긴 쪽"으로
    proto.listing = async function (p, n) {
        if (n !== 1) return ls.apply(this, arguments);
        const side = this.followAll().catch(() => 0);
        try { return await ls.apply(this, arguments); } finally { await side; }
    };

    // ② 필터 화면: 📡 주소 줄 + 📝 버전·내역 줄 (옛 [시험] 안내줄 대신)
    const verCmp = (a, b) => { const x = String(a || "").split(".").map((n) => parseInt(n, 10) || 0), y = String(b || "").split(".").map((n) => parseInt(n, 10) || 0); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
    const fl = proto.getFilterList;
    proto.getFilterList = function () {
        let list = fl.apply(this, arguments) || [];
        list = list.filter((f) => !(f && f.type_name === "HeaderFilter" && /^\[시험\]/.test(String(f.name || ""))));
        const hd = (name) => ({ type_name: "HeaderFilter", name, _status: true });
        let base = ""; try { base = this.getBaseUrl(); } catch (_) { base = mangayomiSources[0].baseUrl; }
        const note = this.pref("listed_note");
        const top = [hd("📡 주소: " + hostOf(base) + " · 자동 찾기 " + (this.pref("auto", "true") === "false" ? "꺼짐" : "켜짐") + (note ? " · 🔎 " + note : ""))];
        const mine = mangayomiSources[0].version, latest = this.pref("ver_latest");
        let last = null; try { last = ((JSON.parse(this.pref("notes_json", "{}")).items || {}).hoohootv || []).filter((x) => x && x.t)[0]; } catch (_) { /* 없음 */ }
        const tail = last ? " · " + String(last.d || "").substring(5).replace("-", ".") + " " + String(last.t).replace(/^망가요미:\s*/, "") : "";
        top.push(hd(latest && verCmp(latest, mine) > 0 ? "📝 ⚠️ OLD " + mine + " → 새 버전 " + latest + " 있음, 확장 화면에서 업데이트" : "📝 " + (latest ? "🆕 NEW " : "") + mine + tail));
        top.push(hd("검색어가 있으면 필터 무시 · 검색창에 새 주소를 붙여 넣으면 그 주소로 바꿈")); // 0.2.4: 다른 확장과 같은 안내 줄
        // ③ 인기/최신 탭 규칙: 지금 저장된 분류 표시
        const nameOf = (k, dflt) => { const i = Number(this.pref(k, "-1")); return HH_CATS[i] ? HH_CATS[i][0] : dflt + " (기본)"; };
        const at = list.findIndex((f) => f && f.type === "rule");
        const ruleInfo = [{ type_name: "SeparatorFilter" }, hd("현재 인기: " + nameOf("popular", "인기")), hd("현재 최신: " + nameOf("latest", "TV 전체"))];
        if (at >= 0) list.splice(at, 0, ...ruleInfo); else list.push(...ruleInfo);
        return top.concat(list);
    };

    // ④ 선호 화질: 선택한 화질을 맨 앞으로 (없으면 원래 순서)
    const gv = proto.getVideoList;
    proto.getVideoList = async function () {
        const out = await gv.apply(this, arguments);
        let want = this.pref("quality", "자동");
        if (/^\d+$/.test(want)) want = HH_QUALITY[Number(want)] || "자동";
        if (!Array.isArray(out) || out.length < 2 || want === "자동" || out.some((x) => /\/\/0\.0\.0\.0\/diag/.test(String((x && x.url) || "")))) return out;
        const hit = (x) => new RegExp("(^|\\s)" + want + "(\\s|$)").test(String((x && x.quality) || ""));
        return out.filter(hit).concat(out.filter((x) => !hit(x)));
    };
    // 설정 안내문 정리
    const sp = proto.getSourcePreferences;
    proto.getSourcePreferences = function () {
        return (sp.apply(this, arguments) || []).map((p) => p && p.key === "hh_quality" ? { key: p.key, listPreference: { ...p.listPreference, summary: "영상이 여러 화질을 제공할 때 이 화질을 먼저 재생합니다. 없으면 원래 순서." } } : p);
    };
})();

// ── 넘김 반복(Redirect loop) 대응 (0.2.8, 2026-11-30): 작품 화면이 다른 주소(midlinehub.com 등)로 넘겼다가 쿠키를 주고 되돌려 보냄 →
// 망가요미 기본 통신은 넘김 중 받은 쿠키를 기억하지 못해 같은 곳을 맴돌다 멈춤. ① 넘김을 한 단계씩 따라가며 쿠키를 기억해 붙임(브라우저와 같은 방식)
// ② 그래도 안 되면 숨은 웹뷰로 그 화면을 열어 후후티비 화면 글을 받음. 실패하면 거쳐 간 곳(주소·코드)을 오류에.
const HH_REAL = /episodes-data|\/detail\/|HOOHOO/i;
function hhAbs(base, loc) {
    loc = String(loc || "").trim();
    if (/^https?:\/\//i.test(loc)) return loc;
    const o = (/^https?:\/\/[^/]+/i.exec(base) || [""])[0];
    if (loc.startsWith("//")) return "https:" + loc;
    if (loc.startsWith("/")) return o + loc;
    return base.replace(/[?#].*$/, "").replace(/[^/]*$/, "") + loc;
}
// 0.2.9: 넘김 반복을 한 번 겪으면 6시간 동안은 기억해 둔 쿠키로 바로 받는 길을 먼저(실패하면 원래 순서), 쿠키는 앱 저장 칸에 기억
DefaultExtension.prototype.gateOn = function (U) {
    // 0.2.18: 6시간 → 10분 (규칙 "한 번 실패하면 몇 시간 동안 느린 길만 쓰지 말 것" — 평소엔 앱 통신 먼저)
    if (Date.now() - (Number(this.pref("gate_at", "0")) || 0) < 10 * 60000) return true;
    // 0.2.24 (2026-12-02): 작품 화면은 사이트가 다른 주소로 넘겼다 돌려보내 앱 기본 통신이 매번 넘김 반복 오류(약 7.8초)로 실패하고
    // 한 단계씩 따라가기(약 1초)로만 받아짐(속도 기록: 작품 16.5초 = 실패 7.8초 ×2 + 따라가기). 이 길이 6시간 안에 성공했으면 작품 화면은 이 길부터
    // (실패하면 원래 순서로 — 빠른 길을 먼저 쓰는 것, 목록·회차 재생 화면은 해당 없음)
    // 0.2.30 (2026-12-08): 회차(재생) 화면도 같음 — 속도 기록(12-07·12-08 재생 3번 모두): 회차 화면 첫 요청이 넘김 반복으로 7~8초 실패([실패×1]) 뒤
    // 따라가기(302→200)로 받아져 재생이 10~17초. 작품 화면처럼 이 길이 3일 안에 성공했으면 회차 화면도 이 길부터(실패하면 원래 순서)
    // 0.2.31 (2026-12-12): 3일 기한 없앰 — 기록 12-12 21:16: 마지막 성공(12-09)에서 3일이 지나 작품 화면이 다시 8.8초 실패를 거쳐 12.2초.
    // 사이트 넘김은 11-30부터 계속이라, 한 번이라도 이 길로 성공했으면 작품·회차 화면은 늘 이 길부터(실패하면 원래 순서)
    return /\/detail\//.test(String(U || "")) && (Number(this.pref("gate_ok_at", "0")) || 0) > 0;
    // 이전: Date.now() - gate_ok_at < 3 * 86400000; // 0.2.25: 6시간 → 3일 (앱 쓰는 간격이 6시간보다 길어 그날 첫 작품이 늘 7초 실패를 거쳤음, 기록 12-02 21:25·12-03 05:36)
};
// 0.2.32 (2026-12-29): 옛 주소가 넘겨 준 끝에서 진짜 후후티비 화면을 받았으면 그 주소를 바로 저장 — 추가 요청 없음, 다음부터 넘김 없이 바로 열림
DefaultExtension.prototype.learnHost = function (U, host) {
    const to = "https://" + String(host || "").toLowerCase(), from = this.getBaseUrl();
    if (this.pref("auto", "true") === "false" || !site(to) || to === from || origin(U).toLowerCase() !== from.toLowerCase()) return;
    const num = (u) => Number((/hoohootv(\d+)/i.exec(u) || [])[1]) || 0;
    if (num(to) < num(from)) return;
    this._site = to;
    this.save("auto_domain", to);
    if (this.pref("domain").trim()) this.save("domain", to);
};
DefaultExtension.prototype.gatePage = async function (U, quick) {
    const c = this._gc || (this._gc = new Client({ useDartHttpClient: true, followRedirects: false, timeout: 8, connectTimeout: 5 }));
    try { c.__tag = "따라가기"; } catch (e) { /* 속도 기록 표시용 */ }
    if (!this._jar) { try { this._jar = JSON.parse(this.pref("gate_jar", "{}")) || {}; } catch (e) { this._jar = {}; } }
    const jar = this._jar;
    const keep = () => { try { this.save("gate_jar", JSON.stringify(jar).substring(0, 4000)); } catch (e) { /* 저장 실패는 넘어감 */ } };
    // 0.2.13: 쿠키를 직접 붙이면 앱이 가진 쿠키(웹뷰 인증 포함)를 안 붙임 → 먼저 앱에 맡기고("app"), 맴돌면 직접 붙이기("jar"). 된 방식을 기억해 먼저 씀
    const hops = [];
    const run = async (useJar) => {
        const seen = {};
        let u = U, ref = this.getBaseUrl() + "/";
        for (let i = 0; i < 12; i++) {
            const host = ((/^https?:\/\/([^/?#]+)/i.exec(u) || [])[1] || "").toLowerCase();
            const h = { Referer: ref };
            if (useJar && jar[host]) h.Cookie = Object.keys(jar[host]).map((k) => k + "=" + jar[host][k]).join("; ");
            let r;
            try { r = await c.get(u, h); } catch (e) { hops.push(host + " 연결 실패"); return ""; }
            const code = Number(r.statusCode), hd = r.headers || {};
            let got = 0;
            for (const k of Object.keys(hd)) {
                if (k.toLowerCase() !== "set-cookie") continue;
                for (const one of String(hd[k]).split(/,(?=\s*[A-Za-z0-9_.!$%&'*+^`|~-]+=)/)) {
                    const m = /^\s*([^=;\s]+)=([^;]*)/.exec(one);
                    if (m) { (jar[host] = jar[host] || {})[m[1]] = m[2]; got++; }
                }
            }
            hops.push((useJar ? "" : "앱 ") + host + " " + code + (got ? " 쿠키" + got : ""));
            if (code >= 300 && code < 400) {
                const lk = Object.keys(hd).find((k) => k.toLowerCase() === "location");
                if (!lk) return "";
                const nx = hhAbs(u, hd[lk]), key = nx + "|" + (useJar ? JSON.stringify(jar) : "");
                if (seen[key]) { hops.push("같은 곳 반복"); return ""; }
                seen[key] = 1; ref = u; u = nx;
                continue;
            }
            const b = String(r.body || "");
            // 0.2.17: 작품 화면을 요청했으면 회차 자료(episodes-data)가 있는 화면만 — 사이트가 첫 화면으로 넘기면 "/detail/" 링크만 보고 작품 화면으로 착각했음
            const wantDetail = /\/detail\//.test(U) && !/[?&]episode=/.test(U);
            if (code === 200 && /hoohootv\d+\./i.test(host) && HH_REAL.test(b) && (!wantDetail || /episodes-data/i.test(b))) { this._lastHost = host; return b; }
            return "";
        }
        return "";
    };
    const first = this.pref("gate_mode", "app") === "jar" ? [true, false] : [false, true];
    for (const useJar of first) {
        const b = await run(useJar);
        if (b) { keep(); this.learnHost(U, this._lastHost); this.save("gate_mode", useJar ? "jar" : "app"); if (/\/detail\//.test(U)) this.save("gate_ok_at", Date.now()); return { html: b, hops }; }
    }
    keep();
    if (quick) return { html: "", hops };
    // ② 숨은 웹뷰 (진짜 후후티비 화면이 될 때까지 최대 15초)
    if (typeof evaluateJavascriptViaWebview === "function") {
        const script = "(function(){var done=false;function send(h){if(done)return;done=true;window.flutter_inappwebview.callHandler('setResponse',h);}" +
            "function ok(){var h=document.documentElement.outerHTML;if(/hoohootv\\d+\\./i.test(location.host)&&h.length>3000&&/episodes-data|\\/detail\\/|HOOHOO/i.test(h)){send(h);return true;}return false;}" +
            "if(ok())return;var t=setInterval(function(){if(done||ok())clearInterval(t);},300);})();";
        try {
            const timeout = new Promise((ok) => setTimeout(() => ok(null), 15000));
            const w = await Promise.race([evaluateJavascriptViaWebview(U, { Referer: this.getBaseUrl() + "/" }, [script], 15), timeout]);
            const h = w == null ? "" : String(w);
            if (h.length > 3000 && HH_REAL.test(h)) { hops.push("웹뷰 성공"); return { html: h, hops }; }
            hops.push(w == null ? "웹뷰 시간 초과" : "웹뷰 화면 아님");
        } catch (e) { hops.push("웹뷰 오류"); }
    } else hops.push("웹뷰 없음");
    return { html: "", hops };
};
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
    const A = authKit((k, d) => ext.pref.call(ext, "auth_" + k, d), (k, v) => ext.save.call(ext, "auth_" + k, v));
    const html = ext.html;
    ext.html = async function (p, page) {
        try {
            const b = await html.call(this, p, page);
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
// ── 요청 줄이기 (0.2.11, 2026-11-30 사용자 "1 2 진행" — 짧은 시간에 요청이 많으면 사이트 인증이 더 자주 뜸):
// ① 받은 화면을 잠시 기억(목록·검색·첫 화면 5분, 작품 3분) — 같은 화면을 다시 열거나 표지 찾기가 작품·검색·첫 화면을 또 받을 때 사이트에 다시 묻지 않음.
//    재생용 회차 화면(season·episode 가 붙은 주소)은 매번 새로 받음. ② 사이트 요청 사이 0.35초 간격.
(function () {
    const ext = DefaultExtension.prototype;
    const PAGES = new Map();
    const html = ext.html;
    ext.html = async function (p, page) {
        const path = String(p || "");
        if (/[?&](?:season|episode)=/i.test(path)) return html.apply(this, arguments);
        const key = this.getBaseUrl() + path + "|" + (page || 1), ttl = /\/detail\//.test(path) ? 180000 : 300000, hit = PAGES.get(key);
        if (hit && Date.now() - hit.at < ttl) return hit.body;
        const body = await html.apply(this, arguments);
        if (typeof body === "string" && body.length > 2000 && (!/\/detail\//.test(path) || /episodes-data/i.test(body))) {
            PAGES.set(key, { at: Date.now(), body });
            if (PAGES.size > 40) PAGES.delete(PAGES.keys().next().value);
        }
        return body;
    };
    let last = 0;
    const request = ext.request;
    ext.request = async function (u) {
        if (/hoohootv\d+\./i.test(String(u || ""))) {
            const wait = last + 350 - Date.now();
            if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
            last = Date.now();
        }
        return request.apply(this, arguments);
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
})("hh_");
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
    return; // 2026-12-01 끔: 글자 파일 화면에선 웹뷰 답이 안 와 매번 5초 기다리다 실패(1시간마다) — 한 번도 성공 못 함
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
            if (Number(page) !== 1) return fn.apply(this, arguments);
            const side = Promise.resolve().then(webUaLearn).catch(() => 0); // 0.2.20: 목록과 동시에
            try { return await fn.apply(this, arguments); } finally { await side; }
        };
    }
})();

// ---------- 0.2.19 (2026-12-01): 작품 화면 대신 다른 화면이 오면 넘김을 쿠키와 함께 직접 따라가 다시 받기 ----------
// 후후티비가 세션 다리 넘김(다른 도메인을 거쳐 돌아오기)을 넣은 뒤, 망가요미 통신이 작품이 아닌 화면(첫 화면 등)에 도착하는 일이 있음
// → 회차 자료(episodes-data)가 없으면 gatePage(한 단계씩·쿠키 함께)로 다시, 그래도 안 되면 받은 화면 제목·넘김 경로를 오류에 붙임
(function () {
    const ext = DefaultExtension.prototype, html = ext.html;
    ext.html = async function (p, page) {
        const path = String(p || ""), body = await html.apply(this, arguments);
        const wantDetail = /\/detail\//.test(path) && !/[?&]episode=/.test(path);
        if (!wantDetail || /episodes-data/i.test(String(body || ""))) return body;
        const U = this.getBaseUrl() + path.replace(/[^\x00-\x7f]+/g, encodeURIComponent);
        const title = ((/<title[^>]*>([^<]{0,60})/i.exec(String(body || "")) || [])[1] || "-").trim();
        let g = { html: "", hops: [] };
        try { g = await this.gatePage(U, true); } catch (e) { g = { html: "", hops: ["다시 받기 실패 " + String((e && e.message) || e).slice(0, 60)] }; }
        if (g.html && /episodes-data/i.test(g.html)) return g.html;
        throw Error("회차 JSON(episodes-data)이 없습니다. [받은 화면 \"" + title + "\" " + String(body || "").length + "자 · 다시 받기 넘김 " + (g.hops || []).join(" → ").slice(0, 160) + "]");
    };
})();

// ---------- 0.2.23 (2026-12-02): 목록 카드를 글자 그대로 바로 찾기 ----------
// 속도 기록: 목록 첫 쪽 7.0초 중 3.4초가 통신 밖 시간 — 카드 읽기가 화면의 모든 li 칸마다 앱 화면 분석기를 여러 번 불러서(망가요미는 부를 때마다
// 확장을 새로 띄워 늘 "처음 실행", 시험 화면에서 0.6초 대 0.001초). 같은 규칙(li 칸 안 · 작품 링크 a.thumb 먼저 · 그 안 그림 · 이름은 .subject a → alt → title)을
// 글자에서 바로 찾고, 하나도 못 찾으면 원래 방식 그대로
(function () {
    const P = DefaultExtension.prototype, dom = P.cards0;
    const ent = (t) => String(t || "").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
        .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
    const av = (tag, name) => { const m = new RegExp("\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i").exec(tag); return m ? ent(m[1] != null ? m[1] : m[2]).trim() : ""; };
    const clean = (t) => ent(String(t || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
    P.cards0 = function (h, out, seen) {
        try {
            const html = String(h || ""), base = this.getBaseUrl() + "/", fast = [];
            for (const box of html.match(/<li[\s>][\s\S]*?<\/li>/gi) || []) {
                const as = [...box.matchAll(/<a\b[^>]*>/gi)].map((m) => ({ tag: m[0], at: m.index + m[0].length })).filter((x) => /\/detail\//.test(av(x.tag, "href")));
                const a = as.find((x) => /(^|\s)thumb(\s|$)/.test(av(x.tag, "class"))) || as[0];
                if (!a) continue;
                const end = box.indexOf("</a>", a.at), img = (/<img\b[^>]*>/i.exec(box.slice(a.at, end < 0 ? undefined : end)) || [])[0];
                if (!img) continue;
                let link; try { link = detail(av(a.tag, "href")); } catch (_) { continue; }
                const sub = /class\s*=\s*["'][^"']*\bsubject\b[^"']*["'][^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i.exec(box);
                const name = (sub && clean(sub[1])) || av(img, "alt") || av(a.tag, "title");
                if (!name || seen.has(link) || fast.some((x) => x.link === link)) continue;
                fast.push({ name, link, imageUrl: absolute(base, av(img, "data-src") || av(img, "src")) });
            }
            if (fast.length) { for (const x of fast) { seen.add(x.link); out.push(x); } return out; }
        } catch (_) { /* 원래 방식으로 */ }
        return dom.apply(this, arguments);
    };
})();

// ---------- 실사용 속도 기록 (2026-12-01) ----------
// 목록·작품·재생(웹툰은 그림)이 3초를 넘기면 단계별 시간 한 줄을 진단 서버로 보냄(화면엔 아무것도 안 바뀜).
// 사이트·주소 목록(저장소)·웹뷰·그 밖 서버별 요청 수·합계·가장 긴 한 번·실패 코드만(주소의 ? 뒤·작품 제목·검색어는 안 보냄).
// 같은 단계는 2분에 한 번. 망가요미는 부를 때마다 확장을 새로 띄우므로 한 번 부를 때의 요청만 모임.
(function (P) {
    const URL = "https://wc812c4af1e.k8293d9725b.workers.dev", S = mangayomiSources[0];
    const KEY = "hoohootv";
    const G = globalThis, LOG = (G.__perf = G.__perf || { on: 0, reqs: [] });
    const host = (u) => (/^https?:\/\/([^/?#:]+)/i.exec(String(u || "")) || [])[1]?.toLowerCase().replace(/^www\./, "") || "";
    const fam = (h) => h.replace(/\d+/g, "").split(".").slice(-2).join(".");
    if (!G.__perfPatched && typeof Client === "function") {
        G.__perfPatched = 1;
        for (const m of ["get", "post", "head"]) {
            const f = Client.prototype[m];
            if (typeof f !== "function") continue;
            Client.prototype[m] = async function (u) {
                const h = host(u), t = Date.now(), tag = (this && this.__tag) || "";
                if (!LOG.on || h === host(URL)) return f.apply(this, arguments);
                try {
                    const r = await f.apply(this, arguments);
                    LOG.reqs.push({ h, ms: Date.now() - t, c: Number(r && r.statusCode) || 0, tag });
                    return r;
                } catch (e) { LOG.reqs.push({ h, ms: Date.now() - t, c: -1, tag, e: why(e) }); throw e; }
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
    // 0.2.31: 실패 이유를 짧은 말로(주소·글 내용은 안 보냄)
    function why(e) {
        const m = String((e && e.message) || e || "");
        return /timeout|timed out/i.test(m) ? "시간초과" : /redirect/i.test(m) ? "넘김반복" : /handshake|certificate|tls|ssl/i.test(m) ? "보안연결"
            : /connect|socket|refused|reset|host|network/i.test(m) ? "연결" : "기타";
    }
    // 0.2.31: 실패가 있으면 요청 순서 그대로(사=사이트, 따=한 단계씩 따라가기 통신, 2초 넘는 것만 시간) — 어느 단계가 왜 실패했는지 보이게
    function flow(b) {
        if (!LOG.reqs.some((r) => r.c === -1)) return "";
        return " · 순서 " + LOG.reqs.slice(0, 14).map((r) => {
            const k = r.h === "웹뷰" ? "웹뷰" : r.h && fam(r.h) === b ? "사" : r.h.split(".").slice(-2, -1)[0] || r.h;
            return k + (r.tag ? "(따)" : "") + " " + (r.c === -1 ? "실패:" + r.e : r.c) + (r.ms >= 2000 ? " " + sec(r.ms) : "");
        }).join(" → ");
    }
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
            " · 요청 밖 " + sec(Math.max(0, total - sum)) + flow(b);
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
    const DIAG_URL = "https://wc812c4af1e.k8293d9725b.workers.dev", DIAG_KEY = "hoohootv", S = mangayomiSources[0], TO = { to: 1 };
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
                // 사이트가 중간 주소로 계속 넘기면(넘김 반복) 확장이 실제로 쓰는 단계별 따라가기로 한 번 더 (휴대폰 주소 감시가 늘 실패하던 것, 2026-12-04)
                if (out.e && /redirect/i.test(out.e) && typeof self.gatePage === "function") {
                    try { const g = await race(self.gatePage(t.url), 10000); if (g !== TO && g && g.html) out = { s: 200, u: t.url, h: { via: "gate" }, b: String(g.html).slice(0, 800000) }; } catch (_) {}
                }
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
