import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/attestations/screens/student_attestations_screen.dart';

class _AttestationsClient extends Fake implements SessionHttpClient {
  final calls = <String>[];
  final requests = <dynamic>[];

  @override
  Future<Uint8List> downloadPdf(String path) async {
    calls.add('PDF $path');
    throw Exception('Téléchargement indisponible');
  }

  @override
  Future<T?> get<T>(String path) async {
    calls.add('GET $path');
    return requests as T;
  }

  @override
  Future<T?> post<T>(String path, {Object? data}) async {
    calls.add('POST $path');
    final request = {
      'id': 1,
      'type': (data as Map<String, Object?>)['type'],
      'requestedAt': '2026-11-28T10:00:00Z',
      'status': 'pending',
    };
    requests.add(request);
    return request as T;
  }
}

void main() {
  testWidgets('submits a request through the shared client and reloads it', (
    tester,
  ) async {
    final client = _AttestationsClient();
    await tester.pumpWidget(
      Provider<SessionHttpClient>.value(
        value: client,
        child: const MaterialApp(home: StudentAttestationsScreen()),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Aucune demande envoyée.'), findsOneWidget);

    await tester.tap(find.text('Nouvelle demande'));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(DropdownButton<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Attestation de scolarité').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Envoyer'));
    await tester.pumpAndSettle();

    expect(client.calls, [
      'GET /api/student/attestations',
      'POST /api/student/attestations',
      'GET /api/student/attestations',
    ]);
    expect(find.text('Attestation de scolarité'), findsOneWidget);
    expect(find.textContaining('En attente'), findsOneWidget);
    expect(find.byTooltip('Télécharger le PDF'), findsNothing);
  });

  testWidgets('offers download only when the accepted request has a PDF', (
    tester,
  ) async {
    final client = _AttestationsClient();
    for (final (id, status, pdfAvailable) in [
      (1, 'pending', false),
      (2, 'accepted', false),
      (3, 'accepted', true),
    ]) {
      client.requests.add({
        'id': id,
        'type': 'Attestation de scolarité',
        'requestedAt': '2026-11-28T10:00:00Z',
        'status': status,
        'pdfAvailable': pdfAvailable,
      });
    }
    await tester.pumpWidget(
      Provider<SessionHttpClient>.value(
        value: client,
        child: const MaterialApp(home: StudentAttestationsScreen()),
      ),
    );
    await tester.pumpAndSettle();

    final download = find.byTooltip('Télécharger le PDF');
    expect(download, findsOneWidget);
    await tester.tap(download);
    await tester.pumpAndSettle();
    expect(client.calls.last, 'PDF /api/student/attestations/3/pdf');
    expect(
      find.text('Impossible de télécharger l’attestation.'),
      findsOneWidget,
    );
  });
}
