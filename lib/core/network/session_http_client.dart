import 'dart:typed_data';

import 'package:dio/dio.dart';

import 'package:university_life/core/network/api_client.dart';
import 'package:university_life/core/network/api_exception.dart';
import 'package:university_life/core/storage/session_token_store.dart';

/// HTTP transport for feature services. The app owns one instance.
class SessionHttpClient {
  SessionHttpClient({
    required ApiClient client,
    required this._currentSession,
    required this._onSessionInvalidated,
    this._tokenStore,
  }) : _dio = client.dio,
       _origin = Uri.parse(client.dio.options.baseUrl).origin {
    if (!Uri.parse(_origin).isScheme('https')) {
      throw ArgumentError('Les requêtes de session exigent HTTPS.');
    }
  }

  final Dio _dio;
  final String _origin;
  final Object? Function() _currentSession;
  final Future<void> Function(Object) _onSessionInvalidated;
  final SessionTokenStore? _tokenStore;

  static const _invalidSession = ApiException(
    kind: ApiFailureKind.http,
    statusCode: 401,
    code: 'SESSION_INVALID',
  );

  Future<T?> get<T>(String path) async => (await _request<T>('GET', path)).data;

  Future<({T? data, String? revision})> getWithRevision<T>(String path) async {
    final response = await _request<T>('GET', path);
    return (data: response.data, revision: response.headers.value('etag'));
  }

  Future<T?> post<T>(String path, {Object? data}) async =>
      (await _request<T>('POST', path, data: data)).data;

  Future<T?> postWithResponseHeadersTimeout<T>(
    String path, {
    Object? data,
    required Duration responseHeadersTimeout,
  }) async => (await _request<T>(
    'POST',
    path,
    data: data,
    responseHeadersTimeout: responseHeadersTimeout,
  )).data;

  Future<T?> put<T>(String path, {Object? data}) async =>
      (await _request<T>('PUT', path, data: data)).data;

  Future<({T? data, String? revision})> putWithRevision<T>(
    String path, {
    required Object data,
    String? expectedRevision,
  }) async {
    final response = await _request<T>(
      'PUT',
      path,
      data: data,
      expectedRevision: expectedRevision,
    );
    return (data: response.data, revision: response.headers.value('etag'));
  }

  Future<void> delete(String path) async {
    await _request<void>('DELETE', path);
  }

  Future<Uint8List> downloadPdf(String path) async {
    final response = await _request<Uint8List>(
      'GET',
      path,
      responseType: ResponseType.bytes,
    );
    final mediaType = response.headers
        .value(Headers.contentTypeHeader)
        ?.split(';')
        .first
        .trim()
        .toLowerCase();
    final bytes = response.data;
    if (mediaType != 'application/pdf' || bytes == null || bytes.isEmpty) {
      throw const ApiException(
        kind: ApiFailureKind.http,
        code: 'INVALID_PDF_RESPONSE',
      );
    }
    return bytes;
  }

  Future<Response<T>> _request<T>(
    String method,
    String path, {
    Object? data,
    String? expectedRevision,
    Duration? responseHeadersTimeout,
    ResponseType responseType = ResponseType.json,
  }) async {
    final relative = Uri.tryParse(path);
    if (!path.startsWith('/') ||
        path.startsWith('//') ||
        path.contains(r'\') ||
        relative == null ||
        relative.hasAuthority ||
        relative.hasFragment) {
      throw ArgumentError('Utilisez un chemin relatif à l’origine de l’API.');
    }
    final target = Uri.parse(_origin).resolveUri(relative);
    final session = _currentSession();
    if (session == null) throw _invalidSession;

    try {
      final store = _tokenStore;
      final token = await store?.read();
      if (!identical(_currentSession(), session)) throw _invalidSession;
      if (store != null && (token == null || token.isEmpty)) {
        await _onSessionInvalidated(session);
        throw _invalidSession;
      }

      final response = await _dio.requestUri<T>(
        target,
        data: data,
        options: Options(
          method: method,
          responseType: responseType,
          followRedirects: false,
          maxRedirects: 0,
          extra: responseHeadersTimeout == null
              ? null
              : {
                  ApiClient.responseHeadersTimeoutOption:
                      responseHeadersTimeout,
                },
          headers: {
            if (token != null) 'Authorization': 'Bearer $token',
            'If-Match': ?expectedRevision,
            if (method != 'GET')
              'X-Session-Transport': store == null ? 'cookie' : 'bearer',
          },
        ),
      );
      if (!identical(_currentSession(), session)) throw _invalidSession;
      return response;
    } on DioException catch (error) {
      final failure = ApiException.fromDioException(error);
      if (failure.statusCode == 401 && identical(_currentSession(), session)) {
        await _onSessionInvalidated(session);
      }
      throw failure;
    } on ApiException {
      rethrow;
    } catch (_) {
      throw const ApiException(kind: ApiFailureKind.unknown);
    }
  }
}
