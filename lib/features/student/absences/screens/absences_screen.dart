import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/core/theme/app_dimensions.dart';
import 'package:university_life/core/theme/app_text_styles.dart';
import 'package:university_life/features/student/absences/models/absence_model.dart';
import 'package:university_life/features/student/absences/services/absences_service.dart';

class AbsencesScreen extends StatefulWidget {
  const AbsencesScreen({super.key});

  @override
  State<AbsencesScreen> createState() => _AbsencesScreenState();
}

class _AbsencesScreenState extends State<AbsencesScreen> {
  late final AbsencesService _service;
  late Future<List<Absence>> _absences;

  @override
  void initState() {
    super.initState();
    _service = AbsencesService(context.read<SessionHttpClient>());
    _absences = _service.fetchAbsences();
  }

  void _retry() {
    setState(() {
      _absences = _service.fetchAbsences();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mes absences')),
      body: FutureBuilder<List<Absence>>(
        future: _absences,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }

          if (snapshot.hasError) {
            return Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text('Impossible de charger les absences.'),
                  TextButton(onPressed: _retry, child: const Text('Réessayer')),
                ],
              ),
            );
          }

          final absences = snapshot.data ?? const <Absence>[];
          if (absences.isEmpty) {
            return const Center(child: Text('Aucune absence.'));
          }

          final summary = absences.length == 1
              ? '1 absence'
              : '${absences.length} absences';

          return ListView(
            padding: const EdgeInsets.all(AppDimensions.space20),
            children: [
              Text(summary, style: AppTextStyles.sectionTitle),
              const SizedBox(height: AppDimensions.space16),
              for (final absence in absences)
                Card(
                  child: ListTile(
                    title: Text(absence.module, style: AppTextStyles.body),
                    subtitle: Text(
                      '${_formatDate(absence.date)}\n'
                      '${absence.isJustified ? 'Justifiée' : 'Non justifiée'}',
                      style: AppTextStyles.compactBody,
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }

  String _formatDate(String date) {
    final parsed = DateTime.tryParse(date);
    return parsed == null ? date : DateFormat('dd/MM/yyyy').format(parsed);
  }
}
