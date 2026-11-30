/// Module enseigné par le professeur.
class TeacherModule {
  const TeacherModule({
    required this.id,
    required this.name,
    required this.code,
    required this.groups,
    required this.assignmentIdsByGroup,
    this.gradeScale = 20,
  });

  final String id;
  final String name;
  final String code;
  final List<String> groups;

  /// ID de l'affectation correspondant à chaque groupe.
  final Map<String, String> assignmentIdsByGroup;

  final double gradeScale;
}