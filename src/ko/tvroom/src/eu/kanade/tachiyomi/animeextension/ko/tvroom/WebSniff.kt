package eu.kanade.tachiyomi.animeextension.ko.tvroom

import android.annotation.SuppressLint
import android.app.Application
import android.os.Handler
import android.os.Looper
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import eu.kanade.tachiyomi.animesource.model.Video
import eu.kanade.tachiyomi.network.GET
import okhttp3.Headers
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import java.io.ByteArrayInputStream
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * 숨은 화면(WebView)으로 작품 화면을 그대로 열고, 화면 안 플레이어가 요청한 m3u8 주소와 그때 보낸 머리글을 모음 (사이트 코드는 풀지 않음).
 * 그림·광고 요청은 빈 응답으로 막아 빨리 끝나게 하고, 재생이 안 시작되면 소리를 끈 채 재생 버튼을 눌러 봄
 * (숨은 화면에서 소리가 나 음량 막대가 뜨지 않게). 앱의 웹뷰와 쿠키를 같이 써서 Cloudflare 통과 쿠키도 그대로 씀.
 */
internal object WebSniff {
    private const val PLAY_SCRIPT =
        "(function(){var v=document.querySelector('video');if(v){v.muted=true;try{v.play();}catch(e){}}" +
            "var b=document.querySelector('.plyr__control--overlaid,[data-plyr=play],.vjs-big-play-button,.jw-icon-display,.art-state,.art-control-play,button[aria-label*=Play]');" +
            "if(b)b.click();})();"
    private const val SRC_SCRIPT =
        "(function(){var v=document.querySelector('video');return v?(v.currentSrc||v.src||''):'';})()"
    private val IMAGE_PATH = Regex("""\.(?:png|jpe?g|gif|webp|avif|svg|ico)$""")
    private val VIDEO_PATH = Regex("""\.(?:mp4|m4v|webm|mov)$""")
    private val NOT_VIDEO = Regex("""\.(?:js|css|json|html?|woff2?|ttf|ts|m4s|vtt|srt)$""")

    /** 영상 태그가 부르는 요청: 영상 확장자, 또는 Range 머리글(영상 태그가 붙임)·Accept 에 video 가 있는 요청 */
    private fun isVideoRequest(path: String, request: WebResourceRequest): Boolean {
        if (VIDEO_PATH.containsMatchIn(path)) return true
        if (NOT_VIDEO.containsMatchIn(path) || IMAGE_PATH.containsMatchIn(path) || !request.method.equals("GET", true)) return false
        val hs = request.requestHeaders.orEmpty()
        return hs.any { (k, v) -> (k.equals("Range", true) && v.startsWith("bytes=")) || (k.equals("Accept", true) && v.contains("video")) }
    }
    private val BLOCKED = listOf("googletagmanager.com", "google-analytics.com", "doubleclick.net", "googlesyndication.com")

    /** 잡힌 영상 주소 + 웹뷰가 그 요청에 보낸 머리글(Referer·Origin·User-Agent) */
    class Hit(val url: String, val headers: Map<String, String>)

    class Result(val hits: List<Hit>, val lastPage: String, val ua: String? = null)

    /**
     * 처음 m3u8 을 찾은 뒤 1.5초 더 모아서 돌려줌 (주 목록과 화질별 목록이 따로 올 수 있음). 최대 timeoutSec 초.
     * block 에 맞는 주소는 기록만 하고 웹뷰가 실제로 받지는 않게 막음 (한 번 쓰는 표가 붙은 주소를 아껴 둠)
     */
    fun m3u8(url: String, referer: String, userAgent: String?, timeoutSec: Long = 25, block: Regex? = null): Result =
        sniff(url, referer, userAgent, timeoutSec, block, media = false)

