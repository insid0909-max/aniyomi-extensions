package eu.kanade.tachiyomi.animeextension.ko.tvroom

import android.annotation.SuppressLint
import android.app.Application
import android.content.SharedPreferences
import android.os.Handler
import android.os.Looper
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.preference.EditTextPreference
import androidx.preference.PreferenceScreen
import eu.kanade.tachiyomi.animesource.ConfigurableAnimeSource
import eu.kanade.tachiyomi.animesource.model.AnimeFilter
import eu.kanade.tachiyomi.animesource.model.AnimeFilterList
import eu.kanade.tachiyomi.animesource.model.AnimeUpdateStrategy
import eu.kanade.tachiyomi.animesource.model.AnimesPage
import eu.kanade.tachiyomi.animesource.model.SAnime
import eu.kanade.tachiyomi.animesource.model.SEpisode
import eu.kanade.tachiyomi.animesource.model.Video
import eu.kanade.tachiyomi.network.GET
import okhttp3.Headers
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONObject
import org.jsoup.Jsoup
import org.jsoup.nodes.Document
import rx.Observable
import java.io.ByteArrayInputStream
import java.util.Calendar
import java.util.TimeZone
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * 후후티비 (hoohootv).
 * 목록: /tv/분류, /movie/분류 (?page=N), 작품: /detail/ID/ (회차는 ?season=S&episode=E),
 * 회차 목록은 작품 페이지의 episodes-data(JSON), 영상은 플레이어(iframe) 안에서 찾고 없으면 숨은 화면(WebView)으로 찾는다.
 */
class HoohooTV(private val kind: Int = KIND_ALL) : DiagSource("hoohootv"), ConfigurableAnimeSource {

    override val name = when (kind) {
        KIND_MOVIE -> "후후티비 영화"
        KIND_DRAMA -> "후후티비 드라마"
        else -> "후후티비"
    }
    override val lang = "ko"
    override val supportsLatest = kind == KIND_ALL

    // ================= 주소와 설정 =================
    // 영화·드라마 소스도 주소·설정·작품 정보 저장을 기본 "후후티비" 소스와 같이 씀
    private fun prefs(): SharedPreferences? = runCatching {
        val app = Class.forName("android.app.ActivityThread")
            .getMethod("currentApplication")
            .invoke(null) as? Application
        app?.getSharedPreferences("source_${generateId("후후티비", lang, versionId)}", 0)
    }.getOrNull()

    // 주소: 직접 넣은 주소(접속되는 동안, 더 새 번호가 확인되면 그 주소로 바뀜) > 자동으로 찾은 주소 > 기본 주소.
    // 직접 넣은 주소가 끊겨 자동으로 새 주소를 찾으면 그 주소를 "끊긴 주소"로 표시해 두고 자동 주소를 씀
    override val baseUrl: String
        get() {
            val p = prefs()
            fun clean(key: String) = p?.getString(key, "")?.trim()?.trimEnd('/').orEmpty()

            // 확장 업데이트로 바뀐 기본 주소보다 옛 번호인 주소는 쓰지 않음
            fun usable(u: String) = DOMAIN_REGEX.matches(u) && hostNumber(u) !in 1 until hostNumber(DEFAULT_BASE_URL)
            val manual = clean(PREF_DOMAIN_KEY)
            val auto = clean(PREF_AUTO_FOUND)
            if (DOMAIN_REGEX.matches(manual) && manual.substringAfter("://") != clean(PREF_MANUAL_DEAD)) {
                // 직접 넣은 주소는 바로 씀. 단 그보다 번호가 큰 진짜 주소가 확인되면(자동 찾기 켜짐) 그 주소로 바꾸고 설정 칸도 고침
                if (usable(auto) && auto != manual && hostNumber(auto) > hostNumber(manual) && autoDomain()) {
                    p?.edit()?.putString(PREF_DOMAIN_KEY, auto)?.remove(PREF_MANUAL_DEAD)?.apply()
                    return auto
                }
                return manual
            }
            return if (usable(auto)) auto else DEFAULT_BASE_URL
        }

    /** 자동으로 찾은 주소 저장. 지금 쓰던 주소가 직접 넣은 주소였으면 끊긴 주소로 표시 */
    private fun saveFound(oldHost: String, newHost: String) {
        val p = prefs() ?: return
        val manual = p.getString(PREF_DOMAIN_KEY, "")?.trim()?.trimEnd('/').orEmpty().substringAfter("://")
        p.edit().putString(PREF_AUTO_FOUND, "https://$newHost")
            .apply { if (manual.isNotEmpty() && manual == oldHost) putString(PREF_MANUAL_DEAD, oldHost) }
            .apply()
    }

    private fun hostNumber(url: String): Int =
        SUBDOMAIN_REGEX.matchEntire(url.substringAfter("://").substringBefore('/'))?.groupValues?.get(2)?.toIntOrNull() ?: 0

    override val client: OkHttpClient = network.client.newBuilder()
        .apply { interceptors().add(0, FriendlyNet) }
        .addInterceptor(PageCache(Regex("^/detail/")))
        .addInterceptor(SiteRateLimit(HOST_REGEX, RATE_GAP_MS, skipImages = true))
        .addInterceptor { chain -> posterRetry(chain) }
        .addInterceptor { chain ->
            // 사이트가 새 주소로 넘겨 주면 그 주소를 저장 (다음부터 바로 새 주소로)
            val res = chain.proceed(chain.request())
            val from = chain.request().url.host
            val to = res.request.url.host
            if (res.code == 200 && from != to && HOST_REGEX.matches(from) && SUBDOMAIN_REGEX.matches(to)) saveFound(from, to)
            res
        }
        .addInterceptor { chain -> domainIntercept(chain) }
        .addInterceptor(NoticeFollow(HOST_REGEX, "/detail/"))
        .addInterceptor(RetryOnce(HOST_REGEX))
        .addInterceptor { chain -> endOfList(chain) }
        .build()

    // 포스터는 사이트 주소에 있어서 한꺼번에 받다가 가끔 실패(빈칸)함 → 잠깐 쉬고 한 번 더 받음
    private fun posterRetry(chain: okhttp3.Interceptor.Chain): Response {
        val req = chain.request()
        if (req.method != "GET" || !HOST_REGEX.matches(req.url.host) || !isImage(req)) return chain.proceed(req)
        val res = try {
            chain.proceed(req)
        } catch (e: java.io.IOException) {
            if (chain.call().isCanceled()) throw e
            Thread.sleep(POSTER_RETRY_MS)
            return chain.proceed(req)
        }
        val bad = res.code == 403 || res.code == 429 || res.code >= 500 ||
            res.header("Content-Type").orEmpty().contains("html", ignoreCase = true)
        if (!bad || chain.call().isCanceled()) return res
        res.close()
        Thread.sleep(POSTER_RETRY_MS)
        return chain.proceed(req)
    }

    private fun isImage(req: Request): Boolean = NoticeFollow.IMAGE_PATH.containsMatchIn(req.url.encodedPath)

    // 목록 끝을 넘어선 페이지가 404면 오류 대신 "더 없음"으로 처리
    private fun endOfList(chain: okhttp3.Interceptor.Chain): Response {
        val req = chain.request()
        val res = chain.proceed(req)
        val page = req.url.queryParameter("page")?.toIntOrNull() ?: 0
        if (res.code != 404 || page < 2 || !HOST_REGEX.matches(req.url.host) || req.url.encodedPath.startsWith("/detail/")) return res
        res.close()
        return res.newBuilder().code(200).message("OK")
            .body("<html></html>".toResponseBody("text/html; charset=utf-8".toMediaType())).build()
    }

    // ================= 도메인 자동 찾기 =================
    // 주소가 fo.hoohootv459.xyz → fp → bd.hoohootv460.xyz → dw.hoohootv461.xyz → au.hoohootv462.xyz 처럼 앞 글자가 바뀌거나(아무 글자로) 숫자가 바뀜.
    // 두 글자가 통째로 바뀌면 짐작할 수 없어서, 주소 안내 사이트에 적힌 주소와 옛 주소가 넘겨 주는 주소를 먼저 씀.
    // 접속이 안 되거나 막히면 다음 글자·숫자 주소를 차례로 열어 보고, 진짜 후후티비인 주소를 저장해 다시 요청한다.
    private fun autoDomain(): Boolean = prefs()?.getBoolean(PREF_AUTO_DOMAIN, true) ?: true

