import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/notifications/models/student_notification.dart';

class StudentNotificationsService {
  StudentNotificationsService(this._client);

  final SessionHttpClient _client;

  Future<List<StudentNotification>> fetchNotifications() async {
    final items = await _client.get<List<dynamic>>(
      '/api/student/notifications',
    );
    if (items == null) {
      throw const FormatException('Liste des notifications manquante.');
    }

    return [
      for (final item in items)
        StudentNotification.fromJson(item as Map<String, dynamic>),
    ]..sort((first, second) => second.sentAt.compareTo(first.sentAt));
  }
}
