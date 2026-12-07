import 'package:university_life/core/network/session_http_client.dart';

import '../../services/teacher_api_helper.dart';
import '../models/timetable_slot_model.dart';

class TeacherTimetableService {
  TeacherTimetableService(this._http);

  final SessionHttpClient _http;
  final TeacherApiHelper _json = const TeacherApiHelper();

  static const _weekdays = {
    'lundi': 1,
    'mardi': 2,
    'mercredi': 3,
    'jeudi': 4,
    'vendredi': 5,
    'samedi': 6,
  };

  Future<List<TimetableSlot>> fetchTimetable() async {
    final data = await _http.get<dynamic>('/api/teacher/timetable');

    return _json.list(data).map((row) {
      final item = Map<String, dynamic>.from(row as Map);
      final weekday = _weekdays[item['jour'].toString()];

      if (weekday == null) {
        throw FormatException('Jour inconnu : ${item['jour']}');
      }

      return TimetableSlot(
        id: item['id_emploi'].toString(),
        weekday: weekday,
        startTime: item['heure_debut'].toString(),
        endTime: item['heure_fin'].toString(),
        moduleName: item['module'].toString(),
        moduleCode: item['code'].toString(),
        group: item['groupe'].toString(),
        room: item['salle'].toString(),
      );
    }).toList();
  }
}