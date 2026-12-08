import 'package:university_life/core/network/session_http_client.dart';
import '../models/teacher_module_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherModuleService {
  TeacherModuleService(this._http);

  final SessionHttpClient _http;
  final TeacherApiHelper _json = const TeacherApiHelper();

  Future<List<TeacherModule>> fetchModules() async {
    final data = await _http.get<dynamic>('/api/teacher/modules');

    final rows = _json.list(data);

    final modules = <String, TeacherModule>{};

    for (final row in rows) {
      final item = Map<String, dynamic>.from(row);

      final id = item['id_module'].toString();
      final group = item['groupe'].toString();
      final assignmentId = item['id_affectation'].toString();

      if (!modules.containsKey(id)) {
        modules[id] = TeacherModule(
          id: id,
          name: item['intitule'].toString(),
          code: item['code']?.toString() ?? id,
          groups: [],
          assignmentIdsByGroup: {},
        );
      }

      final module = modules[id]!;

      if (!module.groups.contains(group)) {
        module.groups.add(group);
      }

      module.assignmentIdsByGroup[group] = assignmentId;
    }

    return modules.values.toList();
  }
}