
import 'dart:convert';

import '../../../core/network/api_client.dart';

class TeacherApiHelper {
  TeacherApiHelper() : client = ApiClient.fromConfig();

  final ApiClient client;

  Map<String, dynamic> object(dynamic data) {
    final decoded = data is String ? jsonDecode(data) : data;
    return Map<String, dynamic>.from(decoded as Map);
  }

  List<dynamic> list(dynamic data) {
    final decoded = data is String ? jsonDecode(data) : data;
    return List<dynamic>.from(decoded as List);
  }

  Map<String, dynamic> payload(dynamic response) {
    return object(response);
  }
}