    private fun domainIntercept(chain: okhttp3.Interceptor.Chain): Response {
        val req = chain.request()
        val baseHost = baseUrl.toHttpUrlOrNull()?.host
        // 포스터 이미지 실패는 주소가 바뀐 신호로 보지 않음
        if (baseHost == null || req.url.host != baseHost || !autoDomain() || isImage(req)) return chain.proceed(req)

        fun retryOn(found: String): Response {
            saveFound(baseHost, found)
            return chain.proceed(req.newBuilder().url(req.url.newBuilder().host(found).build()).build())
        }

        val res = try {
            chain.proceed(req)
        } catch (e: java.io.IOException) {
            val found = discoverDomain(baseHost) ?: throw e
            return retryOn(found)
        }
        // Cloudflare 보안 확인(403·503 "Just a moment")은 주소가 바뀐 게 아님 → 앱이 원래 하는 보안 확인(숨은 웹뷰)에 맡김 (2026-11-29)
        if (isCfChallenge(res)) return res
        // 옛 주소가 주소 안내 사이트(hoohootv1.com 등)로 넘겨 버려도 끊긴 것으로 봄
        val dead = !SUBDOMAIN_REGEX.matches(res.request.url.host) || res.code == 403 || res.code == 451 || res.code >= 500 ||
            notSiteList(req, res)
        if (req.method == "GET" && dead) {
            // 옛 주소가 넘겨 준 안내 글(휴대폰에선 "후후티비 최신 주소 안내" 글)에 새 주소가 적혀 있음 → 그 글도 같이 봄
            val hint = if (!SUBDOMAIN_REGEX.matches(res.request.url.host)) runCatching { res.peekBody(500_000).string() }.getOrNull() else null
            val found = discoverDomain(baseHost, hint = hint)
            if (found == null) {
                if (!isListPath(req)) return res
                res.close()
                val why = probeNote().take(90).let { if (it.isEmpty()) "" else " [$it]" }
                throw java.io.IOException("후후티비 주소가 바뀐 것 같아요. 웹뷰로 열어 새 주소를 확인한 뒤 그 주소(예: aio.hoohootv483.xyz)를 검색창에 붙여 넣어 주세요.$why")
            }
            res.close()
            return retryOn(found)
        }
        if (req.method == "GET" && res.isSuccessful) {
            checkNewerLater(baseHost)
            if (isListPath(req)) checkWebViewLater(baseHost)
        }
        return res
    }

    private fun isCfChallenge(res: Response): Boolean {
        if (res.code != 403 && res.code != 503) return false
        if (res.header("cf-mitigated").equals("challenge", true)) return true
        if (res.header("Server")?.contains("cloudflare", true) != true) return false
        val body = runCatching { res.peekBody(200_000).string() }.getOrNull() ?: return false
        return CF_CHALLENGE.containsMatchIn(body)
    }

    private fun isListPath(req: Request): Boolean {
        val path = req.url.encodedPath
        return LIST_PATHS.any { path == it || path.startsWith("$it/") } && (req.url.queryParameter("page")?.toIntOrNull() ?: 1) < 2
    }

    // 목록 첫 쪽(검색 결과는 빼고)이 "페이지 없음"(404)이거나, 열리긴 해도 후후티비 화면이 아니면(빈 페이지·광고 등) 주소가 바뀐 것으로 봄
    private fun notSiteList(req: Request, res: Response): Boolean {
        if (req.method != "GET" || !isListPath(req)) return false
        if (res.code == 404) return true
        if (!res.isSuccessful || !res.header("Content-Type").orEmpty().contains("html", ignoreCase = true)) return false
        val body = runCatching { res.peekBody(300_000).string() }.getOrNull() ?: return false
        // 사이트 이름도 작품 링크도 없으면 후후티비 화면이 아님
        return !body.contains(SITE_MARKER) && !body.contains("/detail/")
    }

    @Volatile private var lastCookieScan = 0L

    // 웹뷰로 새 주소에 들어갔다 오면 그 주소의 쿠키가 휴대폰(웹뷰와 확장이 같이 쓰는 보관함)에 남음.
    // 목록을 열 때(30초에 한 번) 번호가 더 큰 후보 주소 중 쿠키가 있는 주소를 찾아, 진짜 후후티비면 바로 그 주소로 바꿈
    private fun checkWebViewLater(baseHost: String) {
        if (!autoDomain()) return
        val now = System.currentTimeMillis()
        if (now - lastCookieScan < COOKIE_SCAN_MS) return
        lastCookieScan = now
        Thread {
            runCatching { webViewHost(baseHost)?.let { saveFound(baseHost, it) } }
        }.start()
    }

    private fun webViewHost(currentHost: String): String? = probeHosts(cookieHosts(currentHost, sameNumber = false), currentHost)

    /**
     * 웹뷰로 들어갔던(쿠키가 남은) 후후티비 주소들. 휴대폰 안 쿠키 보관함만 보므로 인터넷 요청 없음.
     * 지금 주소가 잘 열릴 때는 번호가 더 큰 주소만 (같은 번호의 다른 글자 주소는 예전에 쓰던 주소의 쿠키일 수 있어서 왔다 갔다 하지 않게 뺌),
     * 지금 주소가 끊겼을 때는 같은 번호의 다른 글자 주소도 봄
     */
    private fun cookieHosts(currentHost: String, sameNumber: Boolean): List<String> = runCatching {
        val m = SUBDOMAIN_REGEX.matchEntire(currentHost) ?: return emptyList()
        val n = m.groupValues[2].toIntOrNull() ?: return emptyList()
        val tld = m.groupValues[3]
        val head = m.groupValues[1].dropLast(2) // 세 글자 이상이면 앞부분은 그대로 두고 끝 두 글자만 바꿔 봄
        val cm = android.webkit.CookieManager.getInstance()
        val abc = "abcdefghijklmnopqrstuvwxyz"
        (n + 3 downTo if (sameNumber) n else n + 1).asSequence()
            .flatMap { num -> abc.asSequence().flatMap { a -> abc.asSequence().map { b -> "$head$a$b.hoohootv$num.$tld" } } }
            .filter { it != currentHost && !cm.getCookie("https://$it").isNullOrEmpty() }
            .take(5).toList()
    }.getOrDefault(emptyList())

    /** 검색창에 붙여 넣은 후후티비 주소가 지금 주소와 다르고 진짜 후후티비면 그 주소를 직접 넣은 주소로 바로 씀 */
    private fun adoptPasted(query: String): String? {
        val host = PASTED_HOST_REGEX.find(query.trim())?.groupValues?.get(1)?.lowercase() ?: return null
        val current = baseUrl.toHttpUrlOrNull()?.host
        if (!SUBDOMAIN_REGEX.matches(host) || host == current) return null
        val ok = probeHosts(listOf(host), current.orEmpty()) ?: return null
        prefs()?.edit()?.putString(PREF_DOMAIN_KEY, "https://$ok")?.putString(PREF_AUTO_FOUND, "https://$ok")
            ?.remove(PREF_MANUAL_DEAD)?.apply()
        return "https://$ok"
    }

    // 옛 주소가 한동안 같이 열리면 위의 자동 찾기가 안 돌아서, 10분에 한 번은 주소 안내 사이트·다음 번호 주소를 가볍게 확인.
    // 찾으면 자동 주소로 저장 (직접 넣은 주소가 접속되는 동안은 그 주소를 계속 씀)
    private fun checkNewerLater(baseHost: String) {
        val p = prefs() ?: return
        val now = System.currentTimeMillis()
        if (now - p.getLong(PREF_LAST_NEWER_CHECK, 0L) < NEWER_CHECK_MS) return
        p.edit().putLong(PREF_LAST_NEWER_CHECK, now).apply()
        Thread {
            runCatching {
                discoverDomain(baseHost, newerOnly = true)?.let {
                    if (baseUrl.toHttpUrlOrNull()?.host == baseHost) p.edit().putString(PREF_AUTO_FOUND, "https://$it").apply()
                }
            }
        }.start()
    }

    // 주소 확인용 통신: 앱 기본 통신(쿠키·DNS 설정 공유)에 시간 제한만 따로 (2026-11-18 al.hoohootv483: 웹뷰는 열리는데
    // 따로 만든 단순 통신(연결 4초)으로는 "연결 실패" — 앱 설정·기다리는 시간 차이)
    private val probeClient: OkHttpClient by lazy {
        network.client.newBuilder()
            .connectTimeout(6, TimeUnit.SECONDS)
            .readTimeout(8, TimeUnit.SECONDS)
            .callTimeout(12, TimeUnit.SECONDS)
            .build()
    }

