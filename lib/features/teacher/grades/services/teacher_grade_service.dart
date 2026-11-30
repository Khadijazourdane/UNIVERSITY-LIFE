import '../models/grade_entry_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherGradeService {
  final TeacherApiHelper _api = TeacherApiHelper();

  Future<List<GradeEntryModel>> fetchGrades(String moduleId) async {
    final response = await _api.client.dio.get(
      '/api/teacher/modules/$moduleId/grades',
    );

    return _api.list(response.data).map((row) {
      final item = Map<String, dynamic>.from(row);

      return GradeEntryModel(
        studentId: item['id_etudiant'].toString(),
        value: double.parse(item['valeur'].toString()),
        published: item['publiee'] == true,
      );
    }).toList();
  }

  /// Rend les notes du module visibles pour les étudiants.
  Future<void> publishGrades(String moduleId) async {
    await _api.client.dio.post(
      '/api/teacher/modules/$moduleId/grades/publish',
    );
  }

  Future<void> saveGrades(
    String moduleId,
    Map<String, double> grades,
  ) async {
    await _api.client.dio.post(
      '/api/teacher/modules/$moduleId/grades',
      data: {
        'grades': grades.entries.map((entry) => {
          'studentId': int.parse(entry.key),
          'type': 'ds',
          'value': entry.value,
        }).toList(),
      },
    );
  }
}