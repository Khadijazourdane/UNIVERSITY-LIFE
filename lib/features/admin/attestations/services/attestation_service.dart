import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/admin/attestations/models/attestation_request_model.dart';

class AttestationService {
  AttestationService(this._client);

  static const _path = '/api/admin/attestations';

  final SessionHttpClient _client;

  Future<List<AttestationRequest>> fetchAll() async {
    final items = await _client.get<List<dynamic>>(_path);
    if (items == null) {
      throw const FormatException('Liste des demandes manquante.');
    }
    final requests = items.map(
      (item) => AttestationRequest.fromJson(item as Map<String, dynamic>),
    );
    final pending = requests.where(
      (request) => request.status == AttestationStatus.pending,
    );
    final processed = requests.where(
      (request) => request.status != AttestationStatus.pending,
    );
    return [...pending, ...processed];
  }

  Future<void> publish(String id, Uint8List pdf, String name) async {
    await _client.post<void>(
      '$_path/$id/pdf',
      data: FormData.fromMap({
        'file': MultipartFile.fromBytes(
          pdf,
          filename: name,
          contentType: DioMediaType('application', 'pdf'),
        ),
      }),
    );
  }

  Future<void> refuse(String id, {String reason = ''}) async {
    await _client.put<void>(
      '$_path/$id',
      data: {'status': 'refused', 'reason': reason},
    );
  }
}
