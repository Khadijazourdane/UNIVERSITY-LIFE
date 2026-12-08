import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:file_picker/file_picker.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_dimensions.dart';
import '../../../../core/theme/app_text_styles.dart';

import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_card.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../../shared/widgets/screen_header.dart';

import '../../modules/models/teacher_module_model.dart';
import '../../widgets/form_helpers.dart';
import '../providers/teacher_course_provider.dart';


/// Publication d'un support PDF.
class PublishCourseScreen extends StatefulWidget {
  const PublishCourseScreen({super.key, required this.module});

  final TeacherModule module;

  @override
  State<PublishCourseScreen> createState() => _PublishCourseScreenState();
}

class _PublishCourseScreenState extends State<PublishCourseScreen> {
  final _formKey = GlobalKey<FormState>();

  final _titleController = TextEditingController();

  late String _group;

  PlatformFile? _selectedFile;

  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();

    _group = widget.module.groups.isNotEmpty ? widget.module.groups.first : '';
  }

  @override
  void dispose() {
    _titleController.dispose();
    super.dispose();
  }

  /// Sélectionner un fichier PDF.
  Future<void> _pickPdf() async {
    try {
      final files = await FilePicker.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['pdf'],
      );

      if (files.isEmpty) return;

      final selectedFile = files.first;

      setState(() {
        _selectedFile = selectedFile;
      });
    } catch (e) {
      debugPrint('Erreur lors de la sélection du fichier: $e');
    }
  }

  /// Afficher un message.
  void _showMessage(String message) {
    if (!mounted) return;

    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  /// Publier le cours.
  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) {
      return;
    }

    if (_group.isEmpty) {
      _showMessage('Aucun groupe disponible.');
      return;
    }

    if (_selectedFile == null) {
      _showMessage('Veuillez joindre un fichier PDF.');
      return;
    }

    // Lecture des octets : fonctionne sur le Web comme sur Android.
    final Uint8List bytes;

    try {
      bytes = await _selectedFile!.readAsBytes();
    } catch (_) {
      _showMessage('Impossible de lire le fichier PDF.');
      return;
    }

    if (bytes.isEmpty) {
      _showMessage('Le fichier PDF est vide.');
      return;
    }

    final assignmentId = widget.module.assignmentIdsByGroup[_group];

    if (assignmentId == null) {
      _showMessage('Aucune affectation trouvée pour ce groupe.');
      return;
    }

    // L'écran a pu être fermé pendant la lecture du fichier.
    if (!mounted) return;

    setState(() {
      _isSubmitting = true;
    });

    try {
      final provider = context.read<TeacherCourseProvider>();

      final success = await provider.publish(
        moduleId: widget.module.id,
        assignmentId: assignmentId,
        title: _titleController.text.trim(),
        fileName: _selectedFile!.name,
        bytes: bytes,
      );

      if (!mounted) return;

      if (success) {
        _showMessage('Cours publié avec succès.');
        Navigator.of(context).pop();
      } else {
        _showMessage(provider.error ?? 'La publication a échoué.');
      }
    } catch (e) {
      _showMessage('Erreur lors de la publication : $e');
    } finally {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const ScreenHeader(
              title: 'Publier un cours',
              subtitle: 'Supports pour vos groupes',
            ),

            Expanded(
              child: Form(
                key: _formKey,
                child: ListView(
                  padding: const EdgeInsets.all(
                    AppDimensions.phoneHorizontalMargin,
                  ),
                  children: [
                    // MODULE
                    const FormFieldLabel('Module'),

                    TextFormField(
                      initialValue: widget.module.name,
                      readOnly: true,
                      decoration: formInputDecoration(),
                    ),

                    const SizedBox(height: AppDimensions.space16),

                    // GROUPE
                    const FormFieldLabel('Groupe destinataire'),

                    if (widget.module.groups.isNotEmpty)
                      DropdownButtonFormField<String>(
                        initialValue: _group,
                        decoration: formInputDecoration(),
                        items: [
                          for (final group in widget.module.groups)
                            DropdownMenuItem(value: group, child: Text(group)),
                        ],
                        onChanged: _isSubmitting
                            ? null
                            : (value) {
                                if (value != null) {
                                  setState(() {
                                    _group = value;
                                  });
                                }
                              },
                      )
                    else
                      const Text('Aucun groupe disponible pour ce module.'),

                    const SizedBox(height: AppDimensions.space16),

                    // TITRE
                    AppTextField(
                      label: 'Titre du cours',
                      controller: _titleController,
                      validator: (value) {
                        if (value == null || value.trim().isEmpty) {
                          return 'Le titre est obligatoire.';
                        }

                        return null;
                      },
                    ),

                    const SizedBox(height: AppDimensions.space16),

                    // FICHIER PDF
                    const FormFieldLabel('Fichier PDF'),

                    AppCard(
                      color: AppColors.powderLilac,
                      onTap: _isSubmitting ? null : _pickPdf,
                      child: Row(
                        children: [
                          const Icon(Icons.picture_as_pdf_outlined),
                          const SizedBox(width: AppDimensions.space12),
                          Expanded(
                            child: Text(
                              _selectedFile?.name ?? 'Joindre un PDF',
                              style: AppTextStyles.body,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          const Icon(Icons.attach_file),
                        ],
                      ),
                    ),

                    const SizedBox(height: AppDimensions.space24),

                    // PUBLICATION
                    AppButton(
                      label: 'Publier le cours',
                      isLoading: _isSubmitting,
                      onPressed: _isSubmitting || widget.module.groups.isEmpty
                          ? null
                          : _submit,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}