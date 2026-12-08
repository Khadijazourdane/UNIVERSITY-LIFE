import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';
import 'package:university_life/core/theme/app_colors.dart';
import 'package:university_life/core/theme/app_dimensions.dart';
import 'package:university_life/core/theme/app_text_styles.dart';
import 'package:university_life/features/student/courses/services/student_courses_service.dart';

class StudentCoursesScreen extends StatefulWidget {
  const StudentCoursesScreen({super.key});

  @override
  State<StudentCoursesScreen> createState() => _StudentCoursesScreenState();
}

class _StudentCoursesScreenState extends State<StudentCoursesScreen> {
  late final StudentCoursesService _service;
  late Future<List<CourseDocument>> _documents;
  String? _downloadingPath;

  @override
  void initState() {
    super.initState();
    _service = StudentCoursesService(context.read<SessionHttpClient>());
    _documents = _service.fetchDocuments();
  }

  Future<void> _downloadDocument(String pdfPath) async {
    if (_downloadingPath != null) return;
    setState(() => _downloadingPath = pdfPath);
    try {
      final bytes = await _service.downloadPdf(pdfPath);
      if (!mounted) return;
      final name = Uri.parse(pdfPath).pathSegments.lastOrNull;
      await FilePicker.saveFile(
        fileName: name != null && name.toLowerCase().endsWith('.pdf')
            ? name
            : 'cours.pdf',
        bytes: bytes,
      );
    } on Exception {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Impossible de télécharger le PDF.')),
      );
    } finally {
      if (mounted) setState(() => _downloadingPath = null);
    }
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
                  trailing: _downloadingPath == document.pdfPath
                      ? const SizedBox.square(
                          dimension: 24,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            semanticsLabel: 'Téléchargement en cours',
                          ),
                        )
                      : const Icon(Icons.download, color: AppColors.slate),
                  onTap: _downloadingPath == null
                      ? () => _downloadDocument(document.pdfPath)
                      : null,
                ),
              );
            },
          );
        },
      ),
    );
  }
}
