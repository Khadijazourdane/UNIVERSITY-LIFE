enum UserRole { student, teacher, administrator }

/// Identity confirmed by the server, without credentials or transport data.
class AuthSession {
  const AuthSession({required this.role, this.expiresAt, this.firstName});

  final UserRole role;
  final DateTime? expiresAt;
  final String? firstName;
}
