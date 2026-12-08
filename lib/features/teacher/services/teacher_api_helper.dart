import 'dart:convert';

/// Décodage des réponses JSON de l'API professeur.
/// Le transport (session, Bearer/cookie, en-tête anti-CSRF, déconnexion sur
/// 401) est assuré par `SessionHttpClient`, injecté dans chaque service.
class TeacherApiHelper {
  const TeacherApiHelper();

  Map<String, dynamic> object(dynamic data) {
    final decoded = data is String ? jsonDecode(data) : data;
    return Map<String, dynamic>.from(decoded as Map);
  }

  List<dynamic> list(dynamic data) {
    final decoded = data is String ? jsonDecode(data) : data;
    return List<dynamic>.from(decoded as List);
  }
}