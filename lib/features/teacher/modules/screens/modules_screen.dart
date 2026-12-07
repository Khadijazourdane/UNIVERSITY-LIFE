import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_dimensions.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../shared/widgets/app_banner.dart';
import '../../../../shared/widgets/app_card.dart';
import '../../../../shared/widgets/error_view.dart';
import '../../../../shared/widgets/loading_view.dart';
import '../../../../shared/widgets/screen_header.dart';
import '../../dashboard/models/teacher_dashboard_model.dart';
import '../../dashboard/providers/teacher_dashboard_provider.dart';
import '../models/teacher_module_model.dart';
import '../providers/teacher_module_provider.dart';
import 'module_detail_screen.dart';

/// Accueil du professeur : chiffres clés, séances du jour, module à la une
/// et liste de ses modules.
class ModulesScreen extends StatefulWidget {
  const ModulesScreen({super.key});

  @override
  State<ModulesScreen> createState() => _ModulesScreenState();
}

class _ModulesScreenState extends State<ModulesScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<TeacherModuleProvider>().load();
      context.read<TeacherDashboardProvider>().load();
    });
  }

  void _open(BuildContext context, TeacherModule module) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ModuleDetailScreen(module: module),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<TeacherModuleProvider>();
    final dashboard = context.watch<TeacherDashboardProvider>();
    final firstName = dashboard.profile?.firstName;

    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ScreenHeader(
              title: firstName == null ? 'Bonjour.' : 'Bonjour, $firstName.',
              subtitle: dashboard.profile?.specialty ?? 'Espace enseignement',
            ),
            Expanded(child: _buildBody(provider, dashboard)),
          ],
        ),
      ),
    );
  }

  Widget _buildBody(
    TeacherModuleProvider provider,
    TeacherDashboardProvider dashboardProvider,
  ) {
    if (provider.isLoading) return const LoadingView();
    if (provider.error != null) return ErrorView(provider.error!);
    if (provider.modules.isEmpty) {
      return const ErrorView('Aucun module affecté.');
    }

    final featured = provider.modules.first;
    final dashboard = dashboardProvider.dashboard;

    return ListView(
      padding: const EdgeInsets.symmetric(
        horizontal: AppDimensions.phoneHorizontalMargin,
        vertical: AppDimensions.space8,
      ),
      children: [
        if (dashboard != null) ...[
          _StatsGrid(dashboard: dashboard),
          const SizedBox(height: AppDimensions.space24),
          _TodaySessions(sessions: dashboard.todaySessions),
          const SizedBox(height: AppDimensions.space24),
        ] else if (dashboardProvider.error != null) ...[
          Text(dashboardProvider.error!, style: AppTextStyles.compactBody),
          const SizedBox(height: AppDimensions.space16),
        ],
        AppBanner(
          eyebrow: 'Module à la une',
          title: featured.name,
          subtitle: '${featured.code} · Groupes : ${featured.groups.join(', ')}',
          onTap: () => _open(context, featured),
        ),
        const SizedBox(height: AppDimensions.space24),
        Text(
          'Mes modules (${provider.modules.length})',
          style: AppTextStyles.sectionTitle,
        ),
        const SizedBox(height: AppDimensions.space12),
        for (final module in provider.modules) ...[
          AppCard(
            onTap: () => _open(context, module),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        module.name,
                        style: AppTextStyles.body.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${module.code} · Groupes : ${module.groups.join(', ')}',
                        style: AppTextStyles.compactBody,
                      ),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right),
              ],
            ),
          ),
          const SizedBox(height: AppDimensions.space12),
        ],
      ],
    );
  }
}

/// Quatre chiffres clés, en deux lignes pour rester lisibles sur petit écran.
class _StatsGrid extends StatelessWidget {
  const _StatsGrid({required this.dashboard});

  final TeacherDashboard dashboard;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Row(
          children: [
            Expanded(
              child: _StatCard(
                value: dashboard.modulesCount,
                label: 'Modules',
              ),
            ),
            const SizedBox(width: AppDimensions.space12),
            Expanded(
              child: _StatCard(
                value: dashboard.groupsCount,
                label: 'Groupes',
              ),
            ),
          ],
        ),
        const SizedBox(height: AppDimensions.space12),
        Row(
          children: [
            Expanded(
              child: _StatCard(
                value: dashboard.studentsCount,
                label: 'Étudiants',
              ),
            ),
            const SizedBox(width: AppDimensions.space12),
            Expanded(
              child: _StatCard(
                value: dashboard.coursesCount,
                label: 'Cours publiés',
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({required this.value, required this.label});

  final int value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('$value', style: AppTextStyles.pageTitle),
          const SizedBox(height: 2),
          Text(label, style: AppTextStyles.compactBody),
        ],
      ),
    );
  }
}

class _TodaySessions extends StatelessWidget {
  const _TodaySessions({required this.sessions});

  final List<TodaySession> sessions;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text("Aujourd'hui", style: AppTextStyles.sectionTitle),
        const SizedBox(height: AppDimensions.space12),
        if (sessions.isEmpty)
          Text(
            "Aucune séance prévue aujourd'hui.",
            style: AppTextStyles.compactBody,
          )
        else
          for (final session in sessions) ...[
            AppCard(
              child: Row(
                children: [
                  SizedBox(
                    width: 56,
                    child: Text(
                      session.startTime,
                      style: AppTextStyles.body.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          session.moduleName,
                          style: AppTextStyles.body.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${session.typeLabel} · ${session.group} · '
                          '${session.room ?? 'Salle à confirmer'} · '
                          'jusqu\'à ${session.endTime}',
                          style: AppTextStyles.compactBody,
                        ),
                        Text(
                          session.attendanceDone
                              ? 'Appel fait'
                              : 'Appel à faire',
                          style: AppTextStyles.caption,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppDimensions.space12),
          ],
      ],
    );
  }
}