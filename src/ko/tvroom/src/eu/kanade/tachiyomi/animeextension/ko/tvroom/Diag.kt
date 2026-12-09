package eu.kanade.tachiyomi.animeextension.ko.tvroom

import eu.kanade.tachiyomi.animesource.model.AnimeFilterList
import eu.kanade.tachiyomi.animesource.model.AnimesPage
import eu.kanade.tachiyomi.animesource.model.SAnime
import eu.kanade.tachiyomi.animesource.model.SEpisode
import eu.kanade.tachiyomi.animesource.model.Video
import eu.kanade.tachiyomi.animesource.online.AnimeHttpSource
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/**
 * 진단 기록·대신 받아 오기 (2026-11-30, 망가요미 끝부분 코드와 같은 서버·같은 규칙).
 * 앱이 부르는 입구 6개를 감싸 오류가 나면 진단 한 줄(단계·오류 글, 주소의 ? 뒤는 지움)을 뒤에서 보냄 — 같은 오류는 10분에 한 번.
 * 인기 1쪽 때(10분에 한 번) 개발자가 맡긴 "이 주소 받아 와"가 있으면 이 소스 사이트 주소만 뒤에서 받아 올림(쿠키·개인 정보 없음).
 * 직접 고쳐 쓰는 재생은 getVideoList 대신 diagVideoList 를 고쳐 씀.
 */
abstract class DiagSource(private val diagKey: String) : AnimeHttpSource() {
    final override suspend fun getPopularAnime(page: Int): AnimesPage {
        if (page == 1) Diag.tasksLater(diagKey, this)
        return Diag.guard(diagKey, "목록") { super.getPopularAnime(page) }
    }

    final override suspend fun getLatestUpdates(page: Int): AnimesPage = Diag.guard(diagKey, "최신") { super.getLatestUpdates(page) }

    final override suspend fun getSearchAnime(page: Int, query: String, filters: AnimeFilterList): AnimesPage =
        Diag.guard(diagKey, "검색") { super.getSearchAnime(page, query, filters) }

    final override suspend fun getAnimeDetails(anime: SAnime): SAnime = Diag.guard(diagKey, "작품") { super.getAnimeDetails(anime) }

    final override suspend fun getEpisodeList(anime: SAnime): List<SEpisode> = Diag.guard(diagKey, "회차") { super.getEpisodeList(anime) }

    final override suspend fun getVideoList(episode: SEpisode): List<Video> = Diag.guard(diagKey, "재생") {
        val page = sniffPage(episode) ?: return@guard diagVideoList(episode)
        // 정해진 길이 안 되면 숨은 화면으로 사이트 플레이어가 부른 영상 주소를 씀 (사이트가 재생 방식을 바꿔도 버티게, 2026-12-09).
        // 원래 실패는 진단 기록으로 보내 사이트가 바뀐 것을 알 수 있게 함
        var firstErr: Throwable? = null
        val first = try {
            diagVideoList(episode)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            Diag.report(diagKey, "재생(웹뷰로 대신)", e)
            firstErr = e
            null
        }
        if (!first.isNullOrEmpty()) return@guard first
        val (sniffed, why) = withContext(Dispatchers.IO) {
            WebSniff.fallback(client, page, "$baseUrl/", headers["User-Agent"], "$name (웹뷰)")
        }
        sniffed ?: throw Exception("${firstErr?.message ?: "영상 없음"} · 웹뷰로도 못 찾음 [$why]")
    }

    /** 정해진 재생 길이 실패했을 때 숨은 화면으로 열 회차 화면 주소. null 이면 쓰지 않음(이미 자기 웹뷰 길이 있는 확장) */
    open fun sniffPage(episode: SEpisode): String? = null

    open suspend fun diagVideoList(episode: SEpisode): List<Video> = super.getVideoList(episode)
}

