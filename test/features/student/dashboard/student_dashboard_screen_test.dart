import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/dashboard/screens/student_dashboard_screen.dart';

class _DashboardClient extends Fake implements SessionHttpClient {
  var gradesAvailable = false;

  @override
  Future<T?> get<T>(String path) async {
    final items = switch (path) {
      '/api/student/timetable' => <dynamic>[
        {
          'course': 'Algorithmique',
          'day': 'Lundi',
          'startTime': '09 h 00',
          'endTime': '10 h 30',
          'room': 'Salle A04',
        },
      ],
      '/api/student/grades' when gradesAvailable => <dynamic>[
        {'module': 'Algorithmique', 'score': 17},
      ],
      '/api/student/absences' => <dynamic>[],
      '/api/student/notifications' => <dynamic>[
        {
          'id': 1,
          'title': 'Annonce ancienne',
          'message': 'Information précédente.',
          'sentAt': '2026-12-01T09:00:00Z',
        },
        {
          'id': 3,
          'title': 'Changement de salle',
          'message': 'Le cours aura lieu en salle B12.',
          'sentAt': '2026-12-03T09:00:00Z',
        },
        {
          'id': 2,
          'title': 'Annonce intermédiaire',
          'message': 'Une autre information.',
          'sentAt': '2026-12-02T09:00:00Z',
        },
      ],
      _ => throw StateError('API indisponible'),
    };
    return items as T;
  }
}

void main() {
  testWidgets('shows independent summaries and refreshes them', (tester) async {
    await tester.binding.setSurfaceSize(const Size(800, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final client = _DashboardClient();
    await tester.pumpWidget(
      Provider<SessionHttpClient>.value(
        value: client,
        child: const MaterialApp(home: StudentDashboardScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Bonjour !'), findsOneWidget);
    expect(
      find.text('Algorithmique · Lundi, 09 h 00 · Salle A04'),
      findsOneWidget,
    );
    final notes = find.widgetWithText(ListTile, 'Notes');
    await tester.ensureVisible(notes);
    expect(find.text('Données indisponibles.'), findsOneWidget);
    final absences = find.widgetWithText(ListTile, 'Absences');
    await tester.ensureVisible(absences);
    expect(find.text('Aucune absence.'), findsOneWidget);

    client.gradesAvailable = true;
    await tester.tap(find.byTooltip('Actualiser le tableau de bord'));
    await tester.pumpAndSettle();
    expect(find.text('Moyenne générale · 17,0 / 20'), findsOneWidget);

    expect(find.text('Annonces'), findsOneWidget);
    expect(find.text('Changement de salle'), findsOneWidget);
    expect(find.text('Annonce intermédiaire'), findsOneWidget);
    expect(find.text('Annonce ancienne'), findsNothing);

    await tester.tap(find.text('Voir toutes les notifications'));
    await tester.pumpAndSettle();
    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Annonce ancienne'), findsOneWidget);
  });
}
