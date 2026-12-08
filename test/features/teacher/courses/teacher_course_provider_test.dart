import 'dart:async';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';

import 'package:university_life/features/teacher/courses/models/course_file_model.dart';
import 'package:university_life/features/teacher/courses/providers/teacher_course_provider.dart';
import 'package:university_life/features/teacher/courses/services/teacher_course_service.dart';

class _FakeService implements TeacherCourseService {
  List<CourseFileModel> courses = [_course('1', 'Introduction'), _course('2', 'Rappels')];
  bool failLink = false;
  bool failDelete = false;
  Completer<void>? deleteGate;
  final List<String> deleted = [];
  int fetchCount = 0;

  @override
  Future<List<CourseFileModel>> fetchCourses(String moduleId) async {
    fetchCount++;
    return courses;
  }

  @override
  Future<void> publish({
    required String assignmentId,
    required String title,
    required String fileName,
    required Uint8List bytes,
  }) async {}

  @override
  Future<Uri> fetchFileLink(String courseId) async {
    if (failLink) throw Exception('hors ligne');
    return Uri.parse(
      'https://api.example.test/api/files/courses/$courseId?exp=1&sig=abc',
    );
  }

  @override
  Future<void> delete(String courseId) async {
    await deleteGate?.future;
    if (failDelete) throw Exception('refusé');
    deleted.add(courseId);
  }
}

CourseFileModel _course(String id, String title) {
  return CourseFileModel(
    id: id,
    moduleId: '1',
    title: title,
    fileName: 'uuid-$id.pdf',
    group: 'G1',
    publishedAt: DateTime(2026, 12, 5),
  );
}

Future<(TeacherCourseProvider, _FakeService)> _loaded() async {
  final service = _FakeService();
  final provider = TeacherCourseProvider(service);
  await provider.load('1');
  return (provider, service);
}

void main() {
  test('charge les cours du module', () async {
    final (provider, _) = await _loaded();

    expect(provider.courses.map((c) => c.title), ['Introduction', 'Rappels']);
    expect(provider.error, isNull);
    expect(provider.isLoading, isFalse);
  });

  test('fileLink renvoie l\'URL signée et libère le cours', () async {
    final (provider, _) = await _loaded();

    final link = await provider.fileLink('1');

    expect(link.toString(), contains('/api/files/courses/1?exp=1&sig=abc'));
    expect(provider.isBusy('1'), isFalse);
    expect(provider.error, isNull);
  });

  test('fileLink en échec : null et message', () async {
    final (provider, service) = await _loaded();
    service.failLink = true;

    expect(await provider.fileLink('1'), isNull);
    expect(provider.error, "Impossible d'ouvrir ce cours.");
    expect(provider.isBusy('1'), isFalse);
  });

  test('supprimer retire le cours de la liste sans recharger', () async {
    final (provider, service) = await _loaded();

    expect(await provider.delete('1'), isTrue);

    expect(service.deleted, ['1']);
    expect(provider.courses.map((c) => c.id), ['2']);
    expect(service.fetchCount, 1);
    expect(provider.isBusy('1'), isFalse);
  });

  test('supprimer en échec : la liste reste intacte et un message est posé', () async {
    final (provider, service) = await _loaded();
    service.failDelete = true;

    expect(await provider.delete('1'), isFalse);

    expect(provider.courses, hasLength(2));
    expect(provider.error, 'Impossible de supprimer le cours.');
    expect(provider.isBusy('1'), isFalse);
  });

  test('un second appui pendant la suppression est ignoré', () async {
    final (provider, service) = await _loaded();
    service.deleteGate = Completer<void>();

    final first = provider.delete('1');
    expect(provider.isBusy('1'), isTrue);
    expect(await provider.delete('1'), isFalse);
    expect(await provider.fileLink('1'), isNull);

    service.deleteGate!.complete();
    expect(await first, isTrue);
    expect(service.deleted, ['1']);
  });

  test('recharger vide d\'abord la liste (pas de cours d\'un autre module)', () async {
    final (provider, service) = await _loaded();
    service.courses = [];

    await provider.load('2');

    expect(provider.courses, isEmpty);
  });
}