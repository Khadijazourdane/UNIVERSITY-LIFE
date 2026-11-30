import 'package:flutter/material.dart';
import 'package:university_life/core/theme/app_dimensions.dart';
import 'package:university_life/features/student/attestations/services/student_attestations_service.dart';

class StudentAttestationsScreen extends StatefulWidget {
  const StudentAttestationsScreen({super.key});

  @override
  State<StudentAttestationsScreen> createState() =>
      _StudentAttestationsScreenState();
}

class _StudentAttestationsScreenState extends State<StudentAttestationsScreen> {
  final _service = StudentAttestationsService();
  late Future<List<StudentAttestation>> _requests;

  @override
  void initState() {
    super.initState();
    _requests = _service.fetchRequests();
  }

  @override
  void dispose() {
    _service.close();
    super.dispose();
  }

  void _reload() {
    setState(() {
      _requests = _service.fetchRequests();
    });
  }

  Future<void> _createRequest() async {
    final submitted = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (context) =>
          _AttestationRequestForm(submit: _service.submitRequest),
    );
    if (!mounted || submitted != true) return;
    _reload();
    ScaffoldMessenger.of(context)
        .showSnackBar(const SnackBar(content: Text('Demande envoyée.')));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Mes attestations'),
        actions: [
          IconButton(
            tooltip: 'Actualiser les demandes',
            onPressed: _reload,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(AppDimensions.space20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            FilledButton.icon(
              onPressed: _createRequest,
              icon: const Icon(Icons.add),
              label: const Text('Nouvelle demande'),
            ),
            const SizedBox(height: AppDimensions.space20),
            Expanded(
              child: FutureBuilder<List<StudentAttestation>>(
                future: _requests,
                builder: (context, snapshot) {
                  if (snapshot.connectionState != ConnectionState.done) {
                    return const Center(child: CircularProgressIndicator());
                  }
                  if (snapshot.hasError) {
                    return Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Text('Impossible de charger les demandes.'),
                          TextButton(
                            onPressed: _reload,
                            child: const Text('Réessayer'),
                          ),
                        ],
                      ),
                    );
                  }
                  final requests = snapshot.requireData;
                  if (requests.isEmpty) {
                    return const Center(child: Text('Aucune demande envoyée.'));
                  }
                  return ListView.builder(
                    itemCount: requests.length,
                    itemBuilder: (context, index) {
                      final request = requests[index];
                      final date = MaterialLocalizations.of(context)
                          .formatCompactDate(request.requestedAt);
                      return Card(
                        child: ListTile(
                          title: Text(request.type),
                          subtitle: Text(
                            'Demandée le $date\n${request.statusLabel}',
                          ),
                          isThreeLine: true,
                        ),
                      );
                    },
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AttestationRequestForm extends StatefulWidget {
  const _AttestationRequestForm({required this.submit});

  final Future<void> Function(String type) submit;

  @override
  State<_AttestationRequestForm> createState() =>
      _AttestationRequestFormState();
}

class _AttestationRequestFormState extends State<_AttestationRequestForm> {
  final _formKey = GlobalKey<FormState>();
  String? _type;
  bool _sending = false;
  bool _failed = false;

  Future<void> _submit() async {
    final type = _type;
    if (_sending || !_formKey.currentState!.validate() || type == null) return;
    setState(() {
      _sending = true;
      _failed = false;
    });
    try {
      await widget.submit(type);
    } on Exception {
      if (!mounted) return;
      setState(() {
        _sending = false;
        _failed = true;
      });
      return;
    }
    if (!mounted) return;
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_sending,
      child: AlertDialog(
        title: const Text('Demander une attestation'),
        scrollable: true,
        content: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              DropdownButtonFormField<String>(
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Type d’attestation',
                ),
                items: const [
                  DropdownMenuItem(
                    value: 'Attestation de scolarité',
                    child: Text('Attestation de scolarité'),
                  ),
                  DropdownMenuItem(
                    value: 'Attestation de réussite',
                    child: Text('Attestation de réussite'),
                  ),
                ],
                onChanged: _sending ? null : (type) => _type = type,
                validator: (type) =>
                    type == null ? 'Sélectionnez un type.' : null,
              ),
              if (_failed) ...[
                const SizedBox(height: AppDimensions.space8),
                Text(
                  'Impossible d’envoyer la demande. Réessayez.',
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ],
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: _sending ? null : () => Navigator.of(context).pop(),
            child: const Text('Annuler'),
          ),
          FilledButton(
            onPressed: _sending ? null : _submit,
            child: Text(_sending ? 'Envoi en cours…' : 'Envoyer'),
          ),
        ],
      ),
    );
  }
}
