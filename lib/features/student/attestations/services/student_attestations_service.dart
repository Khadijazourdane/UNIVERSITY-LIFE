import 'package:dio/dio.dart';

class StudentAttestation {
  const StudentAttestation({
    required this.type,
    required this.requestedAt,
    required this.status,
  });

  factory StudentAttestation.fromJson(Map<String, dynamic> json) {
    return StudentAttestation(
      type: json['type'] as String,
      requestedAt: DateTime.parse(json['requestedAt'] as String).toLocal(),
      status: json['status'] as String,
    );
  }

  final String type;
  final DateTime requestedAt;
  final String status;

  String get statusLabel => switch (status) {
    'pending' => 'En attente',
    'accepted' => 'Acceptée',
    'refused' => 'Refusée',
    _ => 'Statut inconnu',
  };
}

class StudentAttestationsService {
  static const _path = '/api/student/attestations';

  final _dio = Dio(
    BaseOptions(
      baseUrl: const String.fromEnvironment(
        'API_BASE_URL',
        defaultValue: 'http://127.0.0.1:3001',
      ),
      connectTimeout: const Duration(seconds: 5),
      receiveTimeout: const Duration(seconds: 5),
    ),
  );

  Future<List<StudentAttestation>> fetchRequests() async {
    final response = await _dio.get<List<dynamic>>(_path);
    final items = response.data;
    if (items == null) {
      throw const FormatException('Liste des demandes manquante.');
    }
    return [
      for (final item in items)
        StudentAttestation.fromJson(item as Map<String, dynamic>),
    ];
  }

  Future<void> submitRequest(String type) async {
    await _dio.post<void>(_path, data: {'type': type});
  }

  void close() => _dio.close(force: true);
}
