import 'package:dio/dio.dart';
import 'package:university_life/features/student/grades/models/grade_model.dart';

class GradesService {
  final _dio = Dio(
    BaseOptions(
      baseUrl: const String.fromEnvironment(
        'API_BASE_URL',
        defaultValue: 'http://127.0.0.1:3001',
      ),
      connectTimeout: const Duration(seconds: 5),
      receiveTimeout: const Duration(seconds: 5),
    ),
  );

  Future<List<Grade>> fetchGrades() async {
    final response = await _dio.get<List<dynamic>>('/api/student/grades');
    final items = response.data;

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
