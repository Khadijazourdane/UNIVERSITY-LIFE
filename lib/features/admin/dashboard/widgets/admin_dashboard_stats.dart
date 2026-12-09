import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/core/theme/app_dimensions.dart';
import 'package:university_life/core/theme/app_text_styles.dart';
import 'package:university_life/shared/widgets/app_card.dart';
import 'package:university_life/shared/widgets/error_view.dart';
import 'package:university_life/shared/widgets/loading_view.dart';

class AdminDashboardStats extends StatefulWidget {
  const AdminDashboardStats({super.key});

  @override
  State<AdminDashboardStats> createState() => _AdminDashboardStatsState();
}

class _AdminDashboardStatsState extends State<AdminDashboardStats> {
  static const _labels = {
    'students': 'Étudiants',
    'teachers': 'Professeurs',
    'filieres': 'Filières',
    'groups': 'Groupes',
    'modules': 'Modules',
    'pendingAttestations': 'Attestations en attente',
  };

  late Future<Map<String, int>?> _stats;

  @override
  void initState() {
    super.initState();
    _stats = _load();
  }

  Future<Map<String, int>?> _load() async {
    try {
      final client = context.read<SessionHttpClient?>();
      final values = await client?.get<Map<String, dynamic>>(
        '/api/admin/dashboard',
      );
      if (values == null) return null;
      final counts = <String, int>{};
      for (final field in _labels.keys) {
        final count = values[field];
        if (count is! int || count < 0) return null;
        counts[field] = count;
      }
      return counts;
    } catch (_) {
      return null;
    }
  }

  void _refresh() {
    final stats = _load();
    setState(() {
      _stats = stats;
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, int>?>(
      future: _stats,
      builder: (context, snapshot) {
        final loading = snapshot.connectionState != ConnectionState.done;
        final counts = snapshot.data;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Expanded(
                  child: Text(
                    'Vue d’ensemble',
                    style: AppTextStyles.sectionTitle,
                  ),
                ),
                IconButton(
                  tooltip: 'Actualiser les compteurs',
                  onPressed: loading ? null : _refresh,
                  icon: const Icon(Icons.refresh),
                ),
              ],
            ),
            if (loading)
              const LoadingView()
            else if (counts == null)
              const ErrorView('Impossible de charger les compteurs.')
            else
              LayoutBuilder(
                builder: (context, constraints) {
                  const spacing = AppDimensions.space8;
                  final columns = constraints.maxWidth >= 720
                      ? 3
                      : constraints.maxWidth >= 360
                      ? 2
                      : 1;
                  final width =
                      (constraints.maxWidth - spacing * (columns - 1)) /
                      columns;
                  return Wrap(
                    spacing: spacing,
                    runSpacing: spacing,
                    children: [
                      for (final entry in _labels.entries)
                        SizedBox(
                          width: width,
                          child: AppCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(entry.value, style: AppTextStyles.body),
                                Text(
                                  counts[entry.key].toString(),
                                  style: AppTextStyles.sectionTitle,
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  );
                },
              ),
          ],
        );
      },
    );
  }
}
