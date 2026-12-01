import '../models/teacher_module_model.dart';
import '../../services/teacher_api_helper.dart';

class TeacherModuleService {
  final TeacherApiHelper _api = TeacherApiHelper();

  Future<List<TeacherModule>> fetchModules() async {
    final response = await _api.client.dio.get(
      '/api/teacher/modules',
    );

    final rows = _api.list(response.data);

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
          code: id,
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