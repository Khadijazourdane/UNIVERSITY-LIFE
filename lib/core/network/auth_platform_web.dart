import 'dart:async';
import 'dart:js_interop';
import 'dart:typed_data';

import 'package:dio/dio.dart';

import 'api_client.dart';

@JS('localStorage')
external _BrowserStorage get _storage;

extension type _BrowserStorage(JSObject _) implements JSObject {
  external String? getItem(String key);
  external void setItem(String key, String value);
  external void removeItem(String key);
}

void configureAuthClient(Dio dio) {
  dio.httpClientAdapter = _SessionBrowserAdapter(
    Uri.parse(dio.options.baseUrl),
  );
}

@JS('fetch')
external JSPromise<_FetchResponse> _fetch(String url, _FetchOptions options);

extension type _FetchOptions._(JSObject _) implements JSObject {
  external factory _FetchOptions({
    String method,
    String credentials,
    String redirect,
    _FetchHeaders headers,
    JSUint8Array? body,
    JSObject signal,
  });
}

@JS('Headers')
extension type _FetchHeaders._(JSObject _) implements JSObject {
  external factory _FetchHeaders();
  external void append(String name, String value);
  external void forEach(JSFunction callback);
}

@JS('AbortController')
extension type _AbortController._(JSObject _) implements JSObject {
  external factory _AbortController();
  external JSObject get signal;
  external void abort();
}

extension type _FetchResponse._(JSObject _) implements JSObject {
  external int get status;
  external _FetchHeaders get headers;
  external JSPromise<JSArrayBuffer> arrayBuffer();
}

/// XMLHttpRequest cannot refuse redirects before following them.
class _SessionBrowserAdapter implements HttpClientAdapter {
  _SessionBrowserAdapter(Uri baseUri) : _origin = baseUri.origin;

  final String _origin;
  final _requests = <_AbortController>{};
  bool _closed = false;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final target = options.uri;
    if (_closed ||
        !target.isScheme('https') ||
        target.origin != _origin ||
        target.userInfo.isNotEmpty) {
      throw DioException.connectionError(
        requestOptions: options,
        reason: 'Origine de session indisponible ou non autorisée.',
      );
    }

    final controller = _AbortController();
    _requests.add(controller);
    var cancelled = false;
    unawaited(
      cancelFuture?.then((_) {
        cancelled = true;
        controller.abort();
      }),
    );
    try {
      final headers = _FetchHeaders();
      for (final entry in options.headers.entries) {
        final name = entry.key.toLowerCase();
        if (entry.value == null ||
            name == Headers.contentLengthHeader ||
            name == 'authorization' ||
            name == 'cookie') {
          continue;
        }
        headers.append(name, entry.value.toString());
      }
      final body = await requestStream?.fold(
        BytesBuilder(copy: false),
        (buffer, chunk) => buffer..add(chunk),
      );
      final responseFuture = _fetch(
        target.toString(),
        _FetchOptions(
          method: options.method,
          headers: headers,
          credentials: 'include',
          redirect: 'error',
          body: body?.takeBytes().toJS,
          signal: controller.signal,
        ),
      ).toDart;
      final configuredTimeout =
          options.extra[ApiClient.responseHeadersTimeoutOption] as Duration?;
      final timeToHeaders =
          configuredTimeout ??
          ((options.connectTimeout ?? Duration.zero) +
              (body == null
                  ? Duration.zero
                  : options.sendTimeout ?? Duration.zero));
      final response = timeToHeaders == Duration.zero
          ? await responseFuture
          : await responseFuture.timeout(
              timeToHeaders,
              onTimeout: () => throw DioException.connectionTimeout(
                timeout: timeToHeaders,
                requestOptions: options,
              ),
            );

      final received = <String, List<String>>{};
      response.headers.forEach(
        ((String value, String name) {
          received[name] = [value];
        }).toJS,
      );
      final contents = response.arrayBuffer().toDart;
      final timeout = options.receiveTimeout ?? Duration.zero;
      final bytes = timeout == Duration.zero
          ? await contents
          : await contents.timeout(
              timeout,
              onTimeout: () => throw DioException.receiveTimeout(
                timeout: timeout,
                requestOptions: options,
              ),
            );
      return ResponseBody.fromBytes(
        bytes.toDart.asUint8List(),
        response.status,
        headers: received,
      );
    } on DioException {
      controller.abort();
      rethrow;
    } catch (_) {
      if (cancelled || _closed) {
        throw DioException.requestCancelled(
          requestOptions: options,
          reason: null,
        );
      }
      throw DioException.connectionError(
        requestOptions: options,
        reason: 'La requête Web a échoué ou a été redirigée.',
      );
    } finally {
      _requests.remove(controller);
    }
  }

  @override
  void close({bool force = false}) {
    _closed = true;
    if (force) {
      for (final request in _requests) {
        request.abort();
      }
    }
  }
}

// Only an opt-out flag is stored here. The browser owns the HttpOnly cookie.
String _key(String origin) => 'university-life.auth.closed:$origin';

bool isCookieSessionClosed(String origin) =>
    _storage.getItem(_key(origin)) == '1';

void setCookieSessionClosed(String origin, bool closed) {
  final key = _key(origin);
  if (closed) {
    _storage.setItem(key, '1');
  } else {
    _storage.removeItem(key);
  }
}
