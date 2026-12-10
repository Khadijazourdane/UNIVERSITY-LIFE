import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:university_life/core/network/api_client.dart';
import 'package:university_life/core/network/api_exception.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/core/storage/session_token_store.dart';
import 'package:university_life/features/teacher/courses/services/teacher_course_service.dart';

class _Store implements SessionTokenStore {
  String? token = 'fixture-bearer';
  int reads = 0;

  @override
  Future<String?> read() async {
    reads++;
    return token;
  }

  @override
  Future<void> write(String token) async => this.token = token;

  @override
  Future<void> clear() async => token = null;
}

class _Adapter implements HttpClientAdapter {
  _Adapter(this.respond);

  final FutureOr<ResponseBody> Function(RequestOptions, List<int>) respond;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final body = await requestStream?.expand((chunk) => chunk).toList();
    return respond(options, body ?? []);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody _json(int status, Object data) => ResponseBody.fromString(
  jsonEncode(data),
  status,
  headers: {
    Headers.contentTypeHeader: [Headers.jsonContentType],
  },
);

void main() {
  late ApiClient transport;
  late _Store store;
  late Object? currentSession;
  late List<Object> invalidated;

  setUp(() {
    transport = ApiClient(baseUri: Uri.parse('https://api.example.test'));
    addTearDown(transport.dio.close);
    store = _Store();
    currentSession = Object();
    invalidated = [];
  });

  SessionHttpClient client({bool cookie = false}) => SessionHttpClient(
    client: transport,
    tokenStore: cookie ? null : store,
    currentSession: () => currentSession,
    onSessionInvalidated: (session) async {
      invalidated.add(session);
      currentSession = null;
    },
  );

  test('extends only the PDF publication deadline without retrying', () async {
    final api = client(cookie: true);
    final courses = TeacherCourseService(api);
    final requests = <RequestOptions>[];
    transport.dio.httpClientAdapter = _Adapter((request, body) {
      requests.add(request);
      expect(request.connectTimeout, ApiClient.connectTimeout);
      expect(request.sendTimeout, ApiClient.sendTimeout);
      expect(request.receiveTimeout, ApiClient.receiveTimeout);

      if (request.uri.path == '/api/teacher/courses') {
        expect(request.method, 'POST');
        expect(
          request.contentType,
          startsWith('multipart/form-data; boundary='),
        );
        expect(utf8.decode(body), contains('%PDF-1.4'));
        throw DioException.connectionTimeout(
          timeout: const Duration(seconds: 60),
          requestOptions: request,
        );
      }
      return _json(200, {'url': 'https://api.example.test/course.pdf'});
    });

    await expectLater(
      courses.publish(
        assignmentId: '5',
        title: 'PDF',
        fileName: 'sample.pdf',
        bytes: Uint8List.fromList(utf8.encode('%PDF-1.4')),
      ),
      throwsA(
        isA<ApiException>().having(
          (error) => error.kind,
          'kind',
          ApiFailureKind.timeout,
        ),
      ),
    );
    await courses.fetchFileLink('4');
    await api.post<Object>('/api/admin/filieres', data: {'name': 'ADIA'});

    expect(requests.map((request) => request.uri.path), [
      '/api/teacher/courses',
      '/api/teacher/courses/4/file-link',
      '/api/admin/filieres',
    ]);
    expect(
      requests.map(
        (request) => request.extra[ApiClient.responseHeadersTimeoutOption],
      ),
      [const Duration(seconds: 60), null, null],
    );
  });

  test(
    'reads JSON and sends a Bearer only to the configured HTTPS origin',
    () async {
      final api = client();
      transport.dio.options.baseUrl = 'https://other.example.test';
      transport.dio.httpClientAdapter = _Adapter((request, _) {
        expect(
          request.uri,
          Uri.parse('https://api.example.test/api/teacher/modules'),
        );
        expect(request.headers['Authorization'], 'Bearer fixture-bearer');
        expect(request.followRedirects, isFalse);
        return _json(200, [
          {'id_module': 1},
        ]);
      });
      expect(await api.get<List<dynamic>>('/api/teacher/modules'), [
        {'id_module': 1},
      ]);
      for (final path in [
        'https://other.example.test/api',
        '//other.example.test/api',
        r'/\other.example.test/api',
        '/api#fragment',
      ]) {
        await expectLater(api.get<Object>(path), throwsArgumentError);
      }
      expect(store.reads, 1);
    },
  );

  test('uses cookie CSRF context for a JSON write and a 204 delete', () async {
    transport.dio.httpClientAdapter = _Adapter((request, body) {
      expect(request.headers['X-Session-Transport'], 'cookie');
      expect(request.headers['Authorization'], isNull);
      if (request.method == 'POST') {
        expect(jsonDecode(utf8.decode(body)), {'name': 'Informatique'});
        return _json(201, {'id': 5});
      }
      expect(request.method, 'DELETE');
      return ResponseBody.fromBytes([], 204);
    });
    final api = client(cookie: true);
    expect(
      await api.post<Map<String, dynamic>>(
        '/api/admin/filieres',
        data: {'name': 'Informatique'},
      ),
      {'id': 5},
    );
    await api.delete('/api/admin/filieres/5');
    expect(store.reads, 0);
  });

  test(
    'authenticates push and sends the revision for a conditional update',
    () async {
      const revision = '"fixture-revision"';
      const next = '"next-revision"';
      const path = '/api/push/installations/fixture';
      transport.dio.httpClientAdapter = _Adapter((request, body) {
        expect(request.uri.path, path);
        expect(request.headers['Authorization'], 'Bearer fixture-bearer');
        if (request.method == 'PUT') {
          expect(request.headers['If-Match'], revision);
          expect(request.headers['X-Session-Transport'], 'bearer');
          expect(jsonDecode(utf8.decode(body)), {
            'platform': 'android',
            'fcmToken': 'fixture',
          });
        }
        return ResponseBody.fromString(
          '{"active":true}',
          200,
          headers: {
            'etag': [request.method == 'PUT' ? next : revision],
            Headers.contentTypeHeader: [Headers.jsonContentType],
          },
        );
      });
      final api = client();
      final state = await api.getWithRevision<Map<String, dynamic>>(path);
      final updated = await api.putWithRevision<Map<String, dynamic>>(
        path,
        expectedRevision: state.revision!,
        data: {'platform': 'android', 'fcmToken': 'fixture'},
      );
      expect(updated.revision, next);
      expect(updated.data, {'active': true});
    },
  );

  test(
    'sends a multipart PDF with the session and reads a PDF as bytes',
    () async {
      const pdf = [37, 80, 68, 70, 45];
      transport.dio.httpClientAdapter = _Adapter((request, body) {
        expect(request.headers['Authorization'], 'Bearer fixture-bearer');
        if (request.method == 'POST') {
          expect(request.headers['X-Session-Transport'], 'bearer');
          expect(
            request.contentType,
            startsWith('multipart/form-data; boundary='),
          );
          final multipart = utf8.decode(body);
          expect(multipart, contains('name="file"; filename="cours.pdf"'));
          expect(multipart, contains('application/pdf'));
          expect(multipart, contains('%PDF-'));
          return _json(201, {'id_cours': 1});
        }
        expect(request.responseType, ResponseType.bytes);
        return ResponseBody.fromBytes(
          pdf,
          200,
          headers: {
            Headers.contentTypeHeader: ['application/pdf'],
          },
        );
      });
      final api = client();
      final result = await api.post<Map<String, dynamic>>(
        '/api/teacher/courses',
        data: FormData.fromMap({
          'file': MultipartFile.fromBytes(
            pdf,
            filename: 'cours.pdf',
            contentType: DioMediaType('application', 'pdf'),
          ),
        }),
      );
      expect(result, {'id_cours': 1});
      expect(
        await api.downloadPdf('/api/student/courses/introduction-sql.pdf'),
        pdf,
      );
    },
  );

  test(
    'keeps a 403 and clears the active session on a binary request’s 401',
    () async {
      transport.dio.httpClientAdapter = _Adapter((request, _) {
        if (request.responseType == ResponseType.bytes) {
          return _json(401, {
            'error': {'code': 'SESSION_INVALID'},
          });
        }
        return _json(403, {'error': 'Interdit', 'code': 'MODULE_NOT_ASSIGNED'});
      });
      final firstSession = currentSession;
      final api = client();
      await expectLater(
        api.get<Object>('/api/teacher/modules'),
        throwsA(
          isA<ApiException>()
              .having((error) => error.statusCode, 'status', 403)
              .having((error) => error.code, 'code', 'MODULE_NOT_ASSIGNED'),
        ),
      );
      expect(currentSession, same(firstSession));
      await expectLater(
        api.downloadPdf('/api/student/courses/introduction-sql.pdf'),
        throwsA(
          isA<ApiException>().having(
            (error) => error.code,
            'code',
            'SESSION_INVALID',
          ),
        ),
      );
      expect(invalidated, [firstSession]);
      await expectLater(
        api.get<Object>('/api/teacher/modules'),
        throwsA(isA<ApiException>()),
      );
      expect(store.reads, 2);
    },
  );

  test('ignores a 401 received after the session has changed', () async {
    final pending = Completer<ResponseBody>();
    final requested = Completer<void>();
    transport.dio.httpClientAdapter = _Adapter((_, _) {
      requested.complete();
      return pending.future;
    });
    final result = expectLater(
      client().get<Object>('/api/teacher/modules'),
      throwsA(
        isA<ApiException>().having((error) => error.statusCode, 'status', 401),
      ),
    );
    await requested.future;
    final replacement = Object();
    currentSession = replacement;
    pending.complete(
      _json(401, {
        'error': {'code': 'SESSION_INVALID'},
      }),
    );
    await result;
    expect(currentSession, same(replacement));
    expect(invalidated, isEmpty);
  });

  test('network errors and redirects leave the session active', () async {
    transport.dio.httpClientAdapter = _Adapter((request, _) {
      if (request.uri.path.endsWith('grades')) {
        throw DioException.connectionError(
          requestOptions: request,
          reason: 'fixture',
        );
      }
      return ResponseBody.fromBytes(
        [],
        307,
        headers: {
          'location': ['https://other.example.test'],
        },
      );
    });
    final api = client();
    await expectLater(
      api.get<Object>('/api/teacher/modules'),
      throwsA(
        isA<ApiException>().having((error) => error.statusCode, 'status', 307),
      ),
    );
    await expectLater(
      api.get<Object>('/api/student/grades'),
      throwsA(
        isA<ApiException>().having(
          (error) => error.isNetworkFailure,
          'network',
          true,
        ),
      ),
    );
    expect(invalidated, isEmpty);
  });
}
