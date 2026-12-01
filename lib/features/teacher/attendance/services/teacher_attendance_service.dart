import '../models/attendance_record_model.dart';
import '../models/attendance_session_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherAttendanceService {
  final TeacherApiHelper _api = TeacherApiHelper();

  Future<List<AttendanceSessionModel>> fetchSessions(
    String moduleId,
  ) async {
    final response = await _api.client.dio.get(
      '/api/teacher/modules/$moduleId/sessions',
    );

    final rows = _api.list(response.data);

    return rows.map((row) {
      final item = Map<String, dynamic>.from(row);

      return AttendanceSessionModel(
        id: item['id_seance'].toString(),
        label: item['type']?.toString() ?? 'Séance',
        date: DateTime.parse(item['date_seance'].toString()),
        group: item['groupe'].toString(),
      );
    }).toList();
  }

  Future<List<AttendanceRecordModel>> fetchRecords(
    String sessionId,
  ) async {
    final response = await _api.client.dio.get(
      '/api/teacher/sessions/$sessionId/attendance',
    );

    return _api.list(response.data).map((row) {
      final item = Map<String, dynamic>.from(row);

      return AttendanceRecordModel(
        studentId: item['id_etudiant'].toString(),
        isPresent: item['isPresent'] as bool,
      );
    }).toList();
  }

  Future<void> saveRecords(
    String sessionId,
    Map<String, bool> records,
  ) async {
    await _api.client.dio.post(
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