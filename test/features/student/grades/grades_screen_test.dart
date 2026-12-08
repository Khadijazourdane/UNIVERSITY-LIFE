import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/grades/screens/grades_screen.dart';

class _NotesClient extends Fake implements SessionHttpClient {
  final paths = <String>[];
  final replies = <Completer<List<dynamic>>>[];

  @override
  Future<T?> get<T>(String path) async {
    paths.add(path);
    final reply = Completer<List<dynamic>>();
    replies.add(reply);
    return (await reply.future) as T;
  }
}

Future<void> _openScreen(WidgetTester tester, _NotesClient client) {
  return tester.pumpWidget(
    Provider<SessionHttpClient>.value(
      value: client,
      child: const MaterialApp(home: GradesScreen()),
    ),
  );
}

void main() {
  testWidgets('loads notes using the shared client and displays the average', (
    tester,
  ) async {
    final client = _NotesClient();
    await _openScreen(tester, client);

    expect(client.paths, ['/api/student/grades']);
    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    client.replies.single.complete([
      {'module': 'Algorithmique', 'score': 16},
      {'module': 'Réseaux', 'score': 12},
    ]);
    await tester.pumpAndSettle();

    expect(find.text('Algorithmique'), findsOneWidget);
    expect(find.text('Réseaux'), findsOneWidget);
    expect(find.text('Moyenne générale · 14,0 / 20'), findsOneWidget);
  });

  testWidgets('can retry a failed load and displays an empty list', (
    tester,
  ) async {
    final client = _NotesClient();
    await _openScreen(tester, client);

    client.replies.single.completeError(Exception('API indisponible'));
    await tester.pumpAndSettle();
    expect(find.text('Impossible de charger les notes.'), findsOneWidget);

    await tester.tap(find.text('Réessayer'));
    await tester.pump();
    expect(client.paths, ['/api/student/grades', '/api/student/grades']);
    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    client.replies.last.complete([]);
    await tester.pumpAndSettle();
    expect(find.text('Aucune note disponible.'), findsOneWidget);
  });
}
