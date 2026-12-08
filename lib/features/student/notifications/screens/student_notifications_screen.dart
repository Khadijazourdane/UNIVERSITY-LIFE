import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/core/theme/app_dimensions.dart';
import 'package:university_life/features/student/notifications/models/student_notification.dart';
import 'package:university_life/features/student/notifications/services/student_notifications_service.dart';
import 'package:university_life/features/student/notifications/widgets/student_notification_card.dart';

class StudentNotificationsScreen extends StatefulWidget {
  const StudentNotificationsScreen({super.key});

  @override
  State<StudentNotificationsScreen> createState() =>
      _StudentNotificationsScreenState();
}

class _StudentNotificationsScreenState
    extends State<StudentNotificationsScreen> {
  late final StudentNotificationsService _service;
  late Future<List<StudentNotification>> _notifications;

  @override
  void initState() {
    super.initState();
    _service = StudentNotificationsService(context.read<SessionHttpClient>());
    _notifications = _service.fetchNotifications();
  }

  void _refresh() {
    final notifications = _service.fetchNotifications();
    setState(() {
      _notifications = notifications;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          IconButton(
            tooltip: 'Actualiser les notifications',
            onPressed: _refresh,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: FutureBuilder<List<StudentNotification>>(
        future: _notifications,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text('Impossible de charger les notifications.'),
                  TextButton(
                    onPressed: _refresh,
                    child: const Text('Réessayer'),
                  ),
                ],
              ),
            );
          }
          final notifications = snapshot.requireData;
          if (notifications.isEmpty) {
            return const Center(child: Text('Aucune notification.'));
          }
          return ListView.builder(
            padding: const EdgeInsets.all(AppDimensions.space20),
            itemCount: notifications.length,
            itemBuilder: (context, index) =>
                StudentNotificationCard(notification: notifications[index]),
          );
        },
      ),
    );
  }
}
