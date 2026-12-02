import 'dart:typed_data';

import 'package:dio/dio.dart';

import 'package:university_life/core/network/session_http_client.dart';

Future<List<dynamic>> teacherModules(SessionHttpClient api) async =>
    (await api.get<List<dynamic>>('/api/teacher/modules')) ?? [];

Future<Map<String, dynamic>?> createFiliere(
  SessionHttpClient api, {
  required String name,
  String? description,
}) => api.post<Map<String, dynamic>>(
  '/api/admin/filieres',
  data: {'name': name, 'description': description},
);

Future<List<dynamic>> studentGrades(SessionHttpClient api) async =>
    (await api.get<List<dynamic>>('/api/student/grades')) ?? [];

Future<Map<String, dynamic>?> uploadCoursePdf(
  SessionHttpClient api, {
  required int assignmentId,
  required String title,
  required String filename,
  required Uint8List bytes,
}) => api.post<Map<String, dynamic>>(
  '/api/teacher/courses',
  data: FormData.fromMap({
    'assignmentId': assignmentId,
    'title': title,
    'file': MultipartFile.fromBytes(
      bytes,
      filename: filename,
      contentType: DioMediaType('application', 'pdf'),
    ),
  }),
);

// This existing endpoint serves the public example, not a private document.
Future<Uint8List> studentSamplePdf(SessionHttpClient api) =>
    api.downloadPdf('/api/student/courses/introduction-sql.pdf');

// Pass a relative path supplied by the future authorized download contract.
Future<Uint8List> downloadAuthorizedPdf(
  SessionHttpClient api,
  String relativePath,
) => api.downloadPdf(relativePath);
