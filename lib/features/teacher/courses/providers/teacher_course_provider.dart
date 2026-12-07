import 'package:flutter/foundation.dart';

import '../models/course_file_model.dart';
import '../services/teacher_course_service.dart';

class TeacherCourseProvider extends ChangeNotifier {
  TeacherCourseProvider(this._service);

  final TeacherCourseService _service;

  List<CourseFileModel> courses = [];

  bool isLoading = false;
  String? error;

  // Cours en cours d'ouverture ou de suppression : évite les doubles appuis.
  final Set<String> _busy = {};

  bool isBusy(String courseId) => _busy.contains(courseId);

  Future<void> load(String moduleId) async {
    // On vide d'abord : jamais les cours d'un autre module ou professeur.
    courses = [];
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
    required String fileName,
    required Uint8List bytes,
  }) async {
    error = null;

    try {
      await _service.publish(
        assignmentId: assignmentId,
        title: title,
        fileName: fileName,
        bytes: bytes,
      );

      await load(moduleId);

      return error == null;
    } catch (_) {
      error = 'La publication a échoué. Réessayez.';
      notifyListeners();
      return false;
    }
  }

  /// URL signée pour ouvrir le PDF, ou `null` en cas d'échec (voir [error]).
  Future<Uri?> fileLink(String courseId) async {
    if (!_busy.add(courseId)) return null;

    error = null;
    notifyListeners();

    try {
      return await _service.fetchFileLink(courseId);
    } catch (_) {
      error = "Impossible d'ouvrir ce cours.";
      return null;
    } finally {
      _busy.remove(courseId);
      notifyListeners();
    }
  }

  /// Supprime le cours (ligne et fichier côté serveur). Retourne `false`
  /// en cas d'échec : la liste reste alors inchangée.
  Future<bool> delete(String courseId) async {
    if (!_busy.add(courseId)) return false;

    error = null;
    notifyListeners();

    try {
      await _service.delete(courseId);
      courses = courses.where((course) => course.id != courseId).toList();
      return true;
    } catch (_) {
      error = 'Impossible de supprimer le cours.';
      return false;
    } finally {
      _busy.remove(courseId);
      notifyListeners();
    }
  }
}