    @Volatile private var lastDiscover = 0L

    private fun discoverDomain(currentHost: String, newerOnly: Boolean = false, hint: String? = null): String? = synchronized(DISCOVER_LOCK) {
        val now = System.currentTimeMillis()
        if (!newerOnly) {
            // 1분 안에 이미 찾아봤으면 번호 짐작은 다시 하지 않음. 단 웹뷰로 새 주소에 들어갔다 왔으면 그 주소와,
            // 텔레그래프 안내 글에 적힌 주소는 바로 확인 (2026-11-03 ah.hoohootv464: 웹뷰 다녀와서 재시도해도 1분 제한에 걸려 못 찾음)
            if (now - lastDiscover < 60_000) {
                val quick = probeClient
                val guideBody = runCatching {
                    val r = Request.Builder().url(GUIDE_URL).header("User-Agent", USER_AGENT).build()
                    quick.newCall(r).execute().use { res -> res.peekBody(500_000).string() }
                }.getOrNull().orEmpty()
                val guide = guideBody + "\n" + hint.orEmpty() + "\n" + DomainList.host("hoohootv").orEmpty()
                val fromGuide = ANNOUNCED_REGEX.findAll(guide).map { it.value.lowercase() }
                    .filter { SUBDOMAIN_REGEX.matches(it) && it != currentHost }.distinct().toList()
                return probeHosts((fromGuide + cookieHosts(currentHost, sameNumber = true)).distinct(), currentHost)
                    ?: trustAnnounced(trustedHosts(guideBody), currentHost)
            }
            lastDiscover = now
        }
        val m = SUBDOMAIN_REGEX.matchEntire(currentHost) ?: return null
        val (prefix, num, tld) = m.destructured
        val first = prefix.dropLast(1)
        val n = num.toIntOrNull() ?: return null
        val abc = "abcdefghijklmnopqrstuvwxyz"
        val start = abc.indexOf(prefix.last()).coerceAtLeast(0)
        val plain = probeClient
        // 주소 안내 사이트에 적힌 후후티비 주소들 (번호 큰 것 먼저)
        // 안내 사이트 첫 화면은 이제 소개 글뿐이고, /home 이 "최신 주소 안내" 글로 넘겨 줌 (한국에서만) → 둘 다 + 옛 주소가 넘겨 준 글
        // + 사이트가 알려 주는 텔레그래프 "후후티비 최신 주소 안내" 글 (어디서나 열리고 바뀐 날 갱신됨, 2026-10-28 al.hoohootv463)
        var guideBody = ""
        val announced = (
            listOf(PORTAL_URL + "home", PORTAL_URL, GUIDE_URL).joinToString("\n") { u ->
                runCatching {
                    val r = Request.Builder().url(u).header("User-Agent", USER_AGENT).build()
                    plain.newCall(r).execute().use { res -> res.peekBody(500_000).string() }
                }.getOrNull().orEmpty().also { if (u == GUIDE_URL) guideBody = it }
            } + "\n" + hint.orEmpty() + "\n" + DomainList.host("hoohootv").orEmpty() // 저장소 주소 목록 파일(domains.json)
            ).let { body ->
            ANNOUNCED_REGEX.findAll(body).map { it.value.lowercase() }
                .filter { SUBDOMAIN_REGEX.matches(it) }.distinct()
                .sortedByDescending { SUBDOMAIN_REGEX.matchEntire(it)!!.groupValues[2].toInt() }.toList()
        }
        fun numOf(h: String) = SUBDOMAIN_REGEX.matchEntire(h)?.groupValues?.get(2)?.toIntOrNull() ?: 0
        // 1) 주소 안내 사이트에 적힌 주소만 먼저 확인 (앞 글자가 통째로 바뀌어도 찾음, 몇 초면 끝남).
        //    가볍게 확인할 때는 번호가 더 크거나, 같은 번호라도 지금 주소가 안내에서 빠진 경우만
        val fromPortal = announced.filter { h ->
            h != currentHost && (!newerOnly || numOf(h) > n || (numOf(h) == n && currentHost !in announced))
        }
        // 웹뷰로 새 주소에 들어갔다 왔으면 그 주소도 같이 확인 (목록이 안 열려서 웹뷰로 새 주소를 찾아 들어간 경우)
        val fromWebView = cookieHosts(currentHost, sameNumber = !newerOnly).filter { it !in fromPortal }
        probeHosts(fromPortal + fromWebView, currentHost)?.let { return it }
        // 텔레그래프 안내 글·주소 목록(domains.json)에 적힌 주소는 확인이 실패해도 그대로 씀 (2026-11-18 al.hoohootv483: 안내 글에서
        // 제대로 읽고도 확장 쪽 확인만 "연결 실패"라 버렸음 — 웹뷰로는 열림). 지금보다 번호가 같거나 큰 것만.
        // 옛 주소가 넘겨 준 글·hoohootv1.com 화면의 주소는 확인한 뒤에만 씀. 지금 주소가 끊겼을 때만 — 1시간마다 하는 가벼운 확인은
        // 확인이 통과한 주소로만 옮김 (2026-11-18 예전 fs.465 는 잘 되는데 새 483 은 휴대폰 앱에서 "연결 실패" → 잘 되던 주소를 버리게 됨)
        if (!newerOnly) trustAnnounced(trustedHosts(guideBody), currentHost)?.let { return it }
        // 2) 못 찾으면 짐작: 숫자 +1 ~ +3 에서 같은 앞 글자 → 모든 끝 글자 (가까운 글자부터), 같은 숫자의 다음 글자들.
        //    1시간마다 하는 가벼운 확인에서는 같은 앞 글자의 다음 번호만
        val newer = (1..3).map { d -> "$prefix.hoohootv${n + d}.$tld" } +
            (1..3).flatMap { d -> (0 until 26).map { "$first${abc[(start + it) % 26]}.hoohootv${n + d}.$tld" } }
        val same = (1 until 26).map { "$first${abc[(start + it) % 26]}.hoohootv$n.$tld" }
        val guesses = if (newerOnly) newer.take(3) else same + newer
        return probeHosts(guesses.distinct().filter { it != currentHost && it !in fromPortal }, currentHost)
    }

    /** 믿어도 되는 곳(텔레그래프 안내 글 + 주소 목록 domains.json)에 적힌 후후티비 주소 */
    private fun trustedHosts(guideBody: String): List<String> =
        ANNOUNCED_REGEX.findAll(guideBody + "\n" + DomainList.host("hoohootv").orEmpty()).map { it.value.lowercase() }
            .filter { SUBDOMAIN_REGEX.matches(it) }.distinct().toList()

    /** 지금 주소가 끊겼을 때만: 믿는 주소 중 지금보다 번호가 같거나 큰 것, 번호가 가장 큰 것 (확인 없이) */
    private fun trustAnnounced(trusted: List<String>, currentHost: String): String? {
        fun numOf(h: String) = SUBDOMAIN_REGEX.matchEntire(h)?.groupValues?.get(2)?.toIntOrNull() ?: 0
        val cur = numOf(currentHost)
        val pick = trusted.filter { it != currentHost && SUBDOMAIN_REGEX.matches(it) && numOf(it) >= cur }
            .maxByOrNull { numOf(it) } ?: return null
        runCatching {
            val p = prefs()
            val old = p?.getString(PREF_PROBE_NOTE, "").orEmpty()
            p?.edit()?.putString(PREF_PROBE_NOTE, "$old · 안내 글 주소 $pick 로 바꿈 (확인 실패해도)")?.apply()
        }
        return pick
    }

    /** 후보 주소의 /home 을 동시에 열어 진짜 후후티비인 주소 중 번호가 가장 큰 것 */
    private fun probeHosts(candidates: List<String>, currentHost: String): String? {
        if (candidates.isEmpty()) return null
        val plain = probeClient
        val pool = java.util.concurrent.Executors.newFixedThreadPool(8)
        val notes = java.util.concurrent.ConcurrentHashMap<String, String>()
        return try {
            val futures = candidates.map { host ->
                pool.submit<String?> {
                    runCatching {
                        val r = Request.Builder().url("https://$host/home").header("User-Agent", USER_AGENT).build()
                        plain.newCall(r).execute().use { res ->
                            val fh = res.request.url.host
                            val body = if (res.code == 200) res.peekBody(300_000).string() else ""
                            // 2026-11-11: 사이트 꾸밈이 바뀌어 "HOOHOO TV" 글자가 없어도 작품 링크(/detail/)가 있으면 진짜 화면으로 봄
                            val real = body.contains(SITE_MARKER) || DETAIL_REGEX.containsMatchIn(body)
                            val ok = SUBDOMAIN_REGEX.matches(fh) && res.code == 200 && real
                            notes[host] = when {
                                ok -> "열림"
                                !SUBDOMAIN_REGEX.matches(fh) -> "${fh}로 넘김"
                                res.code != 200 -> "HTTP ${res.code}"
                                else -> "후후티비 화면 아님"
                            }
                            if (ok) fh else null
                        }
                    }.onFailure {
                        notes[host] = when (it) {
                            is java.net.UnknownHostException -> "주소 없음"
                            is java.net.SocketTimeoutException, is java.io.InterruptedIOException -> "연결 실패(시간 초과)"
                            is javax.net.ssl.SSLException -> "연결 실패(SSL)"
                            else -> "연결 실패(${it.javaClass.simpleName.take(20)})"
                        }
                    }.getOrNull()
                }
            }
            val found = futures.mapNotNull { runCatching { it.get() }.getOrNull() }.filter { it != currentHost }
            saveProbeNote(candidates, notes)
            // 열리는 주소 중 번호가 가장 큰 것 (같으면 후보 순서대로)
            found.maxByOrNull { SUBDOMAIN_REGEX.matchEntire(it)?.groupValues?.get(2)?.toIntOrNull() ?: 0 }
        } finally {
            pool.shutdown()
        }
    }

    // 마지막 주소 확인 결과(필터 🔎 줄·오류 괄호에 보여 줌 — 다음에 또 못 찾으면 어느 주소가 왜 안 됐는지 바로 보이게)
    private fun saveProbeNote(candidates: List<String>, notes: Map<String, String>) {
        // 번호 짐작(후보 수십 곳)은 앞의 안내 글 주소 결과를 덮지 않고 한 마디만 덧붙임
        if (candidates.size > 10) {
            val opened = notes.count { it.value == "열림" }
            val prev = probeNote().substringBefore(" · 짐작")
            prefs()?.edit()?.putString(PREF_PROBE_NOTE, "$prev · 짐작 ${candidates.size}곳 중 열림 $opened")?.apply()
            return
        }
        val time = java.text.SimpleDateFormat("MM.dd HH:mm", java.util.Locale.KOREA).format(java.util.Date())
        val text = candidates.take(4).joinToString(" · ") { "${it.substringBefore(".hoohootv")}.${it.substringAfter(".hoohootv").substringBefore('.')} ${notes[it] ?: "?"}" } +
            if (candidates.size > 4) " 외 ${candidates.size - 4}곳" else ""
        prefs()?.edit()?.putString(PREF_PROBE_NOTE, "$time $text")?.apply()
    }

    private fun probeNote(): String = prefs()?.getString(PREF_PROBE_NOTE, "").orEmpty()

    override fun headersBuilder(): Headers.Builder = super.headersBuilder()
        .set("User-Agent", USER_AGENT)
        .set("Referer", "$baseUrl/")

    private fun h(): Headers = headersBuilder().build()

    // ================= 목록 =================
    private fun listUrl(path: String, page: Int): String {
        val b = "$baseUrl$path".toHttpUrl().newBuilder()
        if (page > 1) b.addQueryParameter("page", page.toString())
        return b.build().toString()
    }

    // 인기 = 사이트 "인기" 메뉴, 최신 = TV 프로그램 전체(최근 올라온 순). 영화·드라마 소스는 그 목록
    // 인기/최신 탭 규칙(필터 조건 저장)은 소스마다 따로 (분류 목록이 소스마다 다르므로)
    private fun ownPrefs(): SharedPreferences? = runCatching {
        val app = Class.forName("android.app.ActivityThread")
            .getMethod("currentApplication")
            .invoke(null) as? Application
        app?.getSharedPreferences("source_$id", 0)
    }.getOrNull()

    private fun ruleSizes() = intArrayOf(categories().size)

    private fun savedRule(popular: Boolean, page: Int): Request? =
        if (kind == KIND_DRAMA) null else TabRule.read(ownPrefs(), popular, ruleSizes())?.let { GET(listUrl(categories()[it[0]].second, page), h()) }

    override fun popularAnimeRequest(page: Int): Request = savedRule(true, page) ?: when (kind) {
        KIND_MOVIE -> GET(listUrl("/movie/all", page), h())
        KIND_DRAMA -> GET(listUrl(DRAMA_PATH, page), h())
        else -> GET(listUrl("/popular", page), h())
    }

    override fun popularAnimeParse(response: Response): AnimesPage = parseList(response.asDoc())

    override fun latestUpdatesRequest(page: Int): Request = savedRule(false, page) ?: GET(listUrl("/tv/all", page), h())

    override fun latestUpdatesParse(response: Response): AnimesPage = parseList(response.asDoc())

    // 검색 띄어쓰기: 결과가 없으면 띄어쓰기 뺀 검색어 등으로 다시 찾음(SearchSpacing)
    override fun fetchSearchAnime(page: Int, query: String, filters: AnimeFilterList): Observable<AnimesPage> =
        SearchSpacing.wrap(page, query) { q, p -> super.fetchSearchAnime(p, q, filters) }

    override fun searchAnimeRequest(page: Int, query: String, filters: AnimeFilterList): Request {
        // 웹뷰 등에서 복사한 새 주소를 붙여 넣으면 그 주소로 바로 바꿈 (작품 주소면 그 작품, 아니면 첫 화면 목록)
        adoptPasted(query)?.let { base ->
            val id = DETAIL_REGEX.find(query)?.groupValues?.get(1)
            return GET(if (id != null) "$base/detail/$id/" else "$base/home", h())
        }
        DETAIL_REGEX.find(query.trim())?.let { m ->
            return GET("$baseUrl/detail/${m.groupValues[1]}/", h())
        }
        if (query.isNotBlank()) {
            val url = "$baseUrl/search".toHttpUrl().newBuilder()
                // 사이트 검색창과 같은 방식: 제목·시즌 제목·태그에서 찾기
                .addQueryParameter("sfl", "common_title||season_title||tag_title")
                .addQueryParameter("sop", "and")
                .addQueryParameter("query", query.trim())
                .apply { if (page > 1) addQueryParameter("page", page.toString()) }
                .build()
            return GET(url.toString(), h())
        }
        val cat = filters.filterIsInstance<CategoryFilter>().firstOrNull()?.state ?: 0
        filters.filterIsInstance<TabRule.RuleFilter>().firstOrNull()?.let { TabRule.apply(ownPrefs(), it.state, intArrayOf(cat)) }
        return GET(listUrl(categories().getOrElse(cat) { categories()[0] }.second, page), h())
    }

    override fun searchAnimeParse(response: Response): AnimesPage {
        val url = response.request.url
        if (url.encodedPath.startsWith("/detail/")) {
            val d = animeDetailsParse(response)
            if (d.title.isEmpty()) return AnimesPage(emptyList(), false)
            return AnimesPage(listOf(d.apply { this.url = url.encodedPath }), false)
        }
        return parseList(response.asDoc())
    }

    /** 목록·검색·홈 공통: 작품 링크(/detail/)가 있는 카드 */
    private fun parseList(doc: Document): AnimesPage {
        val seen = HashSet<String>()
        // 목록은 a.thumb, 검색 결과 등 다른 모양이면 그림이 든 작품 링크
        val links = doc.select("a.thumb[href*=/detail/]").ifEmpty { doc.select("a[href*=/detail/]:has(img)") }
        val animes = links.mapNotNull { a ->
            val path = DETAIL_REGEX.find(a.attr("href"))?.let { "/detail/${it.groupValues[1]}/" } ?: return@mapNotNull null
            if (!seen.add(path)) return@mapNotNull null
            val img = a.selectFirst("img")
            val box = a.parent()
            SAnime.create().apply {
                url = path
                title = box?.selectFirst(".subject a")?.text()?.trim()?.ifEmpty { null }
                    ?: img?.attr("alt")?.trim()?.ifEmpty { null }
                    ?: a.attr("title").trim().ifEmpty { null }
                    ?: box?.selectFirst("a[href*=/detail/]:not(:has(img))")?.text()?.trim().orEmpty()
                thumbnail_url = img?.let { it.absUrl("data-src").ifEmpty { it.absUrl("src") } }?.ifEmpty { null }
            }
        }.filter { it.title.isNotEmpty() }
        addAirInfo(animes, doc.location().contains("/movie/"))
        val hasNext = doc.select(".pagination a[href*=page=]").any { it.text().contains("»") } ||
            doc.selectFirst(".pagination .current-page")?.let { cur ->
                val n = cur.text().trim().toIntOrNull() ?: 0
                doc.select(".pagination a[href*=page=]").any { PAGE_REGEX.find(it.attr("href"))?.groupValues?.get(1)?.toIntOrNull() ?: 0 > n }
            } ?: false
        return AnimesPage(animes, hasNext)
    }

    // ================= 목록 카드 방영일·연도 =================
    /**
     * 티비착·고고티비와 같은 방식: 방영 중인 시리즈는 제목 뒤에 최근 방영일 " · 09.29",
     * 방영이 끝난 시리즈는 마지막 방영 연도 " (2026)".
     * 목록 페이지에는 날짜가 없어서 작품 페이지(회차 날짜)를 뒤에서 하나씩 읽어 폰에 저장해 두고 다음 목록부터 붙인다.
     * 방영 중이면 6시간, 끝났으면 7일이 지나면 다시 읽는다. 영화 목록은 회차 날짜가 없어 읽지 않음.
     */
    private fun addAirInfo(animes: List<SAnime>, movieList: Boolean) {
        val p = prefs() ?: return
        val now = System.currentTimeMillis()
        if (!movieList && now > p.getLong("air_pause_until", 0L) && !filling.get()) {
            val todo = animes.mapNotNull { idOf(it.url) }.filter { id ->
                val (latest, checked) = airOf(p, id)
                if (checked == 0L) return@filter true
                val ttl = if (latest > 0 && now - latest <= ONGOING_DAYS * DAY_MS) AIR_TTL_MS else ENDED_TTL_MS
                now - checked > ttl
            }.take(8)
            if (todo.isNotEmpty() && filling.compareAndSet(false, true)) {
                Thread {
                    try {
                        fillAirInfo(p, todo)
                    } finally {
                        filling.set(false)
                    }
                }.apply { isDaemon = true }.start()
            }
        }
        animes.forEach { a ->
            val id = idOf(a.url) ?: return@forEach
            a.title = titleWithAir(a.title, airOf(p, id).first)
        }
    }

    private val filling = java.util.concurrent.atomic.AtomicBoolean(false)

    private fun fillAirInfo(p: SharedPreferences, ids: List<String>) {
        for (id in ids) {
            val ok = runCatching {
                client.newCall(GET("$baseUrl/detail/$id/", h())).execute().use { res ->
                    val html = res.body.string()
                    if (res.code != 200 || !html.contains(SITE_MARKER)) return@use false
                    saveAir(id, Jsoup.parse(html, res.request.url.toString()))
                    true
                }
            }.getOrDefault(false)
            if (!ok) {
                // 막히는 기미가 보이면 10분 쉼
                p.edit().putLong("air_pause_until", System.currentTimeMillis() + 10 * 60_000L).apply()
                return
            }
            Thread.sleep(700)
        }
    }

    private fun idOf(url: String): String? = DETAIL_REGEX.find(url)?.groupValues?.get(1)

    /** 저장된 (최근 방영일, 읽은 시각). 없으면 (0, 0) */
    private fun airOf(p: SharedPreferences, id: String): Pair<Long, Long> {
        val v = p.getString("air_$id", null)?.split("|") ?: return 0L to 0L
        return (v.getOrNull(0)?.toLongOrNull() ?: 0L) to (v.getOrNull(1)?.toLongOrNull() ?: 0L)
    }

    /** 작품 페이지의 회차 날짜 중 가장 최근 날짜를 저장 (날짜가 없으면 0) */
    private fun saveAir(id: String, doc: Document): Long {
        val latest = episodesData(doc).maxOfOrNull { epDate(it) } ?: 0L
        prefs()?.edit()?.putString("air_$id", "$latest|${System.currentTimeMillis()}")?.apply()
        return latest
    }

    private fun titleWithAir(title: String, latest: Long): String {
        if (latest <= 0 || title.isEmpty()) return title
        val tz = TimeZone.getTimeZone("Asia/Seoul")
        return if (System.currentTimeMillis() - latest <= ONGOING_DAYS * DAY_MS) {
            // 방영 중이면 날짜를 붙이지 않음 (서재에 담긴 작품은 제목이 갱신되지 않아 날짜가 굳어 버림, 최근 방영일은 설명 맨 위)
            title.replace(TITLE_YEAR_REGEX, "")
        } else {
            val y = java.text.SimpleDateFormat("yyyy", java.util.Locale.KOREAN).apply { timeZone = tz }
                .format(java.util.Date(latest))
            if (TITLE_YEAR_REGEX.containsMatchIn(title)) title else "$title ($y)"
        }
    }

    private fun epDate(e: EpisodeInfo): Long = dateOf(e.date).takeIf { it > 0 } ?: dateOf(e.label)

    // ================= 작품 정보 =================
    override fun animeDetailsParse(response: Response): SAnime {
        val doc = response.asDoc()
        val episodes = episodesData(doc)
        val latest = idOf(response.request.url.encodedPath)?.let { saveAir(it, doc) } ?: 0L
        return SAnime.create().apply {
            val rawTitle = doc.selectFirst("meta[property=og:title]")?.attr("content")
                ?.substringBeforeLast(" - 후후티비")?.trim()?.ifEmpty { null }
                ?: doc.selectFirst(".share-title h1")?.text()?.substringBefore(" - ")?.trim().orEmpty()
            // 목록 카드와 같은 모양 (방영 중 "제목", 끝났으면 "제목 (2026)")
            title = titleWithAir(rawTitle, latest)
            genre = doc.select(".share-title .datetime-hit a").joinToString(", ") { it.text().trim() }.ifEmpty { null }
            val head = if (episodes.isNotEmpty() && latest > 0) {
                val fmt = java.text.SimpleDateFormat("yyyy.MM.dd (E)", java.util.Locale.KOREAN)
                    .apply { timeZone = TimeZone.getTimeZone("Asia/Seoul") }
                val st = if (System.currentTimeMillis() - latest <= ONGOING_DAYS * DAY_MS) "방영 중" else "종영"
                "$st · 최근 방영: ${fmt.format(java.util.Date(latest))}"
            } else {
                null
            }
            description = listOfNotNull(head, doc.selectFirst(".overview")?.text()?.trim()?.ifEmpty { null })
                .joinToString("\n\n").ifEmpty { null }
            if (episodes.isEmpty() || isMovieLike(episodes, doc)) {
                // 영화(회차 없음 또는 "0화" 하나뿐): 다시 확인할 필요 없음
                status = SAnime.COMPLETED
                update_strategy = AnimeUpdateStrategy.ONLY_FETCH_ONCE
            } else if (latest > 0) {
                status = if (System.currentTimeMillis() - latest <= ONGOING_DAYS * DAY_MS) SAnime.ONGOING else SAnime.COMPLETED
            } else {
                status = SAnime.UNKNOWN
            }
        }
    }

    /** episodes-data: {"시즌": [{"episode": "1", "date": ..., "label": "1화"}, ...]} → (시즌, 회, 이름, 날짜) */
    private fun episodesData(doc: Document): List<EpisodeInfo> {
        val raw = doc.selectFirst("script#episodes-data")?.data()?.trim().orEmpty()
        if (raw.isEmpty()) return emptyList()
        return runCatching {
            val o = JSONObject(raw)
            o.keys().asSequence().flatMap { s ->
                val arr = o.getJSONArray(s)
                (0 until arr.length()).asSequence().map { i ->
                    val e = arr.getJSONObject(i)
                    EpisodeInfo(
                        season = s.toIntOrNull() ?: 1,
                        episode = e.optString("episode"),
                        label = e.optString("label").ifEmpty { "${e.optString("episode")}화" },
                        date = e.optString("date").takeIf { it != "null" }.orEmpty(),
                    )
                }
            }.toList()
        }.getOrDefault(emptyList())
    }

    private class EpisodeInfo(val season: Int, val episode: String, val label: String, val date: String)

    /**
     * 영화: 사이트가 회차를 "시즌 1 · 0화" 하나로 줌(2026-11-06 스트리트 파이터) → 회차 이름 "본편"·상태 완결.
     * 2026-12-03 폴 2: 데드포인트는 번호가 "2"로 와서 "2화"·상태 모름이었음 → 회차 하나·날짜 없음이면
     * 번호가 0·빈 값이거나, 장르 링크가 영화 목록(/movie/)이거나(추정 — 해외에선 사이트가 막혀 화면 모양 미확인),
     * 그 번호가 제목에 들어 있으면("폴 2") 영화
     */
    private fun isMovieLike(list: List<EpisodeInfo>, doc: Document? = null): Boolean {
        if (list.size != 1 || epDate(list[0]) > 0L) return false
        val ep = list[0].episode.trim()
        if (ep.isEmpty() || ep == "0") return true
        if (doc == null) return false
        if (doc.select(".share-title .datetime-hit a[href*=/movie/], a.genre[href*=/movie/]").isNotEmpty()) return true
        val title = doc.selectFirst("meta[property=og:title]")?.attr("content")
            ?.substringBeforeLast(" - 후후티비").orEmpty()
            .ifEmpty { doc.selectFirst(".share-title h1")?.text().orEmpty() }
        return Regex("""(?<![0-9])${Regex.escape(ep)}(?![0-9])""").containsMatchIn(title)
    }

    // ================= 회차 =================
    override fun episodeListRequest(anime: SAnime): Request = GET(baseUrl + anime.url, h())

    override fun episodeListParse(response: Response): List<SEpisode> {
        val doc = response.asDoc()
        val path = response.request.url.encodedPath
        val list = episodesData(doc)
        if (list.isEmpty()) {
            return listOf(
                SEpisode.create().apply {
                    url = path
                    name = "본편"
                    episode_number = 1f
                },
            )
        }
        if (isMovieLike(list, doc)) {
            val e = list[0]
            return listOf(
                SEpisode.create().apply {
                    url = "$path?season=${e.season}&episode=${e.episode}"
                    name = "본편"
                    episode_number = 1f
                },
            )
        }
        val multiSeason = list.map { it.season }.distinct().size > 1
        // 오래된 회차가 1번, 앱에는 최신 회차가 위로
        // 사이트가 같은 회차를 두 번 줄 때가 있음(신인감독 김연경 시즌2 "2화"·"3화" 날짜 있는 것·없는 것, 2026-11-06)
        // → 주소가 같아 앱이 하나를 지우고 번호에 빈칸("Missing")이 생김 → 날짜 있는 쪽 하나만 남기고 번호를 이어 붙임
        val sorted = list.sortedWith(compareBy({ it.season }, { it.episode.toFloatOrNull() ?: 0f }, { if (epDate(it) > 0) 0 else 1 }))
            .distinctBy { it.season to it.episode }
        return sorted.mapIndexed { i, e ->
            SEpisode.create().apply {
                url = "$path?season=${e.season}&episode=${e.episode}"
                // "12화 (26.09.29)" → "12화 (09.29)" (티비착·고고티비와 같은 모양), 날짜가 따로 있으면 붙임
                val d = epDate(e)
                val base = e.label.replace(LABEL_DATE_REGEX, "").trim()
                val label = if (d > 0) "$base (${mmdd(d)})" else e.label
                name = if (multiSeason) "시즌${e.season} $label" else label
                episode_number = (i + 1).toFloat()
                date_upload = d
            }
        }.reversed()
    }

    /** "2026-09-29" 또는 "26.09.29" → 한국시간 그날 0시 (없으면 0) */
    private fun dateOf(text: String): Long {
        val m = DATE_REGEX.find(text)
        val (y, mo, d) = when {
            m != null -> Triple(m.groupValues[1].toInt(), m.groupValues[2].toInt(), m.groupValues[3].toInt())
            else -> SHORT_DATE_REGEX.find(text)?.let {
                Triple(2000 + it.groupValues[1].toInt(), it.groupValues[2].toInt(), it.groupValues[3].toInt())
            } ?: return 0L
        }
        return runCatching {
            Calendar.getInstance(TimeZone.getTimeZone("Asia/Seoul")).apply {
                clear()
                set(y, mo - 1, d)
            }.timeInMillis
        }.getOrDefault(0L)
    }

    private fun mmdd(t: Long): String = java.text.SimpleDateFormat("MM.dd", java.util.Locale.KOREAN)
        .apply { timeZone = TimeZone.getTimeZone("Asia/Seoul") }.format(java.util.Date(t))

    // ================= 영상 =================
    override fun videoListRequest(episode: SEpisode): Request = GET(baseUrl + episode.url, h())

    override fun videoListParse(response: Response): List<Video> {
        val pageUrl = response.request.url.toString()
        // 같은 회차를 다시 열면(이어보기·재시도) 기억해 둔 영상 주소로 바로 재생
        val cacheKey = response.request.url.encodedPath + "?" + (response.request.url.encodedQuery ?: "")
        MEDIA_CACHE[cacheKey]?.let { (media, referer, at) ->
            if (System.currentTimeMillis() - at < MEDIA_CACHE_MS && HlsQuality.works(client, media, videoHeaders(referer))) {
                return toVideos(media, referer)
            }
            MEDIA_CACHE.remove(cacheKey)
        }
        val doc = Jsoup.parse(response.body.string(), pageUrl)
        val player = doc.selectFirst("#iframeContainer iframe, .playstart iframe")?.let { f ->
            f.absUrl("data-src").ifEmpty { f.absUrl("src") }
        }?.takeIf { it.startsWith("http") }
            ?: throw Exception("플레이어를 찾지 못했습니다 (로그인이 필요하거나 영상이 없는 회차일 수 있습니다)")

        // 1) 플레이어 페이지 글자 안에 영상 주소가 있으면 바로, 2) 없으면 숨은 화면으로 열어 영상 요청을 가로챈다
        // jwpcdn 플레이어는 보안 확인(Cloudflare)이 걸려 글자 읽기로는 못 찾으므로 바로 숨은 화면으로 (시간 절약)
        // 숨은 화면이 필요하다고 기억된 플레이어도 글자 읽기를 건너뜀
        val needsWebView = player.contains("jwpcdn") || player.toHttpUrlOrNull()?.host in autoplayHosts()
        val direct = if (needsWebView) {
            null
        } else {
            runCatching {
                client.newCall(GET(player, headersBuilder().set("Referer", pageUrl).build())).execute().use { res ->
                    MEDIA_REGEX.find(res.body.string().replace("\\/", "/"))?.value?.let { it to res.request.url.toString() }
                }
            }.getOrNull()
        }
        val directOk = direct?.takeIf { HlsQuality.works(client, it.first, videoHeaders(it.second)) }
        val (media, referer) = directOk ?: sniffWithWebView(player, pageUrl) ?: direct
            ?: throw Exception("영상 주소를 찾지 못했습니다: $player")
        synchronized(MEDIA_CACHE) {
            if (MEDIA_CACHE.size >= MEDIA_CACHE_MAX) MEDIA_CACHE.keys.firstOrNull()?.let { MEDIA_CACHE.remove(it) }
            MEDIA_CACHE[cacheKey] = Triple(media, referer, System.currentTimeMillis())
        }
        return toVideos(media, referer)
    }

    private fun toVideos(media: String, referer: String): List<Video> {
        val quality = if (media.contains(".m3u8")) "후후티비 (HLS)" else "후후티비"
        return HlsQuality.sort(prefs(), HlsQuality.expand(client, media, quality, videoHeaders(referer)))
    }

    private fun videoHeaders(referer: String): Headers {
        val origin = referer.toHttpUrlOrNull()?.let { "${it.scheme}://${it.host}" }
        return Headers.Builder()
            .set("User-Agent", USER_AGENT)
            .set("Referer", referer)
            .apply { if (origin != null) set("Origin", origin) }
            .build()
    }

    private fun appContext(): Application = Class.forName("android.app.ActivityThread")
        .getMethod("currentApplication").invoke(null) as Application

    @SuppressLint("SetJavaScriptEnabled")
    private fun sniffWithWebView(url: String, referer: String): Pair<String, String>? {
        val latch = CountDownLatch(1)
        var found: Pair<String, String>? = null
        var lastPage = url
        val handler = Handler(Looper.getMainLooper())
        var webViewRef: WebView? = null
        // 재생을 눌러야만 영상 주소를 내보내는 플레이어는 기억해 두었다가 처음부터 자동 재생(소리 끔)으로 엶
        val playerHost = url.toHttpUrlOrNull()?.host.orEmpty()
        val knownAutoplay = playerHost.isNotEmpty() && playerHost in autoplayHosts()
        var autoplay = knownAutoplay

        handler.post {
            try {
                val webView = WebView(appContext())
                webViewRef = webView
                webView.settings.javaScriptEnabled = true
                webView.settings.domStorageEnabled = true
                // 먼저 자동 재생을 막은 채로 열어 영상 주소만 찾음 (숨은 화면에서 소리가 나면
                // 앱 플레이어가 음량 변화로 보고 음량 막대를 띄우므로). 못 찾으면 아래에서 자동 재생을 켜고 다시 연다
                webView.settings.mediaPlaybackRequiresUserGesture = !autoplay
                webView.settings.userAgentString = USER_AGENT
                // 그림은 받지 않아 영상 주소를 더 빨리 찾음
                webView.settings.blockNetworkImage = true
                webView.webViewClient = object : WebViewClient() {
                    override fun onPageStarted(view: WebView, pageUrl: String, favicon: android.graphics.Bitmap?) {
                        lastPage = pageUrl
                    }

                    // 자동 재생으로 열 때는 소리를 꺼서 앱 플레이어에 음량 막대가 뜨지 않게 함
                    override fun onPageFinished(view: WebView, pageUrl: String) {
                        if (autoplay) view.evaluateJavascript(MUTE_JS, null)
                    }

                    override fun shouldInterceptRequest(
                        view: WebView,
                        request: WebResourceRequest,
                    ): WebResourceResponse? {
                        val reqUrl = request.url.toString()
                        if (MEDIA_REGEX.containsMatchIn(reqUrl)) {
                            if (found == null) {
                                found = reqUrl to (request.requestHeaders["Referer"] ?: lastPage)
                                latch.countDown()
                            }
                            // 주소만 알면 되므로 숨은 화면에는 영상을 주지 않음 (재생·소리가 안 나서 음량 막대도 안 뜸)
                            return emptyResponse()
                        }
                        // 광고·분석·P2P 추적 요청과 글꼴은 빈 응답으로 막아 로딩을 줄임
                        val host = request.url.host.orEmpty()
                        if (BLOCKED_HOSTS.any { host.endsWith(it) } || FONT_REGEX.containsMatchIn(request.url.path.orEmpty())) {
                            return emptyResponse()
                        }
                        return super.shouldInterceptRequest(view, request)
                    }
                }
                webView.loadUrl(url, mapOf("Referer" to referer))
            } catch (e: Exception) {
                latch.countDown()
            }
        }

        if (!latch.await(if (knownAutoplay) 15L else 12L, TimeUnit.SECONDS) && !knownAutoplay) {
            // 재생을 눌러야만 영상 주소를 받는 플레이어: 자동 재생을 켜고 다시 열어 봄
            handler.post {
                runCatching {
                    autoplay = true
                    webViewRef?.settings?.mediaPlaybackRequiresUserGesture = false
                    webViewRef?.loadUrl(url, mapOf("Referer" to referer))
                }
            }
            // 자동 재생을 켜고 나서 찾았으면 다음부터는 처음부터 자동 재생으로
            if (latch.await(15, TimeUnit.SECONDS) && playerHost.isNotEmpty()) rememberAutoplay(playerHost)
        }
        handler.post {
            webViewRef?.stopLoading()
            webViewRef?.destroy()
        }
        return found
    }

    private fun emptyResponse() = WebResourceResponse("text/plain", "UTF-8", ByteArrayInputStream(ByteArray(0)))

    private fun autoplayHosts(): Set<String> =
        prefs()?.getString(PREF_AUTOPLAY_HOSTS, "").orEmpty().split(',').filter { it.isNotBlank() }.toSet()

    private fun rememberAutoplay(host: String) {
        val p = prefs() ?: return
        val hosts = (autoplayHosts() + host).toList().takeLast(10)
        p.edit().putString(PREF_AUTOPLAY_HOSTS, hosts.joinToString(",")).apply()
    }

    // ================= 필터 =================
    private fun categories(): List<Pair<String, String>> = when (kind) {
        KIND_MOVIE -> MOVIE_CATEGORIES
        KIND_DRAMA -> listOf("드라마" to DRAMA_PATH)
        else -> CATEGORIES
    }

    // 맨 위에 최근 업데이트 내역(📝)
    // 맨 위에 지금 주소(📡)·마지막 주소 확인 결과(🔎, 숫자 앞 글자.번호)
    override fun getFilterList(): AnimeFilterList {
        val base = ExtStatus.withNotes("hoohootv", baseFilters())
        val host = baseUrl.substringAfter("://")
        val top = listOf("📡 주소: $host · 자동 찾기 ${if (autoDomain()) "켜짐" else "꺼짐"}") +
            probeNote().takeIf { it.isNotEmpty() }?.let { listOf("🔎 마지막 주소 확인 $it") }.orEmpty()
        return AnimeFilterList(top.map { AnimeFilter.Header(it) } + base.list)
    }

    private fun baseFilters(): AnimeFilterList = if (kind == KIND_DRAMA) {
        AnimeFilterList(AnimeFilter.Header("드라마 목록입니다 (분류 선택 없음)"))
    } else {
        val names = categories().map { it.first }
        val defaults = if (kind == KIND_MOVIE) "영화 전체" to "영화 전체" else "인기" to "TV 전체"
        AnimeFilterList(
            listOf(
                AnimeFilter.Header("검색어가 없을 때만 적용"),
                CategoryFilter(names.toTypedArray()),
            ) + TabRule.filters(ownPrefs(), ruleSizes(), defaults) { names[it[0]] },
        )
    }

    class CategoryFilter(names: Array<String>) : AnimeFilter.Select<String>("분류", names)

    // ================= 설정 화면 =================
    override fun setupPreferenceScreen(screen: PreferenceScreen) {
        // 영화·드라마 소스도 같은 설정을 보여 주고, 바꾸면 기본 "후후티비" 소스 저장소에 같이 써서 세 소스가 같이 씀
        val ctx = screen.context
        val shared = prefs()
        val same = if (kind != KIND_ALL) " (후후티비와 같이 씀)" else ""
        fun share(key: String, v: Any?) {
            if (kind == KIND_ALL) return
            runCatching {
                when (v) {
                    is String -> shared?.edit()?.putString(key, v)?.apply()
                    is Boolean -> shared?.edit()?.putBoolean(key, v)?.apply()
                    else -> Unit
                }
            }
        }
        // 화면을 열 때 공통 저장소의 현재 값을 이 소스 화면에도 맞춰 둠
        if (kind != KIND_ALL && shared != null) {
            runCatching {
                ownPrefs()?.edit()
                    ?.putString(PREF_DOMAIN_KEY, shared.getString(PREF_DOMAIN_KEY, "") ?: "")
                    ?.putBoolean(PREF_AUTO_DOMAIN, shared.getBoolean(PREF_AUTO_DOMAIN, true))
                    ?.putString(HlsQuality.KEY, shared.getString(HlsQuality.KEY, HlsQuality.AUTO) ?: HlsQuality.AUTO)
                    ?.commit()
            }
        }
        EditTextPreference(ctx).apply {
            key = PREF_DOMAIN_KEY
            title = "후후티비 주소 직접 지정 (선택)$same"
            summary = "직접 넣은 주소는 바로 씁니다. 더 새 번호의 주소가 확인되면 그 주소로 바뀌고, 끊기면 자동 찾기로 찾은 새 주소를 씁니다. 검색창에 새 주소를 붙여 넣어도 바로 바뀝니다.\n현재 주소: $baseUrl"
            dialogTitle = "기본값: $DEFAULT_BASE_URL"
            dialogMessage = "https:// 로 시작하는 후후티비 주소 (예: https://hoohootv1.com)"
            setDefaultValue("")
            setOnPreferenceChangeListener { _, newValue ->
                val input = (newValue as String).trim().trimEnd('/')
                if (input.isEmpty() || DOMAIN_REGEX.matches(input)) {
                    summary = "현재 주소: ${input.ifEmpty { DEFAULT_BASE_URL }}"
                    share(PREF_DOMAIN_KEY, input)
                    // 새로 넣은 주소는 다시 써 봄 (전에 끊긴 주소로 표시됐어도)
                    shared?.edit()?.remove(PREF_MANUAL_DEAD)?.apply()
                    true
                } else {
                    Toast.makeText(ctx, "올바른 주소 형식이 아닙니다 (예: https://hoohootv1.com)", Toast.LENGTH_LONG).show()
                    false
                }
            }
        }.also(screen::addPreference)

        androidx.preference.SwitchPreferenceCompat(ctx).apply {
            key = PREF_AUTO_DOMAIN
            title = "도메인 자동 찾기$same"
            summary = "접속이 안 되면 바로, 접속돼도 10분마다 주소 안내 사이트(hoohootv1.com·텔레그래프 최신 주소 안내 글)에 적힌 새 주소를 먼저 확인합니다 (앞 글자가 바뀌거나 길어져도). 못 찾으면 다음 글자·번호 주소를 짐작해 찾습니다."
            setDefaultValue(true)
            setOnPreferenceChangeListener { _, v ->
                share(PREF_AUTO_DOMAIN, v)
                true
            }
        }.also(screen::addPreference)

        HlsQuality.addPreference(screen) { share(HlsQuality.KEY, it) }
    }

    private fun Response.asDoc(): Document = Jsoup.parse(body.string(), request.url.toString())

    companion object {
        private const val PREF_DOMAIN_KEY = "pref_domain_key"
        private const val PREF_AUTO_DOMAIN = "pref_auto_domain"
        private const val PREF_LAST_NEWER_CHECK = "pref_last_newer_check"
        private const val PREF_PROBE_NOTE = "pref_probe_note"
        private const val PREF_AUTOPLAY_HOSTS = "pref_autoplay_hosts"

        // 숨은 화면의 영상·소리를 계속 꺼 둠 (플레이어가 나중에 만드는 영상도)
        private const val MUTE_JS =
            "(function(){function m(){document.querySelectorAll('video,audio').forEach(function(v){v.muted=true;v.volume=0;});}" +
                "m();setInterval(m,200);})()"
        private const val NEWER_CHECK_MS = 600_000L
        private const val COOKIE_SCAN_MS = 30_000L
        private val LIST_PATHS = listOf("/home", "/tv", "/movie", "/popular")
        private val PASTED_HOST_REGEX = Regex("""(?<![a-z0-9.-])([a-z][a-z0-9]{1,7}\.hoohootv\d{2,}\.[a-z]{2,6})""", RegexOption.IGNORE_CASE)
        private const val PREF_AUTO_FOUND = "pref_auto_found_domain"
        private const val PREF_MANUAL_DEAD = "pref_manual_dead_host"
        private const val PORTAL_URL = "https://hoohootv1.com/"
        private const val GUIDE_URL = "https://telegra.ph/%ED%9B%84%ED%9B%84%ED%8B%B0%EB%B9%84-%EC%B5%9C%EC%8B%A0-%EC%A3%BC%EC%86%8C-09-03"
        private val ANNOUNCED_REGEX = Regex("""(?<![a-z0-9.-])[a-z][a-z0-9]{1,7}\.hoohootv\d{2,}\.[a-z]{2,6}""", RegexOption.IGNORE_CASE)
        private const val SITE_MARKER = "HOOHOO TV"
        private val DISCOVER_LOCK = Any()

        // 앞 글자(두 글자였다가 2026-12-29 aio 세 글자로 바뀜 → 2~8자), 번호, 끝 이름. 안내 사이트 www.hoohootv1.com 은 번호가 한 자리라 빠짐
        private val SUBDOMAIN_REGEX = Regex("""^([a-z][a-z0-9]{1,7})\.hoohootv(\d{2,})\.([a-z]{2,6})$""")
        private const val DEFAULT_BASE_URL = "https://aio.hoohootv483.xyz"
        private const val RATE_GAP_MS = 350L
        private const val POSTER_RETRY_MS = 800L
        private val CF_CHALLENGE = Regex("""<title>\s*Just a moment|id=["']cf-chl|challenge-platform|cf_chl_opt""", RegexOption.IGNORE_CASE)
        private const val USER_AGENT =
            "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) " +
                "Chrome/124.0.0.0 Mobile Safari/537.36"

        private val DOMAIN_REGEX = Regex("""^https://(?:[a-z0-9-]+\.)*hoohootv\d*\.[a-z]{2,6}$""")
        private val HOST_REGEX = Regex("""^(?:[a-z0-9-]+\.)*hoohootv\d*\.[a-z]{2,6}$""")
        private val DETAIL_REGEX = Regex("""/detail/([A-Za-z0-9_-]+)""")
        private val PAGE_REGEX = Regex("""[?&]page=(\d+)""")
        private val DATE_REGEX = Regex("""(\d{4})[-.](\d{1,2})[-.](\d{1,2})""")
        private val MEDIA_REGEX = Regex(
            """https?://[^"'\s<>\\]+\.(?:m3u8|mp4)(?:\?[^"'\s<>\\]*)?""",
            RegexOption.IGNORE_CASE,
        )

        const val KIND_ALL = 0
        const val KIND_MOVIE = 1
        const val KIND_DRAMA = 2
        private const val DRAMA_PATH = "/tv/%EB%93%9C%EB%9D%BC%EB%A7%88"
        private const val ONGOING_DAYS = 21
        private const val DAY_MS = 86_400_000L
        private const val AIR_TTL_MS = 6 * 3_600_000L
        private const val ENDED_TTL_MS = 7 * DAY_MS
        private val SHORT_DATE_REGEX = Regex("""(\d{2})[./](\d{2})[./](\d{2})""")
        private val LABEL_DATE_REGEX = Regex("""\s*\(\d{2,4}[./-]\d{1,2}[./-]\d{1,2}\)""")
        private val TITLE_YEAR_REGEX = Regex("""\s*\((?:19|20)\d{2}\)\s*$""")

        private val CATEGORIES = listOf(
            "TV 전체" to "/tv/all",
            "드라마" to DRAMA_PATH,
            "예능" to "/tv/Reality",
            "토크쇼" to "/tv/Talk",
            "TV 코미디" to "/tv/%EC%BD%94%EB%AF%B8%EB%94%94",
            "TV 애니메이션" to "/tv/%EC%95%A0%EB%8B%88%EB%A9%94%EC%9D%B4%EC%85%98",
            "TV 다큐멘터리" to "/tv/%EB%8B%A4%ED%81%90%EB%A9%98%ED%84%B0%EB%A6%AC",
            "키즈" to "/tv/Kids",
            "영화 전체" to "/movie/all",
            "영화 - 액션" to "/movie/%EC%95%A1%EC%85%98",
            "영화 - 코미디" to "/movie/%EC%BD%94%EB%AF%B8%EB%94%94",
            "영화 - 스릴러" to "/movie/%EC%8A%A4%EB%A6%B4%EB%9F%AC",
            "영화 - 로맨스" to "/movie/%EB%A1%9C%EB%A7%A8%EC%8A%A4",
            "영화 - 공포" to "/movie/%EA%B3%B5%ED%8F%AC",
            "영화 - 범죄" to "/movie/%EB%B2%94%EC%A3%84",
            "영화 - 애니메이션" to "/movie/%EC%95%A0%EB%8B%88%EB%A9%94%EC%9D%B4%EC%85%98",
            "영화 - 다큐멘터리" to "/movie/%EB%8B%A4%ED%81%90%EB%A9%98%ED%84%B0%EB%A6%AC",
        )

        /** "후후티비 영화" 소스의 분류 */
        private val MOVIE_CATEGORIES = CATEGORIES.filter { it.second.startsWith("/movie/") }
            .map { (n, v) -> n.removePrefix("영화 - ") to v }

        private val BLOCKED_HOSTS = listOf(
            "googletagmanager.com",
            "google-analytics.com",
            "cloudflareinsights.com",
            "jwpltx.com",
            "btorrent.xyz",
            "doubleclick.net",
            "googlesyndication.com",
            "googleadservices.com",
            "adservice.google.com",
            "adnxs.com",
            "facebook.net",
        )
        private val FONT_REGEX = Regex("""\.(?:woff2?|ttf|otf|eot)$""", RegexOption.IGNORE_CASE)
        private const val MEDIA_CACHE_MS = 20 * 60_000L
        private const val MEDIA_CACHE_MAX = 30

        /** 회차 주소 → (영상 주소, Referer, 저장 시각) */
        private val MEDIA_CACHE = java.util.Collections.synchronizedMap(LinkedHashMap<String, Triple<String, String, Long>>())
    }
}
