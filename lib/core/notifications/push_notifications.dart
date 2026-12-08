import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

import 'package:university_life/core/network/api_exception.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/core/notifications/push_configuration.dart';
import 'package:university_life/core/notifications/push_installation_store.dart';

@pragma('vm:entry-point')
Future<void> handleAndroidPushInBackground(RemoteMessage _) async {
  final configuration = PushConfiguration.fromEnvironment();
  if (configuration == null) return;
  await Firebase.initializeApp(options: configuration.options);
  // The Android system displays the generic notification payload.
}

class PushNotifications extends ChangeNotifier with WidgetsBindingObserver {
  PushNotifications({
    required this._configuration,
    required this._store,
    required this._client,
    required this._onForeground,
  });

  final PushConfiguration _configuration;
  final PushInstallationStore _store;
  final SessionHttpClient _client;
  final VoidCallback _onForeground;
  FirebaseMessaging? _messaging;
  StreamSubscription<String>? _refresh;
  StreamSubscription<RemoteMessage>? _foreground;
  Future<bool> _work = Future.value(false);
  Object? _session;
  Object? _registeredSession;
  bool _disposed = false;

  bool get isAvailable => _messaging != null;
  bool get isRegistered =>
      _session != null && identical(_registeredSession, _session);

  Future<void> initialize() async {
    try {
      if (!kIsWeb) {
        FirebaseMessaging.onBackgroundMessage(handleAndroidPushInBackground);
      }
      await Firebase.initializeApp(options: _configuration.options);
      final messaging = FirebaseMessaging.instance;
      if (!await messaging.isSupported() || _disposed) return;
      _messaging = messaging;
      WidgetsBinding.instance.addObserver(this);
      // The approved API persists FCM registration tokens for the Admin SDK.
      // ignore: deprecated_member_use
      _refresh = messaging.onTokenRefresh.listen(
        (_) => unawaited(_schedule()),
        onError: (Object _) {},
      );
      _foreground = FirebaseMessaging.onMessage.listen((_) {
        if (isRegistered) _onForeground();
      }, onError: (Object _) {});
      notifyListeners();
      unawaited(_schedule());
    } catch (_) {
      // Auth and internal notifications run independently of Firebase.
    }
  }

  void setSession(Object? session) {
    if (identical(session, _session) || _disposed) return;
    _session = session;
    _registeredSession = null;
    unawaited(_schedule());
  }

  Future<bool> requestPermission() async {
    final messaging = _messaging;
    if (messaging == null || _session == null) return false;
    try {
      final settings = await messaging.requestPermission();
      return _allowed(settings) && await _schedule();
    } catch (_) {
      return false;
    }
  }

  bool _allowed(NotificationSettings settings) =>
      settings.authorizationStatus == AuthorizationStatus.authorized ||
      settings.authorizationStatus == AuthorizationStatus.provisional;

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) unawaited(_schedule());
  }

  Future<bool> _schedule() {
    final messaging = _messaging;
    final session = _session;
    if (messaging == null || session == null || _disposed) {
      return Future.value(false);
    }
    return _work = _work.then((_) => _register(messaging, session));
  }

  bool _isCurrent(Object session) => !_disposed && identical(session, _session);

  Future<bool> _register(FirebaseMessaging messaging, Object session) async {
    try {
      if (!_isCurrent(session)) return false;
      final settings = await messaging.getNotificationSettings();
      if (!_isCurrent(session)) return false;
      if (!_allowed(settings)) {
        if (_registeredSession != null) {
          _registeredSession = null;
          notifyListeners();
        }
        final installation = await _store.read();
        if (installation != null && _isCurrent(session)) {
          final path = '/api/push/installations/${installation.id}';
          await _client.delete(path);
          final detached = await _client.getWithRevision<Map<String, dynamic>>(
            path,
          );
          if (_isCurrent(session)) {
            await _store.saveRevision(installation.id, detached.revision);
          }
        }
        return false;
      }
      // The approved API persists FCM registration tokens for the Admin SDK.
      // ignore: deprecated_member_use
      final token = await messaging.getToken(vapidKey: _configuration.vapidKey);
      if (token == null || !_isCurrent(session)) return false;
      final installation = await _store.getOrCreate();
      if (!_isCurrent(session)) return false;
      final path = '/api/push/installations/${installation.id}';
      String? revision;
      try {
        revision = (await _client.getWithRevision<Map<String, dynamic>>(path))
            .revision;
      } on ApiException catch (error) {
        if (error.statusCode != 404) rethrow;
      }
      if (!_isCurrent(session)) return false;
      final updated = await _client.putWithRevision<Map<String, dynamic>>(
        path,
        data: {'platform': kIsWeb ? 'web' : 'android', 'fcmToken': token},
        expectedRevision: revision,
      );
      if (!_isCurrent(session) || updated.revision == null) return false;
      await _store.saveRevision(installation.id, updated.revision);
      if (!_isCurrent(session)) return false;
      if (!kIsWeb && !messaging.isAutoInitEnabled) {
        await messaging.setAutoInitEnabled(true);
      }
      if (!_isCurrent(session)) return false;
      _registeredSession = session;
      notifyListeners();
      return true;
    } catch (_) {
      return false;
    }
  }

  @override
  void dispose() {
    _disposed = true;
    WidgetsBinding.instance.removeObserver(this);
    unawaited(_refresh?.cancel());
    unawaited(_foreground?.cancel());
    super.dispose();
  }
}
