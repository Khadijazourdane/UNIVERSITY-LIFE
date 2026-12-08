import 'dart:typed_data';

import 'package:university_life/core/network/session_http_client.dart';

class StudentAttestation {
  const StudentAttestation({
    required this.type,
    required this.requestedAt,
    required this.status,
    this.id,
    this.pdfAvailable = false,
  });

  factory StudentAttestation.fromJson(Map<String, dynamic> json) {
    return StudentAttestation(
      type: json['type'] as String,
      requestedAt: DateTime.parse(json['requestedAt'] as String).toLocal(),
      status: json['status'] as String,
      id: json['id'] as int?,
      pdfAvailable: json['pdfAvailable'] == true,
    );
  }

  final String type;
  final DateTime requestedAt;
  final String status;
  final int? id;
  final bool pdfAvailable;

  String get statusLabel => switch (status) {
    'pending' => 'En attente',
    'accepted' => 'Acceptée',
    'refused' => 'Refusée',
    _ => 'Statut inconnu',
  };
}

class StudentAttestationsService {
  StudentAttestationsService(this._client);

  static const _path = '/api/student/attestations';

  final SessionHttpClient _client;

  Future<List<StudentAttestation>> fetchRequests() async {
    final items = await _client.get<List<dynamic>>(_path);
    if (items == null) {
      throw const FormatException('Liste des demandes manquante.');
    }
    return [
      for (final item in items)
        StudentAttestation.fromJson(item as Map<String, dynamic>),
    ];
  }

  Future<void> submitRequest(String type) async {
    await _client.post<Object?>(_path, data: {'type': type});
  }

  Future<Uint8List> downloadPdf(int id) =>
      _client.downloadPdf('$_path/$id/pdf');
}
