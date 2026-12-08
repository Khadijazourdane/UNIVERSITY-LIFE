import 'package:flutter/foundation.dart';

import '../../students/models/student_model.dart';
import '../../students/services/teacher_student_service.dart';
import '../models/grade_entry_model.dart';
import '../services/teacher_grade_service.dart';

/// État d'une note à l'écran. Toujours affiché en texte, jamais par la
/// seule couleur.
enum GradeStatus { empty, draft, published }

/// Saisie, brouillon et publication des notes d'un module.
///
/// Une note existe pour chaque (étudiant, type d'évaluation). Enregistrer ne
/// diffuse jamais : seule la publication rend les notes visibles aux
/// étudiants, et modifier une note publiée la repasse en brouillon.
class TeacherGradeProvider extends ChangeNotifier {
  TeacherGradeProvider(this._gradeService, this._studentService);

  static const gradeTypes = ['ds', 'tp', 'examen'];

  static String typeLabel(String type) => switch (type) {
        'ds' => 'DS',
        'tp' => 'TP',
        _ => 'Examen',
      };

  final TeacherGradeService _gradeService;
  final TeacherStudentService _studentService;

  List<StudentModel> students = [];
  String selectedType = 'ds';
  double scale = 20;
  bool isLoading = false;
  bool isSaving = false;
  bool isPublishing = false;
  String? error;

  // type -> étudiant -> texte saisi
  final Map<String, Map<String, String>> _inputs = {
    for (final type in gradeTypes) type: <String, String>{},
  };

  // type -> étudiant -> valeur déjà enregistrée sur le serveur
  final Map<String, Map<String, double>> _saved = {
    for (final type in gradeTypes) type: <String, double>{},
  };

  // type -> étudiants dont la note enregistrée est publiée
  final Map<String, Set<String>> _published = {
    for (final type in gradeTypes) type: <String>{},
  };

  Future<void> load(String moduleId, double gradeScale) async {
    scale = gradeScale;
    isLoading = true;
    error = null;
    notifyListeners();

    try {
      students = await _studentService.fetchStudents(moduleId);
      final grades = await _gradeService.fetchGrades(moduleId);

      for (final type in gradeTypes) {
        _inputs[type]!.clear();
        _saved[type]!.clear();
        _published[type]!.clear();
      }

      for (final grade in grades) {
        if (!_saved.containsKey(grade.type)) continue;

        _saved[grade.type]![grade.studentId] = grade.value;
        _inputs[grade.type]![grade.studentId] = _format(grade.value);
        if (grade.published) _published[grade.type]!.add(grade.studentId);
      }
    } catch (_) {
      error = 'Impossible de charger les notes.';
    }

    isLoading = false;
    notifyListeners();
  }

  void selectType(String type) {
    if (!gradeTypes.contains(type) || type == selectedType) return;
    selectedType = type;
    notifyListeners();
  }

  String initialText(String studentId) =>
      _inputs[selectedType]![studentId] ?? '';

  void setInput(String studentId, String text) {
    _inputs[selectedType]![studentId] = text;
    notifyListeners();
  }

  String _format(double value) =>
      value.toString().replaceFirst(RegExp(r'\.0$'), '');

  double? _parse(String text) =>
      double.tryParse(text.trim().replaceAll(',', '.'));

  double? _valueOf(String type, String studentId) =>
      _parse(_inputs[type]![studentId] ?? '');

  /// Note publiée dont la valeur n'a pas été touchée.
  bool _isUnchangedPublished(String type, String studentId) =>
      _published[type]!.contains(studentId) &&
      _valueOf(type, studentId) == _saved[type]![studentId];

  GradeStatus statusFor(String studentId) {
    final text = (_inputs[selectedType]![studentId] ?? '').trim();

    if (text.isEmpty) {
      return _published[selectedType]!.contains(studentId)
          ? GradeStatus.published
          : GradeStatus.empty;
    }

    return _isUnchangedPublished(selectedType, studentId)
        ? GradeStatus.published
        : GradeStatus.draft;
  }

  /// Règle : 0 ≤ note ≤ barème. Champ vide = note non saisie (pas zéro),
  /// mais une note déjà publiée ne peut pas être effacée.
  String? _errorFor(String type, String studentId) {
    final text = (_inputs[type]![studentId] ?? '').trim();

    if (text.isEmpty) {
      return _published[type]!.contains(studentId)
          ? 'Une note publiée ne peut pas être effacée.'
          : null;
    }

    final value = _parse(text);
    if (value == null) return 'Note invalide.';
    if (value < 0 || value > scale) {
      return 'Entre 0 et ${scale.toStringAsFixed(0)}.';
    }
    return null;
  }

  String? errorFor(String studentId) => _errorFor(selectedType, studentId);

  /// Types d'évaluation contenant au moins une saisie invalide.
  List<String> get typesWithErrors => [
        for (final type in gradeTypes)
          if (students.any((s) => _errorFor(type, s.id) != null)) type,
      ];

  bool get hasErrors => typesWithErrors.isNotEmpty;

  List<GradeChange> get _changes {
    final changes = <GradeChange>[];

    for (final type in gradeTypes) {
      for (final student in students) {
        final text = (_inputs[type]![student.id] ?? '').trim();
        final saved = _saved[type]![student.id];

        if (text.isEmpty) {
          if (saved != null) {
            changes.add(
              GradeChange(studentId: student.id, type: type, value: null),
            );
          }
          continue;
        }

        final value = _parse(text);
        if (value != null && value != saved) {
          changes.add(
            GradeChange(studentId: student.id, type: type, value: value),
          );
        }
      }
    }

    return changes;
  }

  /// Saisies pas encore enregistrées (tous types confondus).
  bool get hasUnsavedChanges => _changes.isNotEmpty;

  /// Notes du type affiché qui seront diffusées à la publication.
  int get pendingPublishCount => students.where((student) {
        final value = _valueOf(selectedType, student.id);
        return value != null &&
            !_isUnchangedPublished(selectedType, student.id);
      }).length;

  /// Enregistre les brouillons modifiés, sans les diffuser.
  Future<bool> save(String moduleId) async {
    if (hasErrors) return false;

    final changes = _changes;
    if (changes.isEmpty) return true;

    error = null;
    isSaving = true;
    notifyListeners();

    try {
      await _gradeService.saveGrades(moduleId, changes);

      for (final change in changes) {
        _published[change.type]!.remove(change.studentId);

        if (change.value == null) {
          _saved[change.type]!.remove(change.studentId);
        } else {
          _saved[change.type]![change.studentId] = change.value!;
        }
      }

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

  /// Enregistre puis publie les notes du type affiché.
  Future<bool> publish(String moduleId) async {
    if (hasErrors) return false;

    if (pendingPublishCount == 0) {
      error = 'Aucune note à publier pour ${typeLabel(selectedType)}.';
      notifyListeners();
      return false;
    }

    if (!await save(moduleId)) return false;

    final type = selectedType;
    isPublishing = true;
    notifyListeners();

    try {
      await _gradeService.publishGrades(moduleId, type);
      _published[type]!.addAll(_saved[type]!.keys);
      isPublishing = false;
      notifyListeners();
      return true;
    } catch (_) {
      error = 'La publication a échoué.';
      isPublishing = false;
      notifyListeners();
      return false;
    }
  }
}