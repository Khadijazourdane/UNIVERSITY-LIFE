import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/timetable/screens/timetable_screen.dart';

class _TimetableClient extends Fake implements SessionHttpClient {
  _TimetableClient(this.sessions);

  final List<dynamic> sessions;
  final paths = <String>[];

  @override
  Future<T?> get<T>(String path) async {
    paths.add(path);
    return sessions as T;
  }
}

void main() {
  testWidgets('loads through the shared client and switches day and week', (
    tester,
  ) async {
    const days = [
      'Lundi',
      'Mardi',
      'Mercredi',
      'Jeudi',
      'Vendredi',
      'Samedi',
      'Dimanche',
    ];
    final todayIndex = DateTime.now().weekday - DateTime.monday;
    final client = _TimetableClient([
      {
        'course': 'Algorithmique',
        'day': days[todayIndex],
        'startTime': '09 h 00',
        'endTime': '10 h 30',
        'room': 'Salle A04',
      },
      {
        'course': 'Réseaux',
        'day': days[(todayIndex + 1) % days.length],
        'startTime': '14 h 00',
        'endTime': '15 h 30',
        'room': 'Salle B12',
      },
    ]);
    await tester.pumpWidget(
      Provider<SessionHttpClient>.value(
        value: client,
        child: const MaterialApp(home: TimetableScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(client.paths, ['/api/student/timetable']);
    expect(find.text('Algorithmique'), findsOneWidget);
    expect(find.text('Réseaux'), findsNothing);

    await tester.tap(find.text('Semaine'));
    await tester.pumpAndSettle();
    expect(find.text('Algorithmique'), findsOneWidget);
    expect(find.text('Réseaux'), findsOneWidget);

    await tester.tap(find.text('Jour'));
    await tester.pumpAndSettle();
    expect(find.text('Algorithmique'), findsOneWidget);
    expect(find.text('Réseaux'), findsNothing);
    expect(client.paths, hasLength(1));
  });
}
