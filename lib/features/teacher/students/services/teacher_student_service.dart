import 'package:university_life/core/network/session_http_client.dart';
import '../models/student_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherStudentService {
  TeacherStudentService(this._http);

  final SessionHttpClient _http;
  final TeacherApiHelper _json = const TeacherApiHelper();

  Future<List<StudentModel>> fetchStudents(String moduleId) async {
    final data = await _http.get<dynamic>('/api/teacher/modules/$moduleId/students');

    return _json.list(data).map((row) {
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