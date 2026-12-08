import 'package:flutter_test/flutter_test.dart';

import 'package:university_life/features/teacher/notifications/models/teacher_notification_model.dart';
import 'package:university_life/features/teacher/notifications/providers/teacher_notification_provider.dart';
import 'package:university_life/features/teacher/notifications/services/teacher_notification_service.dart';

class _FakeNotifications implements TeacherNotificationService {
  _FakeNotifications({this.failFetch = false, this.failRead = false});

  final bool failFetch;
  final bool failRead;
  final List<String> read = [];
  int fetches = 0;

  @override
  Future<List<TeacherNotificationModel>> fetchNotifications() async {
    fetches++;
    if (failFetch) throw Exception('réseau');
    return [
      TeacherNotificationModel(
        id: '1',
        title: 'Groupe',
        body: 'G2 affecté',
        date: DateTime(2026, 11, 20),
      ),
      TeacherNotificationModel(
        id: '2',
        title: 'Horaire',
        body: 'Séance déplacée',
        date: DateTime(2026, 11, 18),
        isRead: true,
      ),
    ];
  }

  @override
  Future<void> markAsRead(String id) async {
    if (failRead) throw Exception('réseau');
    read.add(id);
  }
}

void main() {
  test('charge les notifications et compte les non lues', () async {
    final provider = TeacherNotificationProvider(_FakeNotifications());

    await provider.load();

    expect(provider.notifications, hasLength(2));
    expect(provider.unreadCount, 1);
    expect(provider.error, isNull);
  });

  test('expose une erreur si le chargement échoue', () async {
    final provider = TeacherNotificationProvider(
      _FakeNotifications(failFetch: true),
    );

    await provider.load();

    expect(provider.error, isNotNull);
    expect(provider.isLoading, isFalse);
  });

  test('marque comme lue sans recharger la liste', () async {
    final service = _FakeNotifications();
    final provider = TeacherNotificationProvider(service);
    await provider.load();

    await provider.markAsRead('1');

    expect(service.read, ['1']);
    expect(service.fetches, 1);
    expect(provider.unreadCount, 0);
  });

  test('resynchronise la liste si le marquage échoue', () async {
    final service = _FakeNotifications(failRead: true);
    final provider = TeacherNotificationProvider(service);
    await provider.load();

    await provider.markAsRead('1');

    expect(service.fetches, 2);
    expect(provider.unreadCount, 1);
  });
}