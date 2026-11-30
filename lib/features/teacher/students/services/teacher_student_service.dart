
import '../models/student_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherStudentService {
  final TeacherApiHelper _api = TeacherApiHelper();

  Future<List<StudentModel>> fetchStudents(String moduleId) async {
    final response = await _api.client.dio.get(
      '/api/teacher/modules/$moduleId/students',
    );

    return _api.list(response.data).map((row) {
      final item = Map<String, dynamic>.from(row);

      return StudentModel(
        id: item['id_etudiant'].toString(),
        fullName: '${item['prenom']} ${item['nom']}',
        email: item['email'] as String,
        filiere: item['filiere'] as String,
        group: item['groupe'] as String,
      );
    }).toList();
  }
}
