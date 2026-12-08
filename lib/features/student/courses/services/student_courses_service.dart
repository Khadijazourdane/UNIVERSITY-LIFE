import 'dart:typed_data';

import 'package:university_life/core/network/session_http_client.dart';

class CourseDocument {
  const CourseDocument({
    required this.title,
    required this.module,
    required this.pdfPath,
  });

  final String title;
  final String module;
  final String pdfPath;
}

class StudentCoursesService {
  StudentCoursesService(this._client);

  final SessionHttpClient _client;

  Future<List<CourseDocument>> fetchDocuments() async {
    final items = await _client.get<List<dynamic>>('/api/student/courses');
    if (items == null) {
      throw const FormatException('Liste des cours PDF manquante.');
    }

    return [
      for (final item in items)
        CourseDocument(
          title: item['title'] as String,
          module: item['module'] as String,
          pdfPath: item['pdfPath'] as String,
        ),
    ];
  }

  Future<Uint8List> downloadPdf(String pdfPath) {
    return _client.downloadPdf(pdfPath);
  }
}
