import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_dimensions.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../shared/widgets/app_card.dart';
import '../../../../shared/widgets/error_view.dart';
import '../../../../shared/widgets/loading_view.dart';
import '../../../../shared/widgets/screen_header.dart';
import '../models/timetable_slot_model.dart';
import '../providers/teacher_timetable_provider.dart';

/// Emploi du temps hebdomadaire du professeur, jour par jour.
class TimetableScreen extends StatefulWidget {
  const TimetableScreen({super.key});

  @override
  State<TimetableScreen> createState() => _TimetableScreenState();
}

class _TimetableScreenState extends State<TimetableScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<TeacherTimetableProvider>().load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<TeacherTimetableProvider>();

    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const ScreenHeader(
              title: 'Emploi du temps',
              subtitle: 'Votre semaine',
            ),
            Expanded(child: _buildBody(provider)),
          ],
        ),
      ),
    );
  }

  Widget _buildBody(TeacherTimetableProvider provider) {
    if (provider.isLoading) return const LoadingView();
    if (provider.error != null) return ErrorView(provider.error!);

    final days = provider.days;

    if (days.isEmpty) {
      return const ErrorView('Aucun cours dans votre emploi du temps.');
    }

    final today = DateTime.now().weekday;

    return ListView(
      padding: const EdgeInsets.symmetric(
        horizontal: AppDimensions.phoneHorizontalMargin,
        vertical: AppDimensions.space8,
      ),
      children: [
        for (final day in days) ...[
          Row(
            children: [
              Text(day.label, style: AppTextStyles.sectionTitle),
              if (day.weekday == today) ...[
                const SizedBox(width: AppDimensions.space8),
                Text("Aujourd'hui", style: AppTextStyles.caption),
              ],
            ],
          ),
          const SizedBox(height: AppDimensions.space12),
          for (final slot in day.slots) ...[
            _SlotCard(slot: slot),
            const SizedBox(height: AppDimensions.space12),
          ],
          const SizedBox(height: AppDimensions.space8),
        ],
      ],
    );
  }
}

class _SlotCard extends StatelessWidget {
  const _SlotCard({required this.slot});

  final TimetableSlot slot;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 56,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  slot.startTime,
                  style: AppTextStyles.body.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Text(slot.endTime, style: AppTextStyles.compactBody),
              ],
            ),
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  slot.moduleName,
                  style: AppTextStyles.body.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '${slot.moduleCode} · ${slot.group} · Salle ${slot.room}',
                  style: AppTextStyles.compactBody,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}