import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/admin/dashboard/screens/admin_dashboard_screen.dart';
import 'package:university_life/shared/widgets/app_card.dart';

const _counts = {
  'students': 41,
  'teachers': 7,
  'filieres': 3,
  'groups': 9,
  'modules': 15,
  'pendingAttestations': 0,
};

class _AdminSessionClient extends Fake implements SessionHttpClient {
  _AdminSessionClient(this.dashboardResponses);

  final List<Future<Map<String, dynamic>> Function()> dashboardResponses;
  final requestedPaths = <String>[];
  int _nextResponse = 0;

  @override
  Future<T?> get<T>(String path) async {
    requestedPaths.add(path);
    return switch (path) {
      '/api/admin/dashboard' =>
        await dashboardResponses[_nextResponse++]() as T,
      '/api/admin/groupes' => <dynamic>[
        {'id': 1, 'name': 'ADIA Alpha', 'filiereName': 'ADIA'},
      ] as T,
      _ => throw StateError('Route inattendue : $path'),
    };
  }
}

Future<void> _open(WidgetTester tester, _AdminSessionClient client) {
  return tester.pumpWidget(
    Provider<SessionHttpClient>.value(
      value: client,
      child: const MaterialApp(home: AdminDashboardScreen()),
    ),
  );
}

Finder _card(String label) {
  return find.ancestor(of: find.text(label), matching: find.byType(AppCard));
}

void main() {
  testWidgets('charge, affiche les six compteurs et les actualise', (
    tester,
  ) async {
    final first = Completer<Map<String, dynamic>>();
    final next = Completer<Map<String, dynamic>>();
    final client = _AdminSessionClient([() => first.future, () => next.future]);

    await _open(tester, client);
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(find.byType(AppCard), findsNothing);
    first.complete(_counts);
    await tester.pumpAndSettle();

    const expected = {
      'Étudiants': '41',
      'Professeurs': '7',
      'Filières': '3',
      'Groupes': '9',
      'Modules': '15',
      'Attestations en attente': '0',
    };
    for (final entry in expected.entries) {
      expect(
        find.descendant(of: _card(entry.key), matching: find.text(entry.value)),
        findsOneWidget,
      );
    }

    await tester.tap(find.byTooltip('Actualiser les compteurs'));
    await tester.pump();
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    next.complete({..._counts, 'students': 42});
    await tester.pumpAndSettle();
    expect(find.text('41'), findsNothing);
    expect(
      find.descendant(of: _card('Étudiants'), matching: find.text('42')),
      findsOneWidget,
    );
    expect(client.requestedPaths, [
      '/api/admin/dashboard',
      '/api/admin/dashboard',
    ]);
  });

  testWidgets(
    'affiche une erreur sans valeur fictive puis permet de réessayer',
    (tester) async {
      final client = _AdminSessionClient([
        () async => throw StateError('Réseau indisponible'),
        () async => {..._counts, 'students': '41'},
        () async => _counts,
      ]);

      await _open(tester, client);
      await tester.pumpAndSettle();
      for (var attempt = 0; attempt < 2; attempt++) {
        expect(
          find.text('Impossible de charger les compteurs.'),
          findsOneWidget,
        );
        expect(find.byType(AppCard), findsNothing);
        await tester.tap(find.byTooltip('Actualiser les compteurs'));
        await tester.pumpAndSettle();
      }
      expect(_card('Étudiants'), findsOneWidget);
      expect(find.text('Impossible de charger les compteurs.'), findsNothing);
    },
  );

  testWidgets('ouvre les groupes depuis le tableau de bord administrateur', (
    tester,
  ) async {
    final client = _AdminSessionClient([() async => _counts]);
    await _open(tester, client);
    await tester.pumpAndSettle();

    expect(find.text('Espace administrateur'), findsOneWidget);
    final groups = find.widgetWithText(ListTile, 'Groupes');
    await tester.scrollUntilVisible(
      groups,
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(groups);
    await tester.pumpAndSettle();
    await tester.tap(groups);
    await tester.pumpAndSettle();

    expect(client.requestedPaths, [
      '/api/admin/dashboard',
      '/api/admin/groupes',
    ]);
    expect(find.text('ADIA Alpha'), findsOneWidget);
    expect(find.text('ADIA'), findsOneWidget);
  });
}
