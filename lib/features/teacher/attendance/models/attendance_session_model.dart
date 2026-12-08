/// Séance d'un module pour laquelle on fait l'appel.
class AttendanceSessionModel {
  const AttendanceSessionModel({
    required this.id,
    required this.type,
    required this.date,
    required this.startTime,
    required this.endTime,
    required this.group,
    this.attendanceDone = false,
  });

  final String id;

  /// `cours`, `td` ou `tp`.
  final String type;
  final DateTime date;
  final String startTime;
  final String endTime;

  /// Nom du groupe concerné par la séance.
  final String group;

  /// `true` : l'appel de cette séance a déjà été enregistré.
  final bool attendanceDone;

  String get typeLabel => switch (type) {
        'td' => 'TD',
        'tp' => 'TP',
        _ => 'Cours',
      };

  AttendanceSessionModel copyWith({bool? attendanceDone}) {
    return AttendanceSessionModel(
      id: id,
      type: type,
      date: date,
      startTime: startTime,
      endTime: endTime,
      group: group,
      attendanceDone: attendanceDone ?? this.attendanceDone,
    );
  }
}