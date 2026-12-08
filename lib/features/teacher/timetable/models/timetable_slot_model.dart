/// Créneau hebdomadaire d'un professeur (GET /api/teacher/timetable).
class TimetableSlot {
  const TimetableSlot({
    required this.id,
    required this.weekday,
    required this.startTime,
    required this.endTime,
    required this.moduleName,
    required this.moduleCode,
    required this.group,
    required this.room,
  });

  final String id;

  /// 1 = lundi … 6 = samedi (même convention que `DateTime.weekday`).
  final int weekday;
  final String startTime;
  final String endTime;
  final String moduleName;
  final String moduleCode;
  final String group;
  final String room;
}

/// Tous les créneaux d'un même jour.
class TimetableDay {
  const TimetableDay({required this.weekday, required this.slots});

  final int weekday;
  final List<TimetableSlot> slots;

  String get label => switch (weekday) {
        1 => 'Lundi',
        2 => 'Mardi',
        3 => 'Mercredi',
        4 => 'Jeudi',
        5 => 'Vendredi',
        6 => 'Samedi',
        _ => 'Jour $weekday',
      };
}