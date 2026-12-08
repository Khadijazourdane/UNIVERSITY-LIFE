/// Présence d'un étudiant à une séance.
class AttendanceRecordModel {
  const AttendanceRecordModel({
    required this.studentId,
    required this.isPresent,
    this.justified = false,
  });

  final String studentId;
  final bool isPresent;

  /// Absence justifiée par la scolarité (lecture seule pour le professeur).
  final bool justified;
}