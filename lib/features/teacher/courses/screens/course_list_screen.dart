import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/theme/app_dimensions.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_card.dart';
import '../../../../shared/widgets/error_view.dart';
import '../../../../shared/widgets/loading_view.dart';
import '../../../../shared/widgets/screen_header.dart';
import '../../modules/models/teacher_module_model.dart';
import '../models/course_file_model.dart';
import '../providers/teacher_course_provider.dart';
import 'publish_course_screen.dart';

/// « Mes supports » : cours PDF publiés pour un module.
class CourseListScreen extends StatefulWidget {
  const CourseListScreen({super.key, required this.module});

  final TeacherModule module;

  @override
  State<CourseListScreen> createState() => _CourseListScreenState();
}

class _CourseListScreenState extends State<CourseListScreen> {
  final _dateFormat = DateFormat('dd/MM/yyyy');

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<TeacherCourseProvider>().load(widget.module.id);
    });
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message)),
    );
  }

  /// Ouvre le PDF via un lien signé : le navigateur (Web) ou l'application
  /// externe (Android) n'ont pas la session de l'application.
  Future<void> _open(CourseFileModel course) async {
    final provider = context.read<TeacherCourseProvider>();
    final link = await provider.fileLink(course.id);
    if (!mounted) return;

    if (link == null) {
      _showMessage(provider.error ?? "Impossible d'ouvrir ce cours.");
      return;
    }

    var opened = false;
    try {
      opened = await launchUrl(link, mode: LaunchMode.externalApplication);
    } on Exception {
      opened = false;
    }

    if (!opened && mounted) _showMessage("Impossible d'ouvrir le PDF.");
  }

  Future<void> _delete(CourseFileModel course) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Supprimer ce cours ?'),
        content: Text(
          '« ${course.title} » sera supprimé définitivement. Les étudiants '
          'ne pourront plus le consulter.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Annuler'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Supprimer'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    final provider = context.read<TeacherCourseProvider>();
    final ok = await provider.delete(course.id);
    if (!mounted) return;

    _showMessage(
      ok ? 'Cours supprimé.' : (provider.error ?? 'Suppression impossible.'),
    );
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<TeacherCourseProvider>();
    final module = widget.module;

    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ScreenHeader(
              title: 'Mes supports',
              subtitle: '${module.name} · ${module.groups.join(', ')}',
            ),
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppDimensions.phoneHorizontalMargin,
                vertical: AppDimensions.space8,
              ),
              child: AppButton(
                label: '+ Publier un cours',
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => PublishCourseScreen(module: module),
                  ),
                ),
              ),
            ),
            Expanded(child: _buildBody(provider)),
          ],
        ),
      ),
    );
  }

  Widget _buildBody(TeacherCourseProvider provider) {
    if (provider.isLoading) return const LoadingView();
    if (provider.courses.isEmpty) {
      return ErrorView(provider.error ?? 'Aucun cours publié.');
    }

    return ListView.separated(
      padding: const EdgeInsets.all(AppDimensions.phoneHorizontalMargin),
      itemCount: provider.courses.length,
      separatorBuilder: (_, _) =>
          const SizedBox(height: AppDimensions.space12),
      itemBuilder: (context, index) {
        final course = provider.courses[index];
        final busy = provider.isBusy(course.id);

        return AppCard(
          onTap: busy ? null : () => _open(course),
          child: Row(
            children: [
              const Icon(Icons.picture_as_pdf_outlined),
              const SizedBox(width: AppDimensions.space12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      course.title,
                      style: AppTextStyles.body.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    // Le nom de fichier stocké est un identifiant technique :
                    // on affiche le groupe et la date de publication.
                    Text(
                      '${course.group} · Publié le '
                      '${_dateFormat.format(course.publishedAt)}',
                      style: AppTextStyles.compactBody,
                    ),
                  ],
                ),
              ),
              if (busy)
                const SizedBox(
                  width: 24,
                  height: 24,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              else ...[
                IconButton(
                  tooltip: 'Ouvrir',
                  icon: const Icon(Icons.open_in_new),
                  onPressed: () => _open(course),
                ),
                IconButton(
                  tooltip: 'Supprimer',
                  icon: const Icon(Icons.delete_outline),
                  onPressed: () => _delete(course),
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}