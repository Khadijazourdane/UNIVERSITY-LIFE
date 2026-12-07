import 'dart:convert';
import 'dart:math';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

typedef PushInstallation = ({String id, String? revision});

final _installationId = RegExp(
  r'^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$',
);
final pushRevisionFormat = RegExp(r'^"[A-Za-z0-9_-]{43}"$');

class PushInstallationStore {
  PushInstallationStore(String project, Uri api)
    : _key = 'university-life.push:$project:${api.origin}';

  final String _key;
  static const _storage = FlutterSecureStorage();

  Future<PushInstallation?> read() async {
    try {
      final saved = await _storage.read(key: _key);
      if (saved == null) return null;
      final map = jsonDecode(saved);
      if (map is! Map<String, dynamic>) return null;
      final id = map['id'];
      final revision = map['revision'];
      if (id is! String || !_installationId.hasMatch(id)) return null;
      return (
        id: id,
        revision: revision is String && pushRevisionFormat.hasMatch(revision)
            ? revision
            : null,
      );
    } catch (_) {
      return null;
    }
  }

  Future<PushInstallation> getOrCreate() async {
    final saved = await read();
    if (saved != null) return saved;
    final random = Random.secure();
    final bytes = List.generate(16, (_) => random.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    final hex = bytes
        .map((byte) => byte.toRadixString(16).padLeft(2, '0'))
        .join();
    final id = [
      hex.substring(0, 8),
      hex.substring(8, 12),
      hex.substring(12, 16),
      hex.substring(16, 20),
      hex.substring(20),
    ].join('-');
    final installation = (id: id, revision: null as String?);
    await _save(installation);
    return installation;
  }

  Future<void> saveRevision(String id, Object? revision) async {
    if (revision is! String || !pushRevisionFormat.hasMatch(revision)) return;
    try {
      if ((await read())?.id == id) await _save((id: id, revision: revision));
    } catch (_) {
      // The next read from the API can recover an owned installation.
    }
  }

  Future<void> _save(PushInstallation installation) => _storage.write(
    key: _key,
    value: jsonEncode({
      'id': installation.id,
      'revision': installation.revision,
    }),
  );
}
