import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:university_life/core/network/api_exception.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/features/admin/affectations/screens/affectations_screen.dart';
import 'package:university_life/features/admin/services/admin_api.dart';

class _AssignmentClient extends Fake implements SessionHttpClient {
  final writes = <(String, Object?)>[];
  bool rejectDuplicate = false;
  String groupId = '31';

  @override
  Future<T?> get<T>(String path) async => switch (path) {
    '/api/admin/affectations' => <dynamic>[
      {
        'id': 1,
        'teacherId': 11,
        'teacherName': 'Leïla Recette',
        'moduleId': 21,
        'moduleName': 'Projet S5',
        'groupId': groupId,
      },
    ] as T,
    '/api/admin/groupes' => <dynamic>[
      {'id': 31, 'name': 'ADIA Alpha'},
      {'id': 32, 'name': 'ADIA Bêta'},
    ] as T,
    '/api/admin/modules' => <dynamic>[
      {'id': 21, 'name': 'Projet S5'},
    ] as T,
    '/api/admin/professeurs' => <dynamic>[
      {'id': 11, 'firstName': 'Leïla', 'lastName': 'Recette'},
    ] as T,
    '/api/admin/etudiants' => <dynamic>[] as T,
    _ => throw StateError('Route inattendue : $path'),
  };

  @override
  Future<T?> post<T>(String path, {Object? data}) async {
    writes.add((path, data));
    if (rejectDuplicate) {
      throw const ApiException(
        kind: ApiFailureKind.http,
        statusCode: 409,
        code: 'DUPLICATE',
      );
    }
    return null;
  }

  @override
  Future<T?> put<T>(String path, {Object? data}) async {
    writes.add((path, data));
    groupId = (data as Map<String, String>)['groupId']!;
    return null;
  }
}

void main() {
  testWidgets(
    'soumet le groupe choisi, préremplit l’édition et affiche le doublon',
    (tester) async {
      final client = _AssignmentClient();
      AdminApi.shared.attach(client);
      await tester.pumpWidget(const MaterialApp(home: AffectationsScreen()));
      await tester.pumpAndSettle();

      Future<void> pick(int field, String option) async {
        await tester.tap(
          find.byType(DropdownButtonFormField<String>).at(field),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.text(option).last);
        await tester.pumpAndSettle();
      }

      Future<void> submit() async {
        await tester.tap(find.text('Enregistrer'));
        await tester.pumpAndSettle();
      }

      await tester.tap(find.text('Affecter un professeur'));
      await tester.pumpAndSettle();
      await pick(0, 'Leïla Recette');
      await pick(1, 'Projet S5');
      await submit();
      expect(find.text('Veuillez faire un choix.'), findsOneWidget);
      expect(client.writes, isEmpty);

      await pick(2, 'ADIA Alpha');
      await submit();
      expect(client.writes.single.$1, '/api/admin/affectations');
      expect(client.writes.single.$2, {
        'teacherId': '11',
        'moduleId': '21',
        'groupId': '31',
      });

      await tester.tap(find.byTooltip('Modifier'));
      await tester.pumpAndSettle();
      expect(find.text('ADIA Alpha'), findsOneWidget);
      await pick(2, 'ADIA Bêta');
      await submit();
      expect(client.writes.last.$1, '/api/admin/affectations/1');
      expect(client.writes.last.$2, {
        'teacherId': '11',
        'moduleId': '21',
        'groupId': '32',
      });

      client.rejectDuplicate = true;
      await tester.tap(find.text('Affecter un professeur'));
      await tester.pumpAndSettle();
      await pick(0, 'Leïla Recette');
      await pick(1, 'Projet S5');
      await pick(2, 'ADIA Bêta');
      await submit();
      expect(find.text('Cet élément existe déjà.'), findsOneWidget);
    },
  );
}
