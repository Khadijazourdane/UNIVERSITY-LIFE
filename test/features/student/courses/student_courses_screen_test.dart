import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/courses/screens/student_courses_screen.dart';

class _CoursesClient extends Fake implements SessionHttpClient {
  final paths = <String>[];
  final downloadPaths = <String>[];
  final download = Completer<Uint8List>();

  @override
  Future<Uint8List> downloadPdf(String path) {
    downloadPaths.add(path);
    return download.future;
  }

  @override
  Future<T?> get<T>(String path) async {
    paths.add(path);
    return <dynamic>[
      {
        'title': 'Introduction aux bases de données',
        'module': 'Bases de données',
        'pdfPath': '/api/student/courses/introduction-sql.pdf',
      },
    ] as T;
  }
}

void main() {
  testWidgets('loads and displays the catalogue using the shared client', (
    tester,
  ) async {
    final client = _CoursesClient();
    await tester.pumpWidget(
      Provider<SessionHttpClient>.value(
        value: client,
        child: const MaterialApp(home: StudentCoursesScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(client.paths, ['/api/student/courses']);
    expect(find.text('Introduction aux bases de données'), findsOneWidget);
    expect(find.text('Bases de données'), findsOneWidget);
  });

  testWidgets('downloads using the shared client and handles failure', (
    tester,
  ) async {
    final client = _CoursesClient();
    await tester.pumpWidget(
      Provider<SessionHttpClient>.value(
        value: client,
        child: const MaterialApp(home: StudentCoursesScreen()),
      ),
    );
    await tester.pumpAndSettle();

    final course = find.text('Introduction aux bases de données');
    await tester.tap(course);
    await tester.pump();
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    await tester.tap(course);
    expect(client.downloadPaths, ['/api/student/courses/introduction-sql.pdf']);

    client.download.completeError(Exception('PDF indisponible'));
    await tester.pumpAndSettle();
    expect(find.text('Impossible de télécharger le PDF.'), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsNothing);
    expect(tester.widget<ListTile>(find.byType(ListTile)).onTap, isNotNull);
  });
}
