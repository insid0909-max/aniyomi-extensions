// 진짜 망가요미 엔진(원본 앱의 JsExtensionService·QuickJS·isar 설정 저장소)으로 확장을 화면 없이 돌려 보는 시험 도구 (2026-11-30)
// 준비(한 번): Flutter stable(/opt/flutter) 받기 → git clone --depth 1 https://github.com/kodjodevf/mangayomi
//   → 이 파일을 그 저장소 test/ 에 복사 → flutter pub get
// 실행: EXT_FILE=확장.js CALLS='["filters","prefs","popular:1","latest:1","search:검색어","detail:/작품주소","videos:/회차주소"]' flutter test test/zz_ext_harness_test.dart
// 결과는 RESULT/ERROR 줄. 이 작업 환경은 해외라 해외 차단 사이트는 403 이 정상.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:isar_community/isar.dart';
import 'package:mangayomi/main.dart' as app;
import 'package:mangayomi/eval/javascript/service.dart';
import 'package:mangayomi/models/manga.dart';
import 'package:mangayomi/models/source.dart';
import 'package:mangayomi/providers/storage_provider.dart';

void main() {
  test('ext harness', () async {
    await Isar.initializeIsarCore(download: true);
    final dir = await Directory.systemTemp.createTemp('mg-harness-');
    final db = await StorageProvider().initDB(dir.path);
    app.isar = db;
    final file = Platform.environment['EXT_FILE']!;
    final code = File(file).readAsStringSync();
    final meta = RegExp(r'"?id"?\s*:\s*(\d+)').firstMatch(code);
    final base = RegExp(r'"?baseUrl"?\s*:\s*"([^"]+)"').firstMatch(code)?.group(1) ?? '';
    final ver = RegExp(r'"?version"?\s*:\s*"([^"]+)"').firstMatch(code)?.group(1) ?? '0.0.1';
    final src = Source(
      id: int.tryParse(meta?.group(1) ?? '') ?? 999001,
      name: 'harness',
      baseUrl: base,
      lang: 'ko',
      typeSource: 'single',
      version: ver,
      sourceCode: code,
      isAdded: true,
      itemType: ItemType.anime,
    )..sourceCodeLanguage = SourceCodeLanguage.javascript;
    db.writeTxnSync(() => db.sources.putSync(src));
    final svc = JsExtensionService(src);
    final calls = (jsonDecode(Platform.environment['CALLS'] ?? '["filters"]') as List).cast<String>();
    for (final c in calls) {
      final i = c.indexOf(':');
      final name = i < 0 ? c : c.substring(0, i);
      final arg = i < 0 ? '' : c.substring(i + 1);
      final sw = Stopwatch()..start();
      try {
        Object? out;
        switch (name) {
          case 'filters':
            out = svc.getFilterList().filters.map((f) { String n; try { n = '${(f as dynamic).name}'; } catch (_) { n = ''; } return '${f.runtimeType} $n'; }).toList();
          case 'prefs':
            out = svc.getSourcePreferences().map((p) => p.key).toList();
          case 'popular':
            final r = await svc.getPopular(int.parse(arg));
            out = '${r.list.length}개 next=${r.hasNextPage} 첫=${r.list.isEmpty ? '' : r.list.first.name}';
          case 'latest':
            final r = await svc.getLatestUpdates(int.parse(arg));
            out = '${r.list.length}개 next=${r.hasNextPage} 첫=${r.list.isEmpty ? '' : r.list.first.name}';
          case 'search':
            final r = await svc.search(arg, 1, []);
            out = '${r.list.length}개 첫=${r.list.isEmpty ? '' : '${r.list.first.name} ${r.list.first.link}'}';
          case 'detail':
            final d = await svc.getDetail(arg);
            out = '${d.name} · 회차 ${d.chapters?.length} · 첫 ${d.chapters?.isNotEmpty == true ? d.chapters!.first.name : ''}';
          case 'videos':
            final v = await svc.getVideoList(arg);
            out = v.map((x) => '${x.quality} ${x.url.length > 80 ? x.url.substring(0, 80) : x.url}').toList();
        }
        // ignore: avoid_print
        print('RESULT $c (${sw.elapsedMilliseconds}ms): $out');
      } catch (e) {
        // ignore: avoid_print
        print('ERROR $c (${sw.elapsedMilliseconds}ms): $e');
      }
    }
    await db.close(deleteFromDisk: true);
  }, timeout: const Timeout(Duration(minutes: 5)));
}
