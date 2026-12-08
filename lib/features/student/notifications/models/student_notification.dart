class StudentNotification {
  const StudentNotification({
    required this.id,
    required this.title,
    required this.message,
    required this.sentAt,
  });

  factory StudentNotification.fromJson(Map<String, dynamic> json) {
    return StudentNotification(
      id: json['id'] as int,
      title: json['title'] as String,
      message: json['message'] as String,
      sentAt: DateTime.parse(json['sentAt'] as String).toLocal(),
    );
  }

  final int id;
  final String title;
  final String message;
  final DateTime sentAt;
}
