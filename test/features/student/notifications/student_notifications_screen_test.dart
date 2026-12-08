import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/notifications/screens/student_notifications_screen.dart';

class _NotificationsClient extends Fake implements SessionHttpClient {
  final replies = <Completer<List<dynamic>>>[];

  @override
  Future<T?> get<T>(String path) async {
    expect(path, '/api/student/notifications');
    final reply = Completer<List<dynamic>>();
    replies.add(reply);
    return (await reply.future) as T;
  }
}

void main() {
  testWidgets(
    'shows loading, lets the student retry, and handles an empty list',
    (tester) async {
      final client = _NotificationsClient();
      await tester.pumpWidget(
        Provider<SessionHttpClient>.value(
          value: client,
          child: const MaterialApp(home: StudentNotificationsScreen()),
        ),
      );

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      client.replies.single.completeError(Exception('Annonces indisponibles'));
      await tester.pumpAndSettle();
      expect(
        find.text('Impossible de charger les notifications.'),
        findsOneWidget,
      );

      await tester.tap(find.text('Réessayer'));
      await tester.pump();
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      client.replies.last.complete([]);
      await tester.pumpAndSettle();
      expect(find.text('Aucune notification.'), findsOneWidget);
    },
  );
}
