import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/timetable/models/session_model.dart';

class TimetableService {
  TimetableService(this._client);

  final SessionHttpClient _client;

  Future<List<Session>> fetchSessions() async {
    final items = await _client.get<List<dynamic>>('/api/student/timetable');

    if (items == null) {
      throw const FormatException('Liste des séances manquante.');
    }

    return [
      for (final item in items)
        Session(
          course: item['course'] as String,
          day: item['day'] as String,
          startTime: item['startTime'] as String,
          endTime: item['endTime'] as String,
          room: item['room'] as String,
        ),
    ];
  }
}
