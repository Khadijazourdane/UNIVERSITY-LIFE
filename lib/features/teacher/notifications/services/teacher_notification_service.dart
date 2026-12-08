import 'package:university_life/core/network/session_http_client.dart';

import '../../services/teacher_api_helper.dart';
import '../models/teacher_notification_model.dart';

class TeacherNotificationService {
  TeacherNotificationService(this._http);

  final SessionHttpClient _http;
  final TeacherApiHelper _json = const TeacherApiHelper();

  Future<List<TeacherNotificationModel>> fetchNotifications() async {
    final data = await _http.get<dynamic>('/api/teacher/notifications');

    return _json.list(data).map((row) {
      final item = Map<String, dynamic>.from(row as Map);

      return TeacherNotificationModel(
        id: item['id_notification'].toString(),
        title: item['titre'].toString(),
        body: item['message'].toString(),
        date: DateTime.parse(item['date_envoi'].toString()),
        isRead: item['lue'] == true,
      );
    }).toList();
  }

  Future<void> markAsRead(String id) async {
    await _http.post<dynamic>('/api/teacher/notifications/$id/read');
  }
}