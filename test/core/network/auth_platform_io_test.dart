import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:university_life/core/network/api_client.dart';
import 'package:university_life/core/network/auth_platform_io.dart';

void main() {
  const originalTimeout = Duration(milliseconds: 250);
  const serverDelay = Duration(milliseconds: 600);
  const override = Duration(seconds: 3);
  final extended = Options(
    extra: const {ApiClient.responseHeadersTimeoutOption: override},
  );
  late Dio dio;

  setUp(() async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((request) async {
      final response = request.response;
      response.done.ignore();
      response.bufferOutput = false;
      if (request.uri.path == '/slow-body') {
        response.write('first');
        await response.flush();
      }
      await Future<void>.delayed(serverDelay);
      try {
        response.write('last');
        await response.close();
      } on StateError {
        // Timeouts close the connection before the fixture writes its response.
      } on HttpException {
        // The fixture can also observe the closed connection as an HTTP error.
      } on SocketException {
        // The client's transport has already reported the timeout.
      }
    });
    dio = Dio(
      BaseOptions(
        baseUrl: 'http://127.0.0.1:${server.port}',
        receiveTimeout: originalTimeout,
      ),
    );
    configureAuthClient(dio);
    addTearDown(() async {
      dio.close(force: true);
      await server.close(force: true);
    });
  });

  Matcher receiveTimeout(Duration deadline) => isA<DioException>()
      .having((error) => error.type, 'type', DioExceptionType.receiveTimeout)
      .having((error) => error.message, 'délai', contains(deadline.toString()));

  test(
    'waits for late response headers with the per-request override',
    () async {
      final response = await dio.post<String>(
        '/slow-headers',
        options: extended,
      );
      expect(response.data, 'last');
    },
  );

  test('keeps the default deadline for other requests', () async {
    await expectLater(
      dio.post<String>('/slow-headers'),
      throwsA(receiveTimeout(originalTimeout)),
    );
  });

  test('aborts when the extended header deadline expires', () async {
    const deadline = Duration(milliseconds: 400);
    await expectLater(
      dio.post<String>(
        '/slow-headers',
        options: Options(
          extra: {ApiClient.responseHeadersTimeoutOption: deadline},
        ),
      ),
      throwsA(receiveTimeout(deadline)),
    );
  });

  test('keeps the original body deadline after receiving headers', () async {
    await expectLater(
      dio.post<String>('/slow-body', options: extended),
      throwsA(receiveTimeout(originalTimeout)),
    );
  });
}
