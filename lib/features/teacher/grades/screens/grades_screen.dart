import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_dimensions.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_card.dart';
import '../../../../shared/widgets/error_view.dart';
import '../../../../shared/widgets/loading_view.dart';
import '../../../../shared/widgets/screen_header.dart';
import '../../modules/models/teacher_module_model.dart';
import '../../widgets/form_helpers.dart';
import '../providers/teacher_grade_provider.dart';

/// « Saisie des notes » d'un module : un onglet par type d'évaluation,
/// brouillon enregistré à part, publication confirmée.
class GradesScreen extends StatefulWidget {
  const GradesScreen({super.key, required this.module});

  final TeacherModule module;

  @override
  State<GradesScreen> createState() => _GradesScreenState();
}

class _GradesScreenState extends State<GradesScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<TeacherGradeProvider>().load(
        widget.module.id,
        widget.module.gradeScale,
      );
    });
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message)),
    );
  }

  Future<void> _save() async {
    final provider = context.read<TeacherGradeProvider>();
    final ok = await provider.save(widget.module.id);
    if (!mounted) return;
    _showMessage(
      ok ? 'Brouillon enregistré.' : (provider.error ?? 'Corrigez les erreurs.'),
    );
  }

  Future<void> _publish() async {
    final provider = context.read<TeacherGradeProvider>();
    final label = TeacherGradeProvider.typeLabel(provider.selectedType);
    final count = provider.pendingPublishCount;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text('Publier les notes $label ?'),
        content: Text(
          '$count note(s) $label seront enregistrées puis visibles par les '
          'étudiants. Une note modifiée ensuite repasse en brouillon jusqu\'à '
          'la prochaine publication.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Annuler'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Publier'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    final ok = await provider.publish(widget.module.id);
    if (!mounted) return;
    _showMessage(
      ok ? 'Notes $label publiées.' : (provider.error ?? 'Corrigez les erreurs.'),
    );
  }

  String _statusLabel(GradeStatus status) => switch (status) {
        GradeStatus.published => 'Publiée',
        GradeStatus.draft => 'Brouillon',
        GradeStatus.empty => 'Non saisie',
      };

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<TeacherGradeProvider>();
    final module = widget.module;

    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ScreenHeader(
              title: 'Saisie des notes',
              subtitle:
                  '${module.name} · ${module.groups.join(', ')} · Sur ${module.gradeScale.toStringAsFixed(0)}',
            ),
            Expanded(child: _buildBody(provider)),
          ],
        ),
      ),
    );
  }

  Widget _buildBody(TeacherGradeProvider provider) {
    if (provider.isLoading) return const LoadingView();
    if (provider.students.isEmpty) {
      return ErrorView(provider.error ?? 'Aucun étudiant.');
    }

    final busy = provider.isSaving || provider.isPublishing;
    final label = TeacherGradeProvider.typeLabel(provider.selectedType);
    final otherErrors = provider.typesWithErrors
        .where((type) => type != provider.selectedType)
        .map(TeacherGradeProvider.typeLabel)
        .toList();

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppDimensions.phoneHorizontalMargin,
            AppDimensions.space8,
            AppDimensions.phoneHorizontalMargin,
            AppDimensions.space8,
          ),
          child: SizedBox(
            width: double.infinity,
            child: SegmentedButton<String>(
              showSelectedIcon: false,
              segments: [
                for (final type in TeacherGradeProvider.gradeTypes)
                  ButtonSegment<String>(
                    value: type,
                    label: Text(TeacherGradeProvider.typeLabel(type)),
                  ),
              ],
              selected: {provider.selectedType},
              onSelectionChanged: (selection) =>
                  provider.selectType(selection.first),
            ),
          ),
        ),
        Expanded(
          child: ListView.separated(
            padding: const EdgeInsets.all(AppDimensions.phoneHorizontalMargin),
            itemCount: provider.students.length,
            separatorBuilder: (_, _) =>
                const SizedBox(height: AppDimensions.space12),
            itemBuilder: (context, index) {
              final student = provider.students[index];
              final status = provider.statusFor(student.id);

              return AppCard(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.only(top: 14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              student.fullName,
                              style: AppTextStyles.body.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            Text(
                              _statusLabel(status),
                              style: AppTextStyles.caption,
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: AppDimensions.space12),
                    SizedBox(
                      width: 120,
                      child: TextFormField(
                        key: ValueKey('grade_${provider.selectedType}_${student.id}'),
                        initialValue: provider.initialText(student.id),
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        decoration: formInputDecoration(
                          hint: '/ ${provider.scale.toStringAsFixed(0)}',
                          errorText: provider.errorFor(student.id),
                        ),
                        onChanged: (value) =>
                            provider.setInput(student.id, value),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(AppDimensions.phoneHorizontalMargin),
          child: Column(
            children: [
              if (otherErrors.isNotEmpty) ...[
                Text(
                  'Corrigez aussi les notes ${otherErrors.join(', ')}.',
                  style: AppTextStyles.compactBody,
                ),
                const SizedBox(height: AppDimensions.space12),
              ],
              AppButton(
                label: 'Enregistrer le brouillon',
                isLoading: provider.isSaving,
                onPressed: (provider.hasErrors ||
                        busy ||
                        !provider.hasUnsavedChanges)
                    ? null
                    : _save,
              ),
              const SizedBox(height: AppDimensions.space12),
              AppButton(
                label: 'Publier les notes $label',
                isLoading: provider.isPublishing,
                onPressed: (provider.hasErrors ||
                        busy ||
                        provider.pendingPublishCount == 0)
                    ? null
                    : _publish,
              ),
            ],
          ),
        ),
      ],
    );
  }
}