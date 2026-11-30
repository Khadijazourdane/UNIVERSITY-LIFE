import 'package:flutter/foundation.dart';

import '../../students/models/student_model.dart';
import '../../students/services/teacher_student_service.dart';
import '../models/attendance_session_model.dart';
import '../services/teacher_attendance_service.dart';

class TeacherAttendanceProvider extends ChangeNotifier {
  TeacherAttendanceProvider(this._service, this._studentService);

  final TeacherAttendanceService _service;
  final TeacherStudentService _studentService;

  List<AttendanceSessionModel> sessions = [];
  AttendanceSessionModel? selectedSession;
  List<StudentModel> students = [];
  final Map<String, bool> _present = {};
  bool isLoading = false;
  bool isSaving = false;
  String? error;

  Future<void> load(String moduleId) async {
    isLoading = true;
    error = null;
    notifyListeners();
    try {
      students = await _studentService.fetchStudents(moduleId);
      sessions = await _service.fetchSessions(moduleId);
      if (sessions.isNotEmpty) {
        await _loadSession(sessions.first);
      }
    } catch (_) {
      error = 'Impossible de charger les séances.';
    }
    isLoading = false;
    notifyListeners();
  }

  Future<void> selectSession(AttendanceSessionModel session) async {
    try {
      await _loadSession(session);
      error = null;
    } catch (_) {
      error = 'Impossible de charger l\'appel de cette séance.';
    }
    notifyListeners();
  }

  Future<void> _loadSession(AttendanceSessionModel session) async {
    selectedSession = session;
    final records = await _service.fetchRecords(session.id);
    _present.clear();
    // Par défaut, tout le monde est présent tant que l'appel n'est pas fait.
    for (final s in visibleStudents) {
      _present[s.id] = true;
    }
    for (final r in records) {
      _present[r.studentId] = r.isPresent;
    }
  }

  /// Étudiants du groupe de la séance sélectionnée uniquement
  /// (le backend refuse les étudiants d'un autre groupe).
  List<StudentModel> get visibleStudents {
    final session = selectedSession;
    if (session == null) return students;
    return students.where((s) => s.group == session.group).toList();
  }

  bool isPresent(String studentId) => _present[studentId] ?? true;

  void setPresent(String studentId, bool value) {
    _present[studentId] = value;
    notifyListeners();
  }

  Future<bool> save() async {
    final session = selectedSession;
    if (session == null) return false;
    isSaving = true;
    notifyListeners();
    try {
      final visibleIds = visibleStudents.map((s) => s.id).toSet();
      final records = {
        for (final entry in _present.entries)
          if (visibleIds.contains(entry.key)) entry.key: entry.value,
      };
      await _service.saveRecords(session.id, records);
      isSaving = false;
      notifyListeners();
      return true;
    } catch (_) {
      error = 'L\'enregistrement a échoué.';
      isSaving = false;
      notifyListeners();
      return false;
    }
  }
}