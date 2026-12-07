import 'package:flutter/foundation.dart';

import '../models/timetable_slot_model.dart';
import '../services/teacher_timetable_service.dart';

class TeacherTimetableProvider extends ChangeNotifier {
  TeacherTimetableProvider(this._service);

  final TeacherTimetableService _service;

  List<TimetableSlot> slots = [];
  bool isLoading = true;
  String? error;

  /// Créneaux regroupés par jour, du lundi au samedi.
  List<TimetableDay> get days {
    final grouped = <int, List<TimetableSlot>>{};

    for (final slot in slots) {
      grouped.putIfAbsent(slot.weekday, () => []).add(slot);
    }

    final weekdays = grouped.keys.toList()..sort();

    return [
      for (final weekday in weekdays)
        TimetableDay(weekday: weekday, slots: grouped[weekday]!),
    ];
  }

  Future<void> load() async {
    // On vide d'abord : un autre professeur ne doit jamais voir l'emploi
    // du temps du précédent.
    slots = [];
    isLoading = true;
    error = null;
    notifyListeners();

    try {
      slots = await _service.fetchTimetable();
    } catch (_) {
      error = 'Emploi du temps indisponible pour le moment.';
    }

    isLoading = false;
    notifyListeners();
  }
}