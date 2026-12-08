/// Note enregistrée d'un étudiant pour un module et un type d'évaluation.
class GradeEntryModel {
  const GradeEntryModel({
    required this.studentId,
    required this.type,
    required this.value,
    this.published = false,
  });

  final String studentId;

  /// `ds`, `tp` ou `examen`.
  final String type;
  final double value;

  /// `true` : la note est visible par l'étudiant.
  final bool published;
}

/// Modification à envoyer au serveur : `value == null` efface un brouillon.
class GradeChange {
  const GradeChange({
    required this.studentId,
    required this.type,
    required this.value,
  });

  final String studentId;
  final String type;
  final double? value;
}