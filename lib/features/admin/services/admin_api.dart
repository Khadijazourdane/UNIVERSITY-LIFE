import 'package:university_life/core/network/api_exception.dart';
import 'package:university_life/core/network/session_http_client.dart';

String asText(Object? value) => value?.toString() ?? '';
class AdminApi {
  AdminApi({SessionHttpClient? client}) : _client = client;

  static final AdminApi shared = AdminApi();

  SessionHttpClient? _client;

  /// Branche le client de session (appelé par le tableau de bord admin).
  void attach(SessionHttpClient client) => _client = client;

  SessionHttpClient get _http =>
      _client ??
          (throw const ApiException(
            kind: ApiFailureKind.unknown,
            code: 'API_NOT_CONFIGURED',
          ));

  static String _url(String path) =>
      path.startsWith('/api/') ? path : '/api$path';

  Future<List<T>> fetchAll<T>(
      String path,
      T Function(Map<String, dynamic> json) fromJson,
      ) async {
    final items = await _http.get<List<dynamic>>(_url(path));

    if (items == null) {
      throw FormatException('Liste manquante pour $path.');
    }

    return [
      for (final item in items)
        fromJson(Map<String, dynamic>.from(item as Map<dynamic, dynamic>)),
    ];
  }

  Future<void> post(String path, Map<String, Object?> body) async {
    await _http.post<dynamic>(_url(path), data: body);
  }

  Future<void> put(String path, Map<String, Object?> body) async {
    await _http.put<dynamic>(_url(path), data: body);
  }

  Future<void> delete(String path) => _http.delete(_url(path));
}