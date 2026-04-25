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
  final double dailyWorkHours;
  final List<String> allowedCardIds;
  final Map<String, int> cardMaxDays;
  final Map<String, double> cardWorkHours;   // munkaérték per card
  final Map<String, double> cardShiftHours;  // műszakérték per card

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
    this.dailyWorkHours = 8.0,
    this.allowedCardIds = const [],
    this.cardMaxDays = const {},
    this.cardWorkHours = const {},
    this.cardShiftHours = const {},
  });

  String get name {
    final parts = [firstName, lastName].where((s) => s != null && s.isNotEmpty).toList();
    return parts.isEmpty ? 'Névtelen' : parts.join(' ');
  }

  /// Card consumption ratio: műszakérték / munkaérték.
  /// E.g. shift=12h, work=4h → 3 cards consumed per day.
  double cardRatio(String cardId) {
    final work = cardWorkHours[cardId] ?? 8.0;
    final shift = cardShiftHours[cardId] ?? 8.0;
    if (work <= 0) return 1.0;
    return shift / work;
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
    double? dailyWorkHours,
    List<String>? allowedCardIds,
    Map<String, int>? cardMaxDays,
    Map<String, double>? cardWorkHours,
    Map<String, double>? cardShiftHours,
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
      dailyWorkHours: dailyWorkHours ?? this.dailyWorkHours,
      allowedCardIds: allowedCardIds ?? this.allowedCardIds,
      cardMaxDays: cardMaxDays ?? this.cardMaxDays,
      cardWorkHours: cardWorkHours ?? this.cardWorkHours,
      cardShiftHours: cardShiftHours ?? this.cardShiftHours,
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
    'dailyWorkHours': dailyWorkHours,
    'allowedCardIds': allowedCardIds,
    'cardMaxDays': cardMaxDays,
    'cardWorkHours': cardWorkHours,
    'cardShiftHours': cardShiftHours,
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
    dailyWorkHours: (json['dailyWorkHours'] as num?)?.toDouble() ?? 8.0,
    allowedCardIds: (json['allowedCardIds'] as List<dynamic>?)
            ?.map((e) => e as String)
            .toList() ??
        [],
    cardMaxDays: (json['cardMaxDays'] as Map<String, dynamic>?)
            ?.map((k, v) => MapEntry(k, (v as num).toInt())) ??
        {},
    cardWorkHours: (json['cardWorkHours'] as Map<String, dynamic>?)
            ?.map((k, v) => MapEntry(k, (v as num).toDouble())) ??
        {},
    cardShiftHours: (json['cardShiftHours'] as Map<String, dynamic>?)
            ?.map((k, v) => MapEntry(k, (v as num).toDouble())) ??
        {},
  );
}

// Sentinel for nullable copyWith
const Object _sentinel = Object();