object Diag {
    private const val DIAG_URL = "https://wc812c4af1e.k8293d9725b.workers.dev"
    private const val GAP_MS = 600_000L
    private val JSON = "application/json".toMediaType()
    private val SEEN = ConcurrentHashMap<String, Long>()
    private val TASK_AT = ConcurrentHashMap<String, Long>()
    private val HTTP by lazy {
        OkHttpClient.Builder().connectTimeout(5, TimeUnit.SECONDS).readTimeout(8, TimeUnit.SECONDS).callTimeout(10, TimeUnit.SECONDS).build()
    }

    inline fun <T> guard(key: String, stage: String, block: () -> T): T = try {
        block()
    } catch (e: Throwable) {
        if (e !is CancellationException) report(key, stage, e)
        throw e
    }

    private fun clean(s: String) = s.replace(Regex("""\?[^\s\])"'<>]*"""), "?…").replace(Regex("""[A-Za-z0-9_\-]{48,}"""), "…").take(600)

    private fun host(u: String) = Regex("""^https?://([^/?#:]+)""", RegexOption.IGNORE_CASE).find(u)?.groupValues?.get(1)?.lowercase()?.removePrefix("www.").orEmpty()

    private fun family(h: String) = h.replace(Regex("""\d+"""), "").split('.').takeLast(2).joinToString(".")

    private fun post(path: String, body: JSONObject) {
        HTTP.newCall(Request.Builder().url(DIAG_URL + path).post(body.toString().toRequestBody(JSON)).build()).execute().close()
    }

    fun report(key: String, stage: String, e: Throwable) {
        val m = clean(e.message ?: e.javaClass.simpleName)
        val id = "$key|$stage|" + m.take(80)
        val now = System.currentTimeMillis()
        if (now - (SEEN[id] ?: 0L) < GAP_MS) return
        SEEN[id] = now
        Thread {
            runCatching {
                post("/d", JSONObject().put("k", key).put("v", BuildConfig.VERSION_NAME).put("a", "ay").put("s", stage).put("m", m))
            }
        }.start()
    }

    fun tasksLater(key: String, src: AnimeHttpSource) {
        val now = System.currentTimeMillis()
        if (now - (TASK_AT[key] ?: 0L) < GAP_MS) return
        TASK_AT[key] = now
        Thread { runCatching { runTasks(key, src) } }.start()
    }

    private fun runTasks(key: String, src: AnimeHttpSource) {
        val text = HTTP.newCall(Request.Builder().url("$DIAG_URL/t?k=$key").build()).execute().use { r ->
            if (!r.isSuccessful) return
            r.body.string()
        }
        val tasks = JSONObject(text).optJSONArray("tasks") ?: return
        val base = host(src.baseUrl)
        for (i in 0 until minOf(1, tasks.length())) {
            val t = tasks.getJSONObject(i)
            val url = t.optString("url")
            val h = host(url)
            if (h.isEmpty() || !(h == base || family(h) == family(base))) continue
            val t0 = System.currentTimeMillis()
            val out = JSONObject()
            try {
                val rb = Request.Builder().url(url).headers(src.headers)
                t.optJSONObject("h")?.let { hh -> hh.keys().forEach { k -> rb.header(k, hh.optString(k)) } }
                src.client.newBuilder().callTimeout(15, TimeUnit.SECONDS).build().newCall(rb.build()).execute().use { r ->
                    val keep = JSONObject()
                    r.headers.names().filterNot { Regex("cookie|authorization", RegexOption.IGNORE_CASE).containsMatchIn(it) }
                        .forEach { keep.put(it, r.header(it).orEmpty().take(300)) }
                    out.put("s", r.code).put("u", r.request.url.toString()).put("h", keep).put("b", r.peekBody(800_000).string())
                }
            } catch (e: Throwable) {
                out.put("e", (e.message ?: e.javaClass.simpleName).take(300))
            }
            out.put("ms", System.currentTimeMillis() - t0).put("a", "ay")
            post("/r/" + t.getString("id") + "?k=" + key, out)
        }
    }
}
