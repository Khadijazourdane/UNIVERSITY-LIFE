import 'package:university_life/core/network/session_http_client.dart';

import '../../services/teacher_api_helper.dart';
import '../models/teacher_dashboard_model.dart';

class TeacherDashboardService {
  TeacherDashboardService(this._http);

  final SessionHttpClient _http;
  final TeacherApiHelper _json = const TeacherApiHelper();

  Future<TeacherProfile> fetchProfile() async {
    final data = await _http.get<dynamic>('/api/teacher/profile');
    final item = _json.object(data);

    return TeacherProfile(
      id: item['id_professeur'].toString(),
      firstName: item['prenom'].toString(),
      lastName: item['nom'].toString(),
      email: item['email'].toString(),
      specialty: item['specialite']?.toString(),
    );
  }

  Future<TeacherDashboard> fetchDashboard() async {
    final data = await _http.get<dynamic>('/api/teacher/dashboard');
    final item = _json.object(data);

    return TeacherDashboard(
      modulesCount: (item['modules'] as num).toInt(),
      groupsCount: (item['groupes'] as num).toInt(),
      studentsCount: (item['etudiants'] as num).toInt(),
      coursesCount: (item['cours'] as num).toInt(),
      todaySessions: _json.list(item['seances_aujourdhui']).map((row) {
        final session = Map<String, dynamic>.from(row as Map);

        return TodaySession(
          id: session['id_seance'].toString(),
          startTime: session['heure_debut'].toString(),
          endTime: session['heure_fin'].toString(),
          moduleName: session['module'].toString(),
          group: session['groupe'].toString(),
          type: session['type'].toString(),
          room: session['salle']?.toString(),
          attendanceDone: session['appel_fait'] == true,
        );
      }).toList(),
    );
  }
}