import 'package:dio/dio.dart';

import '../models/course_file_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherCourseService {
  final TeacherApiHelper _api = TeacherApiHelper();

  Future<List<CourseFileModel>> fetchCourses(
    String moduleId,
  ) async {
    final response = await _api.client.dio.get(
      '/api/teacher/modules/$moduleId/courses',
    );

    final rows = _api.list(response.data);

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

  Future<void> publish({
    required String assignmentId,
    required String title,
    required String filePath,
  }) async {
    final formData = FormData.fromMap({
      'assignmentId': assignmentId,
      'title': title,
      'file': await MultipartFile.fromFile(
        filePath,
        filename: filePath.split(RegExp(r'[/\\]')).last,
      ),
    });

    await _api.client.dio.post(
      '/api/teacher/courses',
      data: formData,
    );
  }

  Future<void> delete(String courseId) async {
    await _api.client.dio.delete(
      '/api/teacher/courses/$courseId',
    );
  }
}