import 'package:flutter_test/flutter_test.dart';

import 'package:university_life/features/teacher/grades/models/grade_entry_model.dart';
import 'package:university_life/features/teacher/grades/providers/teacher_grade_provider.dart';
import 'package:university_life/features/teacher/grades/services/teacher_grade_service.dart';
import 'package:university_life/features/teacher/students/models/student_model.dart';
import 'package:university_life/features/teacher/students/services/teacher_student_service.dart';

class _FakeStudents implements TeacherStudentService {
  @override
  Future<List<StudentModel>> fetchStudents(String moduleId) async => const [
        StudentModel(
          id: '1',
          fullName: 'Amal Alaoui',
          email: 'amal@uiz.ac.ma',
          filiere: 'GI',
          group: 'G1',
        ),
        StudentModel(
          id: '2',
          fullName: 'Bilal Benani',
          email: 'bilal@uiz.ac.ma',
          filiere: 'GI',
          group: 'G1',
        ),
      ];
}

class _FakeGrades implements TeacherGradeService {
  _FakeGrades(this._grades);

  final List<GradeEntryModel> _grades;
  final List<List<GradeChange>> saved = [];
  final List<String> published = [];

  @override
  Future<List<GradeEntryModel>> fetchGrades(String moduleId) async => _grades;

  @override
  Future<void> saveGrades(String moduleId, List<GradeChange> changes) async {
    saved.add(changes);
  }

  @override
  Future<void> publishGrades(String moduleId, String type) async {
    published.add(type);
  }
}

// Amal : DS 12 publié, TP 10 en brouillon. Bilal : DS 14 publié.
final _initialGrades = [
  const GradeEntryModel(
    studentId: '1',
    type: 'ds',
    value: 12,
    published: true,
  ),
  const GradeEntryModel(studentId: '1', type: 'tp', value: 10),
  const GradeEntryModel(
    studentId: '2',
    type: 'ds',
    value: 14,
    published: true,
  ),
];

Future<(TeacherGradeProvider, _FakeGrades)> _loaded() async {
  final grades = _FakeGrades(_initialGrades);
  final provider = TeacherGradeProvider(grades, _FakeStudents());
  await provider.load('1', 20);
  return (provider, grades);
}

void main() {
  test('les notes sont séparées par type d\'évaluation', () async {
    final (provider, _) = await _loaded();

    expect(provider.initialText('1'), '12');
    expect(provider.statusFor('1'), GradeStatus.published);

    provider.selectType('tp');
    expect(provider.initialText('1'), '10');
    expect(provider.statusFor('1'), GradeStatus.draft);
    expect(provider.statusFor('2'), GradeStatus.empty);
  });

  test('modifier une note publiée la repasse en brouillon', () async {
    final (provider, grades) = await _loaded();

    provider.setInput('1', '13');
    expect(provider.statusFor('1'), GradeStatus.draft);
    expect(provider.hasUnsavedChanges, isTrue);

    expect(await provider.save('1'), isTrue);

    expect(grades.saved, hasLength(1));
    expect(grades.saved.single, hasLength(1));
    expect(grades.saved.single.single.studentId, '1');
    expect(grades.saved.single.single.type, 'ds');
    expect(grades.saved.single.single.value, 13);
    expect(provider.statusFor('1'), GradeStatus.draft);
    expect(provider.hasUnsavedChanges, isFalse);
    expect(grades.published, isEmpty);
  });

  test('une note publiée ne peut pas être effacée', () async {
    final (provider, grades) = await _loaded();

    provider.setInput('1', '');

    expect(provider.errorFor('1'), isNotNull);
    expect(provider.hasErrors, isTrue);
    expect(await provider.save('1'), isFalse);
    expect(grades.saved, isEmpty);
  });

  test('effacer un brouillon envoie value null', () async {
    final (provider, grades) = await _loaded();

    provider
      ..selectType('tp')
      ..setInput('1', '');

    expect(provider.errorFor('1'), isNull);
    expect(await provider.save('1'), isTrue);
    expect(grades.saved.single.single.type, 'tp');
    expect(grades.saved.single.single.value, isNull);
    expect(provider.statusFor('1'), GradeStatus.empty);
  });

  test('publier enregistre d\'abord puis publie le type affiché', () async {
    final (provider, grades) = await _loaded();

    provider.setInput('2', '15');
    provider.setInput('1', '12');
    expect(provider.pendingPublishCount, 1);

    expect(await provider.publish('1'), isTrue);

    expect(grades.saved.single.single.value, 15);
    expect(grades.published, ['ds']);
    expect(provider.statusFor('2'), GradeStatus.published);
    expect(provider.pendingPublishCount, 0);
  });

  test('rien à publier : refus sans appel au serveur', () async {
    final (provider, grades) = await _loaded();

    expect(provider.pendingPublishCount, 0);
    expect(await provider.publish('1'), isFalse);
    expect(provider.error, contains('Aucune note à publier'));
    expect(grades.published, isEmpty);
  });

  test('une valeur hors barème bloque l\'enregistrement', () async {
    final (provider, grades) = await _loaded();

    provider.setInput('1', '25');

    expect(provider.errorFor('1'), 'Entre 0 et 20.');
    expect(provider.typesWithErrors, ['ds']);
    expect(await provider.save('1'), isFalse);
    expect(grades.saved, isEmpty);

    provider.setInput('1', '12,5');
    expect(provider.errorFor('1'), isNull);
  });
}