enum UserRole { student, teacher, administrator }

/// Identity confirmed by the server, without credentials or transport data.
class AuthSession {
  const AuthSession({
    required this.role,
    this.expiresAt,
    this.firstName,
    this.passwordChangeRequired = false,
  });

  final UserRole role;
  final DateTime? expiresAt;
  final String? firstName;
  final bool passwordChangeRequired;
}
