import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'package:university_life/core/navigation/app_routes.dart';
import 'package:university_life/core/theme/app_colors.dart';
import 'package:university_life/core/theme/app_dimensions.dart';
import 'package:university_life/core/theme/app_text_styles.dart';
import 'package:university_life/features/auth/providers/auth_provider.dart';
import 'package:university_life/features/auth/validators/university_email_validator.dart';
import 'package:university_life/shared/widgets/app_button.dart';
import 'package:university_life/shared/widgets/app_text_field.dart';

class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  String? _result;

  Future<void> _submitForm() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final auth = context.read<AuthProvider?>();
    if (auth?.isBusy == true) return;
    FocusScope.of(context).unfocus();
    setState(() => _result = null);
    final accepted = await auth?.requestPasswordRecovery(_emailController.text);
    if (!mounted) return;
    setState(() {
      _result = accepted == true
          ? 'Si cette adresse est associée à un compte, un lien de récupération sera envoyé.'
          : auth?.message ?? 'Le service de récupération est indisponible.';
    });
  }

  @override
  void dispose() {
    _emailController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final busy = context.watch<AuthProvider?>()?.isBusy ?? false;
    return Scaffold(
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final horizontalMargin =
                constraints.maxWidth < AppDimensions.phoneMinimumWidth
                ? AppDimensions.compactHorizontalMargin
                : AppDimensions.phoneHorizontalMargin;

            return SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                horizontalMargin,
                AppDimensions.space16,
                horizontalMargin,
                AppDimensions.space24,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      IconButton(
                        tooltip: 'Retour à la connexion',
                        onPressed: () => context.canPop()
                            ? context.pop()
                            : context.go(AppRoutes.loginPath),
                        icon: const Icon(Icons.arrow_back),
                      ),
                      ExcludeSemantics(
                        child: SizedBox.square(
                          dimension: 56,
                          child: DecoratedBox(
                            decoration: const BoxDecoration(
                              color: AppColors.powderLilac,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.mail_outline,
                              color: AppColors.slate,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppDimensions.space24),
                  const Text(
                    'Mot de passe oublié',
                    style: AppTextStyles.pageTitle,
                  ),
                  const SizedBox(height: AppDimensions.space8),
                  const Text(
                    'Retrouver votre accès',
                    style: AppTextStyles.body,
                  ),
                  const SizedBox(height: AppDimensions.space32),
                  const Text(
                    'Saisissez votre adresse universitaire pour demander un lien de réinitialisation.',
                    style: AppTextStyles.body,
                  ),
                  const SizedBox(height: AppDimensions.space32),
                  Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        AppTextField(
                          controller: _emailController,
                          label: 'Adresse universitaire',
                          keyboardType: TextInputType.emailAddress,
                          textInputAction: TextInputAction.done,
                          hintText: 'prenom.nom@edu.uiz.ac.ma',
                          validator: UniversityEmailValidator.validate,
                        ),
                        const SizedBox(height: AppDimensions.space32),
                        AppButton(
                          label: 'Envoyer le lien',
                          onPressed: busy ? null : _submitForm,
                          isLoading: busy,
                        ),
                        if (_result case final result?) ...[
                          const SizedBox(height: AppDimensions.space12),
                          Semantics(
                            liveRegion: true,
                            child: Text(result, style: AppTextStyles.body),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}
