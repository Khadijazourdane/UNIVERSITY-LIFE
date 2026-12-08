import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/grades/models/grade_model.dart';

class GradesService {
  GradesService(this._client);

  final SessionHttpClient _client;

  Future<List<Grade>> fetchGrades() async {
    final items = await _client.get<List<dynamic>>('/api/student/grades');

    if (items == null) {
      throw const FormatException('Liste des notes manquante.');
    }

    return [
      for (final item in items)
        Grade(
          module: item['module'] as String,
          score: (item['score'] as num).toDouble(),
        ),
    ];
  }
}
