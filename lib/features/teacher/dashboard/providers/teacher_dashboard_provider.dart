import 'package:flutter/foundation.dart';

import '../models/teacher_dashboard_model.dart';
import '../services/teacher_dashboard_service.dart';

class TeacherDashboardProvider extends ChangeNotifier {
  TeacherDashboardProvider(this._service);

  final TeacherDashboardService _service;

  TeacherProfile? profile;
  TeacherDashboard? dashboard;
  bool isLoading = false;
  String? error;

  Future<void> load() async {
    // On vide d'abord : un autre professeur ne doit jamais voir les
    // données du précédent le temps du chargement.
    profile = null;
    dashboard = null;
    isLoading = true;
    error = null;
    notifyListeners();

    try {
      final (loadedProfile, loadedDashboard) = await (
        _service.fetchProfile(),
        _service.fetchDashboard(),
      ).wait;

      profile = loadedProfile;
      dashboard = loadedDashboard;
    } catch (_) {
      error = 'Tableau de bord indisponible pour le moment.';
    }

    isLoading = false;
    notifyListeners();
  }
}