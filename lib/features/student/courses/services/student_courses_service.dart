import 'package:dio/dio.dart';

class CourseDocument {
  const CourseDocument({
    required this.title,
    required this.module,
    required this.url,
  });

  final String title;
  final String module;
  final Uri url;
}

class StudentCoursesService {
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

  Future<List<CourseDocument>> fetchDocuments() async {
    final response = await _dio.get<List<dynamic>>('/api/student/courses');
    final items = response.data;
    if (items == null) {
      throw const FormatException('Liste des cours PDF manquante.');
    }

    return [
      for (final item in items)
        CourseDocument(
          title: item['title'] as String,
          module: item['module'] as String,
          url: response.realUri.resolve(item['pdfPath'] as String),
        ),
    ];
  }

  void close() => _dio.close(force: true);
}
