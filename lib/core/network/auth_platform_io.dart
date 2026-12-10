import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:dio/io.dart';
import 'package:flutter/foundation.dart' show kDebugMode;

import 'api_client.dart';

void configureAuthClient(Dio dio) {
  const localCertificate = String.fromEnvironment('AUTH_DEBUG_CA_BASE64');
  HttpClient Function()? createHttpClient;
  if (kDebugMode && localCertificate.isNotEmpty) {
    final context = SecurityContext(withTrustedRoots: true)
      ..setTrustedCertificatesBytes(base64Decode(localCertificate));
    createHttpClient = () => HttpClient(context: context);
  }
  dio.httpClientAdapter = _SessionIoAdapter(createHttpClient: createHttpClient);
}

class _SessionIoAdapter extends IOHttpClientAdapter {
  _SessionIoAdapter({super.createHttpClient});

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) {
    final timeout =
        options.extra[ApiClient.responseHeadersTimeoutOption] as Duration?;

    // The IO adapter uses receiveTimeout while waiting for the headers.
    // Dio reads the response body with the original request options.
    return super.fetch(
      timeout == null ? options : options.copyWith(receiveTimeout: timeout),
      requestStream,
      cancelFuture,
    );
  }
}

bool isCookieSessionClosed(String origin) => false;

void setCookieSessionClosed(String origin, bool closed) {}
