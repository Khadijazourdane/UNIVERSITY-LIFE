/// Note d'un étudiant pour un module. `value == null` : note non saisie.
class GradeEntryModel {
  const GradeEntryModel({
    required this.studentId,
    this.value,
    this.published = false,
  });

  final String studentId;
  final double? value;

  /// `true` : la note est visible par l'étudiant.
  final bool published;
}