    /**
     * media = true 면 m3u8 말고도 영상 요청(mp4·webm 주소, 영상 태그가 보내는 Range 요청)과
     * 화면 속 영상 태그의 주소(currentSrc)도 모음 — 사이트가 재생 방식을 바꿔도 사이트 플레이어가 부른 주소를 그대로 씀
     */
    @SuppressLint("SetJavaScriptEnabled")
    private fun sniff(url: String, referer: String, userAgent: String?, timeoutSec: Long, block: Regex?, media: Boolean): Result {
        val found = Collections.synchronizedList(mutableListOf<Hit>())
        val first = CountDownLatch(1)
        val handler = Handler(Looper.getMainLooper())
        var webViewRef: WebView? = null
        var lastPage = url
        var webUa = userAgent

        handler.post {
            try {
                val context = Class.forName("android.app.ActivityThread")
                    .getMethod("currentApplication").invoke(null) as Application
                val webView = WebView(context)
                webViewRef = webView
                webView.settings.javaScriptEnabled = true
                webView.settings.domStorageEnabled = true
                webView.settings.mediaPlaybackRequiresUserGesture = false
                webView.settings.blockNetworkImage = true
                if (!userAgent.isNullOrBlank()) webView.settings.userAgentString = userAgent
                webUa = webView.settings.userAgentString
                webView.webViewClient = object : WebViewClient() {
                    override fun onPageStarted(view: WebView, pageUrl: String, favicon: android.graphics.Bitmap?) {
                        lastPage = pageUrl
                    }

                    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                        val reqUrl = request.url.toString()
                        val path = request.url.path?.lowercase().orEmpty()
                        val isMedia = path.endsWith(".m3u8") || (media && isVideoRequest(path, request))
                        if (isMedia && synchronized(found) { found.none { it.url == reqUrl } }) {
                            val hs = request.requestHeaders.orEmpty()
                                .filterKeys { it.equals("Referer", true) || it.equals("Origin", true) || it.equals("User-Agent", true) }
                            found.add(Hit(reqUrl, hs))
                            first.countDown()
                        }
                        if (block != null && block.containsMatchIn(reqUrl)) {
                            return WebResourceResponse("text/plain", "UTF-8", ByteArrayInputStream(ByteArray(0)))
                        }
                        val host = request.url.host.orEmpty()
                        if (BLOCKED.any { host.endsWith(it) } || IMAGE_PATH.containsMatchIn(path)) {
                            return WebResourceResponse("text/plain", "UTF-8", ByteArrayInputStream(ByteArray(0)))
                        }
                        return super.shouldInterceptRequest(view, request)
                    }
                }
                webView.loadUrl(url, mapOf("Referer" to referer))
            } catch (e: Throwable) {
                first.countDown()
            }
        }

        // 2초·6초·12초에 재생을 눌러 봄 (자동 재생이 안 되는 플레이어)
        val deadline = System.currentTimeMillis() + timeoutSec * 1000
        for (at in listOf(2L, 4L, 6L)) {
            if (first.await(at, TimeUnit.SECONDS)) break
            handler.post {
                runCatching {
                    webViewRef?.evaluateJavascript(PLAY_SCRIPT, null)
                    // 영상 태그가 이미 주소를 갖고 있으면 그 주소도 (요청을 못 가로챈 경우 대비)
                    if (media) {
                        webViewRef?.evaluateJavascript(SRC_SCRIPT) { v ->
                            val src = v.orEmpty().trim('"').replace("\\u0026", "&")
                            if (src.startsWith("http") && synchronized(found) { found.none { it.url == src } }) {
                                found.add(Hit(src, mapOf("Referer" to lastPage)))
                                first.countDown()
                            }
                        }
                    }
                }
            }
        }
        val left = deadline - System.currentTimeMillis()
        if (left > 0 && first.await(left, TimeUnit.MILLISECONDS)) Thread.sleep(1500)
        handler.post {
            runCatching {
                webViewRef?.stopLoading()
                webViewRef?.destroy()
            }
        }
        val ua = webUa
        // 웹뷰가 User-Agent 를 머리글에 안 적어 보냈으면 웹뷰 설정 값을 넣음
        val hits = synchronized(found) { found.toList() }.map { h ->
            if (ua.isNullOrBlank() || h.headers.keys.any { it.equals("User-Agent", true) }) h else Hit(h.url, h.headers + ("User-Agent" to ua))
        }
        return Result(hits, lastPage, ua)
    }

    /**
     * 잡힌 주소마다 머리글 조합을 바꿔 가며 실제로 열리는 첫 영상 목록 (웹뷰가 보낸 그대로 → Referer·Origin = 화면 주소 → Referer 만 → 없이).
     * 다 안 되면 null, fails 에 "주소 앞부분 HTTP 코드" 를 적음
     */
    fun firstWorking(
        client: OkHttpClient,
        hits: List<Hit>,
        pageOrigin: String,
        label: String,
        fails: MutableList<String>,
    ): List<Video>? {
        for (h in hits) {
            val ua = h.headers.entries.firstOrNull { it.key.equals("User-Agent", true) }?.value
            val variants = listOf(
                h.headers,
                listOfNotNull("Referer" to "$pageOrigin/", "Origin" to pageOrigin, ua?.let { "User-Agent" to it }).toMap(),
                listOfNotNull("Referer" to "$pageOrigin/", ua?.let { "User-Agent" to it }).toMap(),
                listOfNotNull(ua?.let { "User-Agent" to it }).toMap(),
            ).distinct()
            val codes = mutableListOf<String>()
            for (v in variants) {
                val headers = Headers.Builder().apply { v.forEach { (k, value) -> set(k, value) } }.build()
                HlsQuality.expandIfWorks(client, h.url, label, headers)?.let { return it }
                codes.add(code(client, h.url, headers))
            }
            val u = h.url.toHttpUrlOrNull()
            fails.add("${u?.host.orEmpty()}${u?.encodedPath.orEmpty().take(24)} ${codes.distinct().joinToString("/")}")
        }
        return null
    }

    /**
     * 정해진 재생 길이 실패했을 때 쓰는 마지막 길: 숨은 화면으로 작품 화면을 열어 사이트 플레이어가 부른 영상 주소를 잡고,
     * 머리글 조합을 바꿔 가며 실제로 열리는 것만 돌려줌. 못 찾으면 (null, 이유)
     */
    fun fallback(client: OkHttpClient, pageUrl: String, referer: String, userAgent: String?, label: String, timeoutSec: Long = 25): Pair<List<Video>?, String> {
        val r = sniff(pageUrl, referer, userAgent, timeoutSec, null, media = true)
        if (r.hits.isEmpty()) return null to "웹뷰에서도 영상 요청 없음"
        val pageOrigin = (r.lastPage.toHttpUrlOrNull() ?: pageUrl.toHttpUrlOrNull())?.let { "${it.scheme}://${it.host}" }.orEmpty()
        // 화질 묶음(m3u8)을 먼저, 그다음 영상 파일
        val hits = r.hits.sortedByDescending { it.url.contains(".m3u8") }
        val fails = mutableListOf<String>()
        val hls = hits.filter { it.url.contains(".m3u8") }
        if (hls.isNotEmpty()) firstWorking(client, hls, pageOrigin, label, fails)?.let { return it to "" }
        for (h in hits.filterNot { it.url.contains(".m3u8") }) {
            val ua = h.headers.entries.firstOrNull { it.key.equals("User-Agent", true) }?.value ?: r.ua
            val variants = listOf(
                h.headers + listOfNotNull(ua?.let { "User-Agent" to it }),
                listOfNotNull("Referer" to "$pageOrigin/", "Origin" to pageOrigin, ua?.let { "User-Agent" to it }).toMap(),
                listOfNotNull("Referer" to "$pageOrigin/", ua?.let { "User-Agent" to it }).toMap(),
            ).distinct()
            val codes = mutableListOf<String>()
            for (v in variants) {
                val headers = Headers.Builder().apply { v.forEach { (k, value) -> set(k, value) } }.build()
                val c = mediaCode(client, h.url, headers)
                if (c == "200" || c == "206") return listOf(Video(h.url, HlsQuality.withRes(label, h.url), h.url, headers)) to ""
                codes.add(c)
            }
            val u = h.url.toHttpUrlOrNull()
            fails.add("${u?.host.orEmpty()}${u?.encodedPath.orEmpty().take(24)} ${codes.distinct().joinToString("/")}")
        }
        return null to "영상 주소가 안 열림 ${fails.joinToString(", ").take(120)}"
    }

    /**
     * 영상 앞 2바이트만 받아 열리는지 봄. 글자 화면(html·json)이 오면 "화면",
     * 전체 크기가 10MB 보다 작으면 "광고"(화면 위 몇 초짜리 광고 영상을 본편으로 잡지 않게, 아보보 2026-12-09)
     */
    private fun mediaCode(client: OkHttpClient, url: String, headers: Headers): String = runCatching {
        val h = headers.newBuilder().set("Range", "bytes=0-1").build()
        client.newCall(GET(url, h)).execute().use { res ->
            val type = res.header("Content-Type").orEmpty()
            val total = res.header("Content-Range")?.substringAfterLast('/')?.toLongOrNull()
                ?: if (res.code == 200) res.body.contentLength() else -1L
            when {
                !res.isSuccessful -> res.code.toString()
                type.contains("text/html") || type.contains("json") -> "화면"
                total in 0 until MIN_VIDEO_BYTES -> "광고"
                else -> res.code.toString()
            }
        }
    }.getOrDefault("연결 실패")

    private const val MIN_VIDEO_BYTES = 10L * 1024 * 1024

    private fun code(client: OkHttpClient, url: String, headers: Headers): String = runCatching {
        client.newCall(GET(url, headers)).execute().use { it.code.toString() }
    }.getOrDefault("연결 실패")
}
