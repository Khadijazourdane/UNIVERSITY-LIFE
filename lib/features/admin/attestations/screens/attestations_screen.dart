import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/core/theme/app_colors.dart';
import 'package:university_life/features/admin/attestations/models/attestation_request_model.dart';
import 'package:university_life/features/admin/attestations/services/attestation_service.dart';
import 'package:university_life/features/admin/widgets/admin_dialogs.dart';
import 'package:university_life/features/admin/widgets/admin_list_view.dart';

class AttestationsScreen extends StatelessWidget {
  const AttestationsScreen({super.key});

  Future<void> _decide(
    BuildContext context,
    Future<void> Function() action,
    Future<void> Function() reload,
  ) async {
    try {
      await action();
      await reload();
    } catch (_) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Opération impossible. Réessayez.')),
      );
    }
  }

  Future<void> _accept(
    BuildContext context,
    AttestationService service,
    AttestationRequest request,
    Future<void> Function() reload,
  ) async {
    final confirmed = await confirmAdminAction(
      context,
      title: 'Déposer le PDF',
      message:
          'Déposer le document final pour « ${request.type} » de ${request.studentName} ?',
      confirmLabel: 'Choisir le PDF',
    );
    if (!confirmed || !context.mounted) return;

    await _decide(context, () async {
      final files = await FilePicker.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['pdf'],
      );
      if (files.isEmpty || !context.mounted) return;
      final file = files.single;
      final size = await file.length();
      if (size == null || size > 15 * 1024 * 1024) {
        throw const FormatException('Le PDF dépasse 15 Mo.');
      }
      await service.publish(request.id, await file.readAsBytes(), file.name);
    }, reload);
  }

  Future<void> _refuse(
    BuildContext context,
    AttestationService service,
    AttestationRequest request,
    Future<void> Function() reload,
  ) async {
    final values = await showAdminFormDialog(
      context,
      title: 'Refuser la demande',
      submitLabel: 'Refuser',
      fields: const [
        AdminField(
          key: 'reason',
          label: 'Motif du refus',
          type: AdminFieldType.multiline,
          required: false,
        ),
      ],
    );
    if (values == null || !context.mounted) return;

    await _decide(
      context,
      () => service.refuse(request.id, reason: values['reason']!),
      reload,
    );
  }

  @override
  Widget build(BuildContext context) {
    final client = context.watch<SessionHttpClient?>();
    if (client == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Demandes d’attestations')),
        body: const Center(
          child: Text('Service des attestations indisponible.'),
        ),
      );
    }
    final service = AttestationService(client);

    return Scaffold(
      appBar: AppBar(title: const Text('Demandes d’attestations')),
      body: AdminListView<AttestationRequest>(
        load: service.fetchAll,
        titleOf: (request) => request.type,
        subtitleOf: (request) =>
            '${request.studentName}\n${request.requestedAt} · '
            '${request.status.label}',
        icon: Icons.description_outlined,
        emptyMessage: 'Aucune demande d’attestation.',
        errorMessage: 'Impossible de charger les demandes.',
        onView: (context, request) => showAdminDetailsDialog(
          context,
          title: request.type,
          rows: {
            'Étudiant': request.studentName,
            'Date de la demande': request.requestedAt,
            'Statut': request.status.label,
            if (request.status == AttestationStatus.refused)
              'Motif du refus': request.reason,
          },
        ),
        trailingBuilder: (context, request, reload) {
          final pending = request.status == AttestationStatus.pending;
          if (!pending &&
              (request.status != AttestationStatus.accepted ||
                  request.pdfAvailable)) {
            return null;
          }

          return Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              IconButton(
                tooltip: 'Déposer le PDF',
                icon: const Icon(Icons.upload_file),
                color: AppColors.slate,
                onPressed: () => _accept(context, service, request, reload),
              ),
              if (pending)
                IconButton(
                  tooltip: 'Refuser',
                  icon: const Icon(Icons.cancel_outlined),
                  color: AppColors.slate,
                  onPressed: () => _refuse(context, service, request, reload),
                ),
            ],
          );
        },
      ),
    );
  }
}
