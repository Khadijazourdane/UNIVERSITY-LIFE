import 'package:university_life/core/network/session_http_client.dart';
import '../models/grade_entry_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherGradeService {
  TeacherGradeService(this._http);

  final SessionHttpClient _http;
  final TeacherApiHelper _json = const TeacherApiHelper();

  Future<List<GradeEntryModel>> fetchGrades(String moduleId) async {
    final data = await _http.get<dynamic>('/api/teacher/modules/$moduleId/grades');

    return _json.list(data).map((row) {
      final item = Map<String, dynamic>.from(row);

      return GradeEntryModel(
        studentId: item['id_etudiant'].toString(),
        type: item['type_evaluation'].toString(),
        value: double.parse(item['valeur'].toString()),
        published: item['publiee'] == true,
      );
    }).toList();
  }

  /// Rend visibles pour les étudiants les brouillons d'un type d'évaluation.
  Future<void> publishGrades(String moduleId, String type) async {
    await _http.post<dynamic>(
      '/api/teacher/modules/$moduleId/grades/publish',
      data: {'type': type},
    );
  }

  /// Enregistre des brouillons ; `value: null` efface un brouillon.
  Future<void> saveGrades(
    String moduleId,
    List<GradeChange> changes,
  ) async {
    await _http.post<dynamic>(
      '/api/teacher/modules/$moduleId/grades',
      data: {
        'grades': changes.map((change) => {
          'studentId': int.parse(change.studentId),
          'type': change.type,
          'value': change.value,
        }).toList(),
      },
    );
  }
}