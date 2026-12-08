import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/student/absences/models/absence_model.dart';

class AbsencesService {
  AbsencesService(this._client);

  final SessionHttpClient _client;

  Future<List<Absence>> fetchAbsences() async {
    final items = await _client.get<List<dynamic>>('/api/student/absences');

    if (items == null) {
      throw const FormatException('Liste des absences manquante.');
    }

    return [
      for (final item in items)
        Absence(
          module: item['module'] as String,
          date: item['date'] as String,
          isJustified: item['isJustified'] as bool,
        ),
    ];
  }
}
