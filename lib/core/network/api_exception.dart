import 'dart:convert';

import 'package:dio/dio.dart';

enum ApiFailureKind { network, timeout, http, cancelled, unknown }

/// A safe summary of a Dio failure without request or response contents.
class ApiException implements Exception {
  const ApiException({required this.kind, this.statusCode, this.code});

  factory ApiException.fromDioException(DioException exception) {
    final kind = switch (exception.type) {
      DioExceptionType.connectionTimeout ||
      DioExceptionType.sendTimeout ||
      DioExceptionType.receiveTimeout => ApiFailureKind.timeout,
      DioExceptionType.connectionError => ApiFailureKind.network,
      DioExceptionType.badResponse => ApiFailureKind.http,
      DioExceptionType.cancel => ApiFailureKind.cancelled,
      _ => ApiFailureKind.unknown,
    };

    final data = _errorData(exception.response?.data);
    final error = data?['error'];
    final code = error is Map ? error['code'] : data?['code'];
    final statusCode = exception.response?.statusCode;
    return ApiException(
      kind: statusCode != null && statusCode >= 300
          ? ApiFailureKind.http
          : kind,
      statusCode: statusCode,
      code: code is String && RegExp(r'^[A-Z][A-Z0-9_]{0,63}$').hasMatch(code)
          ? code
          : null,
    );
  }

  static Map? _errorData(Object? data) {
    try {
      if (data is List<int>) data = utf8.decode(data);
      if (data is String) data = jsonDecode(data);
    } on FormatException {
      return null;
    }
    return data is Map ? data : null;
  }

  final ApiFailureKind kind;
  final int? statusCode;
  final String? code;

  bool get isNetworkFailure =>
      kind == ApiFailureKind.network || kind == ApiFailureKind.timeout;

  @override
  String toString() => 'ApiException(kind: $kind, statusCode: $statusCode)';
}
