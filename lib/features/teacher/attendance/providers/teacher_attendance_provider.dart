import 'package:flutter/foundation.dart';

import '../../students/models/student_model.dart';
import '../../students/services/teacher_student_service.dart';
import '../models/attendance_session_model.dart';
import '../services/teacher_attendance_service.dart';

/// Appel d'une séance : présent par défaut, absent à cocher, enregistrement
/// explicite. Une séance sans appel enregistré est signalée « à faire ».
class TeacherAttendanceProvider extends ChangeNotifier {
  TeacherAttendanceProvider(this._service, this._studentService);

  final TeacherAttendanceService _service;
  final TeacherStudentService _studentService;

  List<AttendanceSessionModel> sessions = [];
  AttendanceSessionModel? selectedSession;
  List<StudentModel> students = [];

  // étudiant -> présent ? (état affiché)
  final Map<String, bool> _present = {};

  // même chose, telle qu'elle est enregistrée sur le serveur
  Map<String, bool> _initial = {};

  // absents dont l'absence est justifiée (décidé par la scolarité)
  final Set<String> _justified = {};

  bool isLoading = false;
  bool isLoadingSession = false;
  bool isSaving = false;
  String? error;

  Future<void> load(String moduleId, {DateTime? now}) async {
    // On vide d'abord : jamais les séances d'un autre professeur.
    sessions = [];
    selectedSession = null;
    students = [];
    _present.clear();
    _initial = {};
    _justified.clear();
    isLoading = true;
    error = null;
    notifyListeners();

    try {
      students = await _studentService.fetchStudents(moduleId);
      sessions = await _service.fetchSessions(moduleId);

      final first = _pickDefault(sessions, now ?? DateTime.now());
      if (first != null) await _loadSession(first);
    } catch (_) {
      error = 'Impossible de charger les séances.';
    }

    isLoading = false;
    notifyListeners();
  }

  /// Séance proposée à l'ouverture : d'abord celles dont l'appel reste à
  /// faire (aujourd'hui, puis la plus récente passée), sinon la plus
  /// proche d'aujourd'hui.
  AttendanceSessionModel? _pickDefault(
    List<AttendanceSessionModel> all,
    DateTime now,
  ) {
    if (all.isEmpty) return null;

    final today = DateTime(now.year, now.month, now.day);
    DateTime dayOf(AttendanceSessionModel s) =>
        DateTime(s.date.year, s.date.month, s.date.day);

    final todays = all.where((s) => dayOf(s) == today).toList();
    final past = all.where((s) => dayOf(s).isBefore(today)).toList();

    for (final s in todays) {
      if (!s.attendanceDone) return s;
    }
    for (final s in past.reversed) {
      if (!s.attendanceDone) return s;
    }
    if (todays.isNotEmpty) return todays.first;
    if (past.isNotEmpty) return past.last;
    return all.first;
  }

  Future<void> selectSession(AttendanceSessionModel session) async {
    isLoadingSession = true;
    error = null;
    notifyListeners();

    try {
      await _loadSession(session);
    } catch (_) {
      error = "Impossible de charger l'appel de cette séance.";
    }

    isLoadingSession = false;
    notifyListeners();
  }

  Future<void> _loadSession(AttendanceSessionModel session) async {
    final records = await _service.fetchRecords(session.id);

    selectedSession = session;
    _present.clear();
    _justified.clear();

    // Par défaut, tout le monde est présent tant que l'appel n'est pas fait.
    for (final s in visibleStudents) {
      _present[s.id] = true;
    }
    for (final r in records) {
      _present[r.studentId] = r.isPresent;
      if (!r.isPresent && r.justified) _justified.add(r.studentId);
    }

    _initial = Map.of(_present);
  }

  /// Étudiants du groupe de la séance sélectionnée uniquement
  /// (le backend refuse les étudiants d'un autre groupe).
  List<StudentModel> get visibleStudents {
    final session = selectedSession;
    if (session == null) return students;
    return students.where((s) => s.group == session.group).toList();
  }

  bool isPresent(String studentId) => _present[studentId] ?? true;

  /// Absence déjà justifiée : affichée, mais jamais modifiée par le professeur.
  bool isJustified(String studentId) =>
      !isPresent(studentId) && _justified.contains(studentId);

  int get presentCount =>
      visibleStudents.where((s) => isPresent(s.id)).length;

  int get absentCount => visibleStudents.length - presentCount;

  void setPresent(String studentId, bool value) {
    _present[studentId] = value;
    notifyListeners();
  }

  bool get hasUnsavedChanges => !mapEquals(_present, _initial);

  /// Enregistrer sert aussi à valider un appel « tous présents » : le bouton
  /// reste actif tant que l'appel n'a jamais été enregistré.
  bool get canSave {
    final session = selectedSession;
    if (session == null ||
        isSaving ||
        isLoadingSession ||
        visibleStudents.isEmpty) {
      return false;
    }
    return hasUnsavedChanges || !session.attendanceDone;
  }

  Future<bool> save() async {
    final session = selectedSession;
    if (session == null || !canSave) return false;

    error = null;
    isSaving = true;
    notifyListeners();

    try {
      final records = {
        for (final s in visibleStudents) s.id: isPresent(s.id),
      };
      await _service.saveRecords(session.id, records);

      _initial = Map.of(_present);
      // Un étudiant repassé présent n'a plus d'absence, donc plus de justification.
      _justified.removeWhere(isPresent);

      final done = session.copyWith(attendanceDone: true);
      sessions = [for (final s in sessions) s.id == session.id ? done : s];
      selectedSession = done;

      isSaving = false;
      notifyListeners();
      return true;
    } catch (_) {
      error = "L'enregistrement a échoué.";
      isSaving = false;
      notifyListeners();
      return false;
    }
  }
}