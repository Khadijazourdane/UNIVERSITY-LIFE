import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/core/theme/app_colors.dart';
import 'package:university_life/core/theme/app_dimensions.dart';
import 'package:university_life/core/theme/app_text_styles.dart';
import 'package:university_life/features/auth/providers/auth_provider.dart';
import 'package:university_life/features/student/absences/screens/absences_screen.dart';
import 'package:university_life/features/student/absences/services/absences_service.dart';
import 'package:university_life/features/student/attestations/screens/student_attestations_screen.dart';
import 'package:university_life/features/student/courses/screens/student_courses_screen.dart';
import 'package:university_life/features/student/grades/screens/grades_screen.dart';
import 'package:university_life/features/student/grades/services/grades_service.dart';
import 'package:university_life/features/student/notifications/models/student_notification.dart';
import 'package:university_life/features/student/notifications/screens/student_notifications_screen.dart';
import 'package:university_life/features/student/notifications/services/student_notifications_service.dart';
import 'package:university_life/features/student/notifications/widgets/student_notification_card.dart';
import 'package:university_life/features/student/timetable/models/session_model.dart';
import 'package:university_life/features/student/timetable/screens/timetable_screen.dart';
import 'package:university_life/features/student/timetable/services/timetable_service.dart';

class StudentDashboardScreen extends StatefulWidget {
  const StudentDashboardScreen({super.key});

  @override
  State<StudentDashboardScreen> createState() => _StudentDashboardScreenState();
}

class _StudentDashboardScreenState extends State<StudentDashboardScreen> {
  late Future<String> _nextCourse;
  late Future<String> _gradeSummary;
  late Future<String> _absenceSummary;
  late Future<List<StudentNotification>?> _announcements = _fetchAnnouncements(
    context.read<SessionHttpClient?>(),
  );

  @override
  void initState() {
    super.initState();
    _loadSummaries();
  }

  void _loadSummaries() {
    final client = context.read<SessionHttpClient?>();
    if (client == null) {
      final unavailable = Future.value('Données indisponibles.');
      _nextCourse = unavailable;
      _gradeSummary = unavailable;
      _absenceSummary = unavailable;
      _announcements = Future.value(null);
      return;
    }
    _announcements = _fetchAnnouncements(client);
    _nextCourse = _loadSummary(
      TimetableService(client).fetchSessions(),
      (sessions) => _describeNextCourse(sessions, DateTime.now()),
    );
    _gradeSummary = _loadSummary(GradesService(client).fetchGrades(), (grades) {
      if (grades.isEmpty) return 'Aucune note disponible.';
      final total = grades.fold<double>(0, (sum, grade) => sum + grade.score);
      final average = (total / grades.length).toStringAsFixed(1);
      return 'Moyenne générale · ${average.replaceFirst('.', ',')} / 20';
    });
    _absenceSummary = _loadSummary(
      AbsencesService(client).fetchAbsences(),
      (absences) => switch (absences.length) {
        0 => 'Aucune absence.',
        1 => '1 absence',
        final count => '$count absences',
      },
    );
  }

  Future<List<StudentNotification>?> _fetchAnnouncements(
    SessionHttpClient? client,
  ) async {
    if (client == null) return null;
    try {
      return await StudentNotificationsService(client).fetchNotifications();
    } on Object {
      return null;
    }
  }

  Widget _announcementPreview() {
    return FutureBuilder<List<StudentNotification>?>(
      future: _announcements,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Text('Chargement des annonces…');
        }
        final notifications = snapshot.data;
        if (notifications == null) return const Text('Annonces indisponibles.');
        if (notifications.isEmpty) return const Text('Aucune annonce.');
        return Column(
          children: [
            for (final notification in notifications.take(2))
              StudentNotificationCard(
                notification: notification,
                compact: true,
              ),
          ],
        );
      },
    );
  }

  Future<String> _loadSummary<T>(Future<T> request, String Function(T) format) {
    return request
        .then(format)
        .catchError((Object _) => 'Données indisponibles.');
  }

  String _describeNextCourse(List<Session> sessions, DateTime now) {
    const weekdays = [
      'lundi',
      'mardi',
      'mercredi',
      'jeudi',
      'vendredi',
      'samedi',
      'dimanche',
    ];
    final clockPattern = RegExp(r'^(\d{1,2})\s*(?:h|:)\s*(\d{2})$');
    DateTime? nextStart;
    Session? nextSession;

    for (final session in sessions) {
      final weekday = weekdays.indexOf(session.day.trim().toLowerCase());
      final time = clockPattern.firstMatch(session.startTime.trim());
      if (weekday < 0 || time == null) continue;
      final hour = int.parse(time[1]!);
      final minute = int.parse(time[2]!);
      if (hour > 23 || minute > 59) continue;

      var offset = (weekday + DateTime.monday - now.weekday) % 7;
      var start = DateTime(now.year, now.month, now.day + offset, hour, minute);
      if (start.isBefore(now)) {
        offset += 7;
        start = DateTime(now.year, now.month, now.day + offset, hour, minute);
      }
      if (nextStart == null || start.isBefore(nextStart)) {
        nextStart = start;
        nextSession = session;
      }
    }

    if (nextSession == null) return 'Aucun cours prévu.';
    return '${nextSession.course} · ${nextSession.day}, '
        '${nextSession.startTime} · ${nextSession.room}';
  }

  Widget _summary(Future<String> future) {
    return FutureBuilder<String>(
      future: future,
      builder: (context, snapshot) {
        final text = snapshot.connectionState == ConnectionState.done
            ? snapshot.requireData
            : 'Chargement…';
        return Text(text, style: AppTextStyles.compactBody);
      },
    );
  }

  void _open(Widget screen) {
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));
  }

  @override
  Widget build(BuildContext context) {
    final hasClient = context.watch<SessionHttpClient?>() != null;
    final firstName = context.watch<AuthProvider?>()?.state.session?.firstName;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Tableau de bord'),
        actions: [
          IconButton(
            tooltip: 'Actualiser le tableau de bord',
            onPressed: () => setState(_loadSummaries),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(AppDimensions.space20),
        children: [
          Container(
            padding: const EdgeInsets.all(AppDimensions.space24),
            decoration: BoxDecoration(
              color: AppColors.powderLilac,
              borderRadius: BorderRadius.circular(
                AppDimensions.bannerRadiusMinimum,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  firstName == null || firstName.isEmpty
                      ? 'Bonjour !'
                      : 'Bonjour, $firstName !',
                  style: AppTextStyles.pageTitle,
                ),
                const SizedBox(height: AppDimensions.space8),
                const Text(
                  'Bienvenue dans ton espace étudiant.',
                  style: AppTextStyles.body,
                ),
              ],
            ),
          ),
          const SizedBox(height: AppDimensions.space24),
          const Text('Prochain cours', style: AppTextStyles.sectionTitle),
          const SizedBox(height: AppDimensions.space8),
          Card(
            child: ListTile(
              leading: const Icon(Icons.schedule, color: AppColors.slate),
              title: _summary(_nextCourse),
              trailing: const Icon(Icons.chevron_right, color: AppColors.slate),
              onTap: hasClient ? () => _open(const TimetableScreen()) : null,
            ),
          ),
          const SizedBox(height: AppDimensions.space24),
          const Text('Annonces', style: AppTextStyles.sectionTitle),
          const SizedBox(height: AppDimensions.space8),
          _announcementPreview(),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton(
              onPressed: hasClient
                  ? () => _open(const StudentNotificationsScreen())
                  : null,
              child: const Text('Voir toutes les notifications'),
            ),
          ),
          const SizedBox(height: AppDimensions.space24),
          const Text('Indicateurs', style: AppTextStyles.sectionTitle),
          const SizedBox(height: AppDimensions.space8),
          Card(
            child: ListTile(
              leading: const Icon(
                Icons.description_outlined,
                color: AppColors.slate,
              ),
              title: const Text('Attestations', style: AppTextStyles.body),
              trailing: const Icon(Icons.chevron_right, color: AppColors.slate),
              onTap: hasClient
                  ? () => _open(const StudentAttestationsScreen())
                  : null,
            ),
          ),
          Card(
            child: ListTile(
              leading: const Icon(Icons.picture_as_pdf, color: AppColors.slate),
              title: const Text('Cours PDF', style: AppTextStyles.body),
              trailing: const Icon(Icons.chevron_right, color: AppColors.slate),
              onTap: hasClient
                  ? () => _open(const StudentCoursesScreen())
                  : null,
            ),
          ),
          Card(
            child: ListTile(
              leading: const Icon(Icons.calendar_today, color: AppColors.slate),
              title: const Text('Emploi du temps', style: AppTextStyles.body),
              trailing: const Icon(Icons.chevron_right, color: AppColors.slate),
              onTap: hasClient ? () => _open(const TimetableScreen()) : null,
            ),
          ),
          Card(
            child: ListTile(
              leading: const Icon(Icons.grade_outlined, color: AppColors.slate),
              title: const Text('Notes', style: AppTextStyles.body),
              subtitle: _summary(_gradeSummary),
              trailing: const Icon(Icons.chevron_right, color: AppColors.slate),
              onTap: hasClient ? () => _open(const GradesScreen()) : null,
            ),
          ),
          Card(
            child: ListTile(
              leading: const Icon(
                Icons.event_busy_outlined,
                color: AppColors.slate,
              ),
              title: const Text('Absences', style: AppTextStyles.body),
              subtitle: _summary(_absenceSummary),
              trailing: const Icon(Icons.chevron_right, color: AppColors.slate),
              onTap: hasClient ? () => _open(const AbsencesScreen()) : null,
            ),
          ),
        ],
      ),
    );
  }
}
