class Worker {
  final String id;
  final String? firstName;
  final String? lastName;
  final int colorSlot;
  final int iconSlot;
  final String? photoDataUrl; // base64 data URL for web
  final List<String> competencyIds;
  final int maxMonthlyHours;
  final double vacationPercentage;
  final bool overtimeAllowed;
  final int maxOvertimeHours;

  const Worker({
    required this.id,
    this.firstName,
    this.lastName,
    required this.colorSlot,
    required this.iconSlot,
    this.photoDataUrl,
    this.competencyIds = const [],
    this.maxMonthlyHours = 160,
    this.vacationPercentage = 1.0,
    this.overtimeAllowed = false,
    this.maxOvertimeHours = 0,
  });

  String get name {
    final parts = [firstName, lastName].where((s) => s != null && s.isNotEmpty).toList();
    return parts.isEmpty ? 'Névtelen' : parts.join(' ');
  }

  Worker copyWith({
    String? firstName,
    String? lastName,
    int? colorSlot,
    int? iconSlot,
    Object? photoDataUrl = _sentinel,
    List<String>? competencyIds,
    int? maxMonthlyHours,
    double? vacationPercentage,
    bool? overtimeAllowed,
    int? maxOvertimeHours,
  }) {
    return Worker(
      id: id,
      firstName: firstName ?? this.firstName,
      lastName: lastName ?? this.lastName,
      colorSlot: colorSlot ?? this.colorSlot,
      iconSlot: iconSlot ?? this.iconSlot,
      photoDataUrl: photoDataUrl == _sentinel
          ? this.photoDataUrl
          : photoDataUrl as String?,
      competencyIds: competencyIds ?? this.competencyIds,
      maxMonthlyHours: maxMonthlyHours ?? this.maxMonthlyHours,
      vacationPercentage: vacationPercentage ?? this.vacationPercentage,
      overtimeAllowed: overtimeAllowed ?? this.overtimeAllowed,
      maxOvertimeHours: maxOvertimeHours ?? this.maxOvertimeHours,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'firstName': firstName,
    'lastName': lastName,
    'colorSlot': colorSlot,
    'iconSlot': iconSlot,
    'photoDataUrl': photoDataUrl,
    'competencyIds': competencyIds,
    'maxMonthlyHours': maxMonthlyHours,
    'vacationPercentage': vacationPercentage,
    'overtimeAllowed': overtimeAllowed,
    'maxOvertimeHours': maxOvertimeHours,
  };

  factory Worker.fromJson(Map<String, dynamic> json) => Worker(
    id: json['id'] as String,
    firstName: json['firstName'] as String?,
    lastName: json['lastName'] as String?,
    colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
    iconSlot: (json['iconSlot'] as num?)?.toInt() ?? 1,
    photoDataUrl: json['photoDataUrl'] as String?,
    competencyIds: (json['competencyIds'] as List<dynamic>?)
            ?.map((e) => e as String)
            .toList() ??
        [],
    maxMonthlyHours: (json['maxMonthlyHours'] as num?)?.toInt() ?? 160,
    vacationPercentage: (json['vacationPercentage'] as num?)?.toDouble() ?? 1.0,
    overtimeAllowed: json['overtimeAllowed'] as bool? ?? false,
    maxOvertimeHours: (json['maxOvertimeHours'] as num?)?.toInt() ?? 0,
  );
}

// Sentinel for nullable copyWith
const Object _sentinel = Object();
