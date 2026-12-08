/// Identité du professeur connecté (GET /api/teacher/profile).
class TeacherProfile {
  const TeacherProfile({
    required this.id,
    required this.firstName,
    required this.lastName,
    required this.email,
    this.specialty,
  });

  final String id;
  final String firstName;
  final String lastName;
  final String email;
  final String? specialty;

  String get fullName => '$firstName $lastName';
}

/// Séance du jour d'un professeur.
class TodaySession {
  const TodaySession({
    required this.id,
    required this.startTime,
    required this.endTime,
    required this.moduleName,
    required this.group,
    required this.type,
    this.room,
    this.attendanceDone = false,
  });

  final String id;
  final String startTime;
  final String endTime;
  final String moduleName;
  final String group;

  /// `cours`, `td` ou `tp`.
  final String type;
  final String? room;

  /// `true` : l'appel de cette séance est déjà enregistré.
  final bool attendanceDone;

  String get typeLabel => switch (type) {
        'td' => 'TD',
        'tp' => 'TP',
        _ => 'Cours',
      };
}

/// Chiffres clés et séances du jour (GET /api/teacher/dashboard).
class TeacherDashboard {
  const TeacherDashboard({
    required this.modulesCount,
    required this.groupsCount,
    required this.studentsCount,
    required this.coursesCount,
    required this.todaySessions,
  });

  final int modulesCount;
  final int groupsCount;
  final int studentsCount;
  final int coursesCount;
  final List<TodaySession> todaySessions;
}