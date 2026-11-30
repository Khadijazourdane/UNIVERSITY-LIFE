import 'package:flutter/foundation.dart';

import '../models/course_file_model.dart';
import '../services/teacher_course_service.dart';

class TeacherCourseProvider extends ChangeNotifier {
  TeacherCourseProvider(this._service);

  final TeacherCourseService _service;

  List<CourseFileModel> courses = [];

  bool isLoading = false;
  String? error;

  Future<void> load(String moduleId) async {
    isLoading = true;
    error = null;
    notifyListeners();

    try {
      courses = await _service.fetchCourses(moduleId);
    } catch (_) {
      error = 'Impossible de charger les cours.';
    }

    isLoading = false;
    notifyListeners();
  }

  Future<bool> publish({
    required String moduleId,
    required String assignmentId,
    required String title,
    required String filePath,
  }) async {
    error = null;

    try {
      await _service.publish(
        assignmentId: assignmentId,
        title: title,
        filePath: filePath,
      );

      await load(moduleId);

      return error == null;
    } catch (_) {
      error = 'La publication a échoué. Réessayez.';
      notifyListeners();
      return false;
    }
  }

  Future<void> delete(
    String moduleId,
    String courseId,
  ) async {
    try {
      await _service.delete(courseId);
      await load(moduleId);
    } catch (_) {
      error = 'Impossible de supprimer le cours.';
      notifyListeners();
    }
  }
}