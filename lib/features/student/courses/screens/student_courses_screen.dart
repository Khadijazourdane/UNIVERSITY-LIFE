import 'package:flutter/material.dart';
import 'package:university_life/core/theme/app_colors.dart';
import 'package:university_life/core/theme/app_dimensions.dart';
import 'package:university_life/core/theme/app_text_styles.dart';
import 'package:university_life/features/student/courses/services/student_courses_service.dart';
import 'package:url_launcher/url_launcher.dart';

class StudentCoursesScreen extends StatefulWidget {
  const StudentCoursesScreen({super.key});

  @override
  State<StudentCoursesScreen> createState() => _StudentCoursesScreenState();
}

class _StudentCoursesScreenState extends State<StudentCoursesScreen> {
  final _service = StudentCoursesService();
  late Future<List<CourseDocument>> _documents;

  @override
  void initState() {
    super.initState();
    _documents = _service.fetchDocuments();
  }

  @override
  void dispose() {
    _service.close();
    super.dispose();
  }

  Future<void> _openDocument(Uri url) async {
    try {
      if (await launchUrl(url, mode: LaunchMode.externalApplication)) return;
    } on Exception {
      // Report the same failure when the platform cannot open the viewer.
    }
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Impossible d’ouvrir le PDF.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cours PDF')),
      body: FutureBuilder<List<CourseDocument>>(
        future: _documents,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text('Impossible de charger les cours PDF.'),
                  TextButton(
                    onPressed: () {
                      setState(() {
                        _documents = _service.fetchDocuments();
                      });
                    },
                    child: const Text('Réessayer'),
                  ),
                ],
              ),
            );
          }
          final documents = snapshot.requireData;
          if (documents.isEmpty) {
            return const Center(child: Text('Aucun cours PDF disponible.'));
          }
          return ListView.builder(
            padding: const EdgeInsets.all(AppDimensions.space20),
            itemCount: documents.length,
            itemBuilder: (context, index) {
              final document = documents[index];
              return Card(
                child: ListTile(
                  leading: const Icon(
                    Icons.picture_as_pdf,
                    color: AppColors.slate,
                  ),
                  title: Text(document.title, style: AppTextStyles.body),
                  subtitle: Text(document.module),
                  trailing: const Icon(
                    Icons.open_in_new,
                    color: AppColors.slate,
                  ),
                  onTap: () => _openDocument(document.url),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
