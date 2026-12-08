import 'package:flutter/material.dart';
import 'package:university_life/core/theme/app_colors.dart';
import 'package:university_life/core/theme/app_text_styles.dart';
import 'package:university_life/features/student/notifications/models/student_notification.dart';

class StudentNotificationCard extends StatelessWidget {
  const StudentNotificationCard({
    required this.notification,
    this.compact = false,
    super.key,
  });

  final StudentNotification notification;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final date = MaterialLocalizations.of(context)
        .formatCompactDate(notification.sentAt);
    return Card(
      child: ListTile(
        leading: const Icon(Icons.campaign_outlined, color: AppColors.slate),
        title: Text(notification.title, style: AppTextStyles.body),
        subtitle: Text(
          compact ? notification.message : '$date\n${notification.message}',
          style: AppTextStyles.compactBody,
          maxLines: compact ? 2 : null,
          overflow: compact ? TextOverflow.ellipsis : null,
        ),
      ),
    );
  }
}
