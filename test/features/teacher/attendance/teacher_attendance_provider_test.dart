import 'package:flutter_test/flutter_test.dart';

import 'package:university_life/features/teacher/attendance/models/attendance_record_model.dart';
import 'package:university_life/features/teacher/attendance/models/attendance_session_model.dart';
import 'package:university_life/features/teacher/attendance/providers/teacher_attendance_provider.dart';
import 'package:university_life/features/teacher/attendance/services/teacher_attendance_service.dart';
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
        StudentModel(
          id: '3',
          fullName: 'Chaimae Chraibi',
          email: 'chaimae@uiz.ac.ma',
          filiere: 'GI',
          group: 'G2',
        ),
      ];
}

class _FakeAttendance implements TeacherAttendanceService {
  _FakeAttendance(this._sessions, [this._records = const {}]);

  final List<AttendanceSessionModel> _sessions;
  final Map<String, List<AttendanceRecordModel>> _records;
  final List<(String, Map<String, bool>)> saved = [];

  @override
  Future<List<AttendanceSessionModel>> fetchSessions(String moduleId) async =>
      _sessions;

  @override
  Future<List<AttendanceRecordModel>> fetchRecords(String sessionId) async =>
      _records[sessionId] ?? const [];

  @override
  Future<void> saveRecords(
    String sessionId,
    Map<String, bool> records,
  ) async {
    saved.add((sessionId, records));
  }
}

AttendanceSessionModel _session(
  String id,
  DateTime date, {
  bool done = false,
  String group = 'G1',
  String type = 'cours',
}) {
  return AttendanceSessionModel(
    id: id,
    type: type,
    date: date,
    startTime: '08:30',
    endTime: '10:30',
    group: group,
    attendanceDone: done,
  );
}

final _today = DateTime(2026, 12, 5, 9);

Future<TeacherAttendanceProvider> _loaded(
  _FakeAttendance service, {
  DateTime? now,
}) async {
  final provider = TeacherAttendanceProvider(service, _FakeStudents());
  await provider.load('1', now: now ?? _today);
  return provider;
}

void main() {
  group('séance proposée à l\'ouverture', () {
    test('la séance du jour dont l\'appel reste à faire', () async {
      final provider = await _loaded(
        _FakeAttendance([
          _session('1', DateTime(2026, 11, 26)),
          _session('2', DateTime(2026, 12, 5)),
          _session('3', DateTime(2026, 12, 10)),
        ]),
      );

      expect(provider.selectedSession?.id, '2');
    });

    test('sinon la séance passée la plus récente sans appel', () async {
      final provider = await _loaded(
        _FakeAttendance([
          _session('1', DateTime(2026, 11, 26)),
          _session('2', DateTime(2026, 12, 3), done: true),
          _session('3', DateTime(2026, 12, 10)),
        ]),
      );

      expect(provider.selectedSession?.id, '1');
    });

    test('tout est fait : la séance du jour, sinon la dernière passée', () async {
      final provider = await _loaded(
        _FakeAttendance([
          _session('1', DateTime(2026, 12, 3), done: true),
          _session('2', DateTime(2026, 12, 4), done: true),
          _session('3', DateTime(2026, 12, 10), done: true),
        ]),
      );

      expect(provider.selectedSession?.id, '2');
    });

    test('que des séances à venir : la première', () async {
      final provider = await _loaded(
        _FakeAttendance([
          _session('1', DateTime(2026, 12, 10)),
          _session('2', DateTime(2026, 12, 17)),
        ]),
      );

      expect(provider.selectedSession?.id, '1');
    });
  });

  test('seuls les étudiants du groupe de la séance sont affichés', () async {
    final provider = await _loaded(
      _FakeAttendance([
        _session('1', DateTime(2026, 12, 5)),
        _session('2', DateTime(2026, 12, 5), group: 'G2'),
      ]),
    );

    expect(provider.visibleStudents.map((s) => s.id), ['1', '2']);

    await provider.selectSession(provider.sessions.last);
    expect(provider.visibleStudents.map((s) => s.id), ['3']);
  });

  test('compteurs et modifications non enregistrées', () async {
    final provider = await _loaded(
      _FakeAttendance([_session('1', DateTime(2026, 12, 5))]),
    );

    expect(provider.presentCount, 2);
    expect(provider.absentCount, 0);
    expect(provider.hasUnsavedChanges, isFalse);

    provider.setPresent('2', false);
    expect(provider.presentCount, 1);
    expect(provider.absentCount, 1);
    expect(provider.hasUnsavedChanges, isTrue);

    provider.setPresent('2', true);
    expect(provider.hasUnsavedChanges, isFalse);
  });

  test('une absence justifiée est signalée, puis disparaît si l\'étudiant repasse présent', () async {
    final provider = await _loaded(
      _FakeAttendance(
        [_session('1', DateTime(2026, 12, 5), done: true)],
        {
          '1': const [
            AttendanceRecordModel(
              studentId: '2',
              isPresent: false,
              justified: true,
            ),
          ],
        },
      ),
    );

    expect(provider.isPresent('2'), isFalse);
    expect(provider.isJustified('2'), isTrue);
    expect(provider.isJustified('1'), isFalse);

    provider.setPresent('2', true);
    expect(provider.isJustified('2'), isFalse);
  });

  test('enregistrer reste possible tant que l\'appel n\'a jamais été fait', () async {
    final pending = await _loaded(
      _FakeAttendance([_session('1', DateTime(2026, 12, 5))]),
    );
    expect(pending.hasUnsavedChanges, isFalse);
    expect(pending.canSave, isTrue);

    final done = await _loaded(
      _FakeAttendance([_session('1', DateTime(2026, 12, 5), done: true)]),
    );
    expect(done.canSave, isFalse);

    done.setPresent('1', false);
    expect(done.canSave, isTrue);
  });

  test('enregistrer envoie le groupe de la séance et marque l\'appel fait', () async {
    final service = _FakeAttendance([
      _session('1', DateTime(2026, 12, 5)),
    ]);
    final provider = await _loaded(service);

    provider.setPresent('2', false);

    expect(await provider.save(), isTrue);

    expect(service.saved, hasLength(1));
    expect(service.saved.single.$1, '1');
    expect(service.saved.single.$2, {'1': true, '2': false});
    expect(provider.selectedSession?.attendanceDone, isTrue);
    expect(provider.sessions.single.attendanceDone, isTrue);
    expect(provider.hasUnsavedChanges, isFalse);
    expect(provider.canSave, isFalse);
  });

  test('un appel « tous présents » peut être validé sans modification', () async {
    final service = _FakeAttendance([_session('1', DateTime(2026, 12, 5))]);
    final provider = await _loaded(service);

    expect(await provider.save(), isTrue);
    expect(service.saved.single.$2, {'1': true, '2': true});
    expect(provider.selectedSession?.attendanceDone, isTrue);
  });
}