import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

class PushConfiguration {
  const PushConfiguration._(this.options, this.vapidKey);

  final FirebaseOptions options;
  final String? vapidKey;

  static PushConfiguration? fromEnvironment() {
    if (!kIsWeb && defaultTargetPlatform != TargetPlatform.android) return null;
    const project = String.fromEnvironment('FIREBASE_PROJECT_ID');
    const appId = String.fromEnvironment('FIREBASE_APP_ID');
    const apiKey = String.fromEnvironment('FIREBASE_API_KEY');
    const senderId = String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
    const vapid = String.fromEnvironment('FIREBASE_WEB_VAPID_KEY');
    if (project.isEmpty ||
        appId.isEmpty ||
        apiKey.isEmpty ||
        senderId.isEmpty ||
        (kIsWeb && vapid.isEmpty)) {
      return null;
    }
    return PushConfiguration._(
      const FirebaseOptions(
        apiKey: apiKey,
        appId: appId,
        messagingSenderId: senderId,
        projectId: project,
      ),
      kIsWeb ? vapid : null,
    );
  }
}
