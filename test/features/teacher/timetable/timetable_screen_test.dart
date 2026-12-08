import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:university_life/features/teacher/timetable/models/timetable_slot_model.dart';
import 'package:university_life/features/teacher/timetable/providers/teacher_timetable_provider.dart';
import 'package:university_life/features/teacher/timetable/screens/timetable_screen.dart';
import 'package:university_life/features/teacher/timetable/services/teacher_timetable_service.dart';

class _FakeService implements TeacherTimetableService {
  _FakeService(this._result);

  final Future<List<TimetableSlot>> Function() _result;

  @override
  Future<List<TimetableSlot>> fetchTimetable() => _result();
}

const _monday = TimetableSlot(
  id: '1',
  weekday: 1,
  startTime: '08:30',
  endTime: '10:30',
  moduleName: 'Programmation mobile',
  moduleCode: 'INF101',
  group: 'G1',
  room: 'A12',
);

const _thursday = TimetableSlot(
  id: '2',
  weekday: 4,
  startTime: '14:00',
  endTime: '16:00',
  moduleName: 'Bases de données',
  moduleCode: 'INF102',
  group: 'G2',
  room: 'B3',
);

Future<void> _pump(WidgetTester tester, TeacherTimetableService service) async {
  await tester.pumpWidget(
    ChangeNotifierProvider(
      create: (_) => TeacherTimetableProvider(service),
      child: const MaterialApp(home: TimetableScreen()),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('groups the slots by day and hides empty days', (tester) async {
    await _pump(tester, _FakeService(() async => [_thursday, _monday]));

    expect(find.text('Lundi'), findsOneWidget);
    expect(find.text('Jeudi'), findsOneWidget);
    expect(find.text('Mardi'), findsNothing);
    expect(find.text('Programmation mobile'), findsOneWidget);
    expect(find.text('INF101 · G1 · Salle A12'), findsOneWidget);
    expect(find.text('08:30'), findsOneWidget);
    expect(find.text('Bases de données'), findsOneWidget);

    // Lundi est affiché avant jeudi, même si l'API les renvoie dans le désordre.
    final monday = tester.getTopLeft(find.text('Lundi')).dy;
    final thursday = tester.getTopLeft(find.text('Jeudi')).dy;
    expect(monday, lessThan(thursday));
  });

  testWidgets('shows a message when the timetable is empty', (tester) async {
    await _pump(tester, _FakeService(() async => []));

    expect(
      find.text('Aucun cours dans votre emploi du temps.'),
      findsOneWidget,
    );
  });

  testWidgets('shows a message when loading fails', (tester) async {
    await _pump(tester, _FakeService(() async => throw Exception('hors ligne')));

    expect(
      find.text('Emploi du temps indisponible pour le moment.'),
      findsOneWidget,
    );
  });
}