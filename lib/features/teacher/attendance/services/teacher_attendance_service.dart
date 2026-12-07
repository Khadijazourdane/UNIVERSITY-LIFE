import 'package:university_life/core/network/session_http_client.dart';
import '../models/attendance_record_model.dart';
import '../models/attendance_session_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherAttendanceService {
  TeacherAttendanceService(this._http);

  final SessionHttpClient _http;
  final TeacherApiHelper _json = const TeacherApiHelper();

  Future<List<AttendanceSessionModel>> fetchSessions(
    String moduleId,
  ) async {
    final data = await _http.get<dynamic>('/api/teacher/modules/$moduleId/sessions');

    final rows = _json.list(data);

    return rows.map((row) {
      final item = Map<String, dynamic>.from(row);

      return AttendanceSessionModel(
        id: item['id_seance'].toString(),
        type: item['type']?.toString() ?? 'cours',
        date: DateTime.parse(item['date_seance'].toString()),
        startTime: item['heure_debut'].toString(),
        endTime: item['heure_fin'].toString(),
        group: item['groupe'].toString(),
        attendanceDone: item['appel_fait'] == true,
      );
    }).toList();
  }

  Future<List<AttendanceRecordModel>> fetchRecords(
    String sessionId,
  ) async {
    final data = await _http.get<dynamic>('/api/teacher/sessions/$sessionId/attendance');

    return _json.list(data).map((row) {
      final item = Map<String, dynamic>.from(row);

      return AttendanceRecordModel(
        studentId: item['id_etudiant'].toString(),
        isPresent: item['isPresent'] as bool,
        justified: item['justifiee'] == true,
      );
    }).toList();
  }

  Future<void> saveRecords(
    String sessionId,
    Map<String, bool> records,
  ) async {
    await _http.post<dynamic>(
      '/api/teacher/sessions/$sessionId/attendance',
      data: {
        'records': records.entries.map((entry) {
          return {
            'studentId': int.parse(entry.key),
            'isPresent': entry.value,
          };
        }).toList(),
      },
    );
  }
}