import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_dimensions.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../shared/widgets/app_banner.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_card.dart';
import '../../../../shared/widgets/app_segmented_tabs.dart';
import '../../../../shared/widgets/error_view.dart';
import '../../../../shared/widgets/loading_view.dart';
import '../../../../shared/widgets/screen_header.dart';
import '../../modules/models/teacher_module_model.dart';
import '../../widgets/form_helpers.dart';
import '../models/attendance_session_model.dart';
import '../providers/teacher_attendance_provider.dart';

/// « Faire l'appel » : présence des étudiants à une séance.
class AttendanceScreen extends StatefulWidget {
  const AttendanceScreen({super.key, required this.module});

  final TeacherModule module;

  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  final _dateFormat = DateFormat('dd/MM/yyyy');

  // Change quand on annule un changement de séance : force la liste
  // déroulante à réafficher la séance réellement sélectionnée.
  int _dropdownEpoch = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<TeacherAttendanceProvider>().load(widget.module.id);
    });
  }

  Future<void> _save() async {
    final provider = context.read<TeacherAttendanceProvider>();
    final ok = await provider.save();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(ok ? 'Appel enregistré.' : (provider.error ?? 'Erreur.')),
      ),
    );
  }

  Future<void> _changeSession(AttendanceSessionModel selected) async {
    final provider = context.read<TeacherAttendanceProvider>();
    if (selected.id == provider.selectedSession?.id) return;

    if (provider.hasUnsavedChanges) {
      final discard = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Abandonner les modifications ?'),
          content: const Text(
            "L'appel de la séance en cours n'est pas enregistré.",
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Rester'),
            ),
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('Abandonner'),
            ),
          ],
        ),
      );

      if (!mounted) return;
      if (discard != true) {
        setState(() => _dropdownEpoch++);
        return;
      }
    }

    await provider.selectSession(selected);
  }

  String _sessionLabel(AttendanceSessionModel s) {
    final done = s.attendanceDone ? ' · Appel fait' : '';
    return '${s.typeLabel} · ${s.group} · ${_dateFormat.format(s.date)} '
        '${s.startTime}$done';
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<TeacherAttendanceProvider>();
    final module = widget.module;

    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ScreenHeader(
              title: "Faire l'appel",
              subtitle: '${module.name} · ${module.groups.join(', ')}',
            ),
            Expanded(child: _buildBody(provider)),
          ],
        ),
      ),
    );
  }

  Widget _buildBody(TeacherAttendanceProvider provider) {
    if (provider.isLoading) return const LoadingView();
    if (provider.sessions.isEmpty) {
      return ErrorView(provider.error ?? 'Aucune séance.');
    }

    final session = provider.selectedSession;
    final students = provider.visibleStudents;

    return Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(AppDimensions.phoneHorizontalMargin),
            children: [
              const FormFieldLabel('Séance'),
              DropdownButtonFormField<String>(
                key: ValueKey('${session?.id}_$_dropdownEpoch'),
                isExpanded: true,
                initialValue: session?.id,
                decoration: formInputDecoration(),
                items: [
                  for (final s in provider.sessions)
                    DropdownMenuItem(
                      value: s.id,
                      child: Text(
                        _sessionLabel(s),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: provider.isLoadingSession
                    ? null
                    : (id) {
                        final selected = provider.sessions.firstWhere(
                          (s) => s.id == id,
                        );
                        _changeSession(selected);
                      },
              ),
              const SizedBox(height: AppDimensions.space16),
              if (session != null)
                AppBanner(
                  eyebrow: session.attendanceDone
                      ? 'Appel enregistré'
                      : 'Appel à faire',
                  title:
                      '${provider.presentCount} présents · ${provider.absentCount} absents',
                  subtitle:
                      '${session.typeLabel} · ${session.group} · '
                      '${_dateFormat.format(session.date)} · '
                      '${session.startTime}–${session.endTime}',
                ),
              const SizedBox(height: AppDimensions.space16),
              if (provider.isLoadingSession)
                const Center(child: CircularProgressIndicator())
              else if (students.isEmpty)
                Text(
                  'Aucun étudiant dans ce groupe.',
                  style: AppTextStyles.compactBody,
                )
              else
                for (final s in students) ...[
                  AppCard(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppDimensions.space16,
                      vertical: AppDimensions.space12,
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                s.fullName,
                                style: AppTextStyles.body.copyWith(
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              if (provider.isJustified(s.id))
                                Text(
                                  'Absence justifiée',
                                  style: AppTextStyles.caption,
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(width: AppDimensions.space8),
                        // Le statut est toujours écrit en toutes lettres.
                        AppSegmentedTabs<bool>(
                          compact: true,
                          values: const [true, false],
                          labelOf: (v) => v ? 'Présent' : 'Absent',
                          selected: provider.isPresent(s.id),
                          onChanged: (v) => provider.setPresent(s.id, v),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppDimensions.space12),
                ],
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(AppDimensions.phoneHorizontalMargin),
          child: AppButton(
            label: "Enregistrer l'appel",
            isLoading: provider.isSaving,
            onPressed: provider.canSave ? _save : null,
          ),
        ),
      ],
    );
  }
}