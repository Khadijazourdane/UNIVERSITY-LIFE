import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/absences/screens/absences_screen.dart';

class _AbsencesClient extends Fake implements SessionHttpClient {
  final paths = <String>[];

  @override
  Future<T?> get<T>(String path) async {
    paths.add(path);
    if (paths.length == 1) throw Exception('API indisponible');
    return <dynamic>[
      {'module': 'Réseaux', 'date': '2026-11-12', 'isJustified': true},
      {'module': 'Algorithmique', 'date': '2026-11-05', 'isJustified': false},
    ] as T;
  }
}

void main() {
  testWidgets('uses the shared client and displays absences after retry', (
    tester,
  ) async {
    final client = _AbsencesClient();
    await tester.pumpWidget(
      Provider<SessionHttpClient>.value(
        value: client,
        child: const MaterialApp(home: AbsencesScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Impossible de charger les absences.'), findsOneWidget);
    await tester.tap(find.text('Réessayer'));
    await tester.pumpAndSettle();

    expect(client.paths, ['/api/student/absences', '/api/student/absences']);
    expect(find.text('2 absences'), findsOneWidget);
    expect(find.text('Réseaux'), findsOneWidget);
    expect(find.text('12/11/2026\nJustifiée'), findsOneWidget);
    expect(find.text('05/11/2026\nNon justifiée'), findsOneWidget);
  });
}
