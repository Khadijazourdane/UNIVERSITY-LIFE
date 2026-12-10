import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:university_life/core/network/session_http_client.dart';

import '../models/course_file_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherCourseService {
  TeacherCourseService(this._http);

  final SessionHttpClient _http;
  final TeacherApiHelper _json = const TeacherApiHelper();

  Future<List<CourseFileModel>> fetchCourses(
    String moduleId,
  ) async {
    final data = await _http.get<dynamic>('/api/teacher/modules/$moduleId/courses');

    final rows = _json.list(data);

    return rows.map((row) {
      final item = Map<String, dynamic>.from(row);

      return CourseFileModel(
        id: item['id_cours'].toString(),
        moduleId: moduleId,
        title: item['titre'].toString(),
        fileName: item['fichier_pdf'].toString(),
        group: item['groupe'].toString(),
        publishedAt: DateTime.parse(
          item['date_publication'].toString(),
        ),
      );
    }).toList();
  }

  /// Envoie le PDF en mémoire (octets) : `path` n'existe pas sur le Web.
  Future<void> publish({
    required String assignmentId,
    required String title,
    required String fileName,
    required Uint8List bytes,
  }) async {
    final formData = FormData.fromMap({
      'assignmentId': assignmentId,
      'title': title,
      'file': MultipartFile.fromBytes(
        bytes,
        filename: fileName,
        contentType: DioMediaType('application', 'pdf'),
      ),
    });

    await _http.postWithResponseHeadersTimeout<dynamic>(
      '/api/teacher/courses',
      data: formData,
      responseHeadersTimeout: const Duration(seconds: 60),
    );
  }

  /// URL signée, valable une minute, pour ouvrir le PDF dans le navigateur
  /// ou une application externe (qui n'a pas la session de l'application).
  Future<Uri> fetchFileLink(String courseId) async {
    final data = await _http.post<dynamic>(
      '/api/teacher/courses/$courseId/file-link',
    );

    return Uri.parse(_json.object(data)['url'].toString());
  }

  Future<void> delete(String courseId) async {
    await _http.delete('/api/teacher/courses/$courseId');
  }
}
