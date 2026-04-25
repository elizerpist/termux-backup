import '../utils/id_generator.dart';

class WorkerScope {
  final bool everyone;
  final List<String> workerIds;
  final List<String> teamIds;

  const WorkerScope({
    this.everyone = true,
    this.workerIds = const [],
    this.teamIds = const [],
  });

  WorkerScope copyWith({
    bool? everyone,
    List<String>? workerIds,
    List<String>? teamIds,
  }) => WorkerScope(
    everyone: everyone ?? this.everyone,
    workerIds: workerIds ?? this.workerIds,
    teamIds: teamIds ?? this.teamIds,
  );

  Map<String, dynamic> toJson() => {
    'everyone': everyone,
    'workerIds': workerIds,
    'teamIds': teamIds,
  };

  factory WorkerScope.fromJson(Map<String, dynamic> j) => WorkerScope(
    everyone: j['everyone'] as bool? ?? true,
    workerIds: (j['workerIds'] as List?)?.map((e) => e as String).toList() ?? [],
    teamIds: (j['teamIds'] as List?)?.map((e) => e as String).toList() ?? [],
  );
}

class Event {
  final String id;
  String name;
  int colorSlot;
  DateTime startDateTime;
  DateTime endDateTime;
  bool countsAsWorkTime;
  List<String> assignedWorkerIds;
  WorkerScope workerScope;

  Event({
    required this.id,
    required this.name,
    required this.colorSlot,
    required this.startDateTime,
    required this.endDateTime,
    this.countsAsWorkTime = false,
    this.assignedWorkerIds = const [],
    this.workerScope = const WorkerScope(),
  });

  Event copyWith({
    String? name,
    int? colorSlot,
    DateTime? startDateTime,
    DateTime? endDateTime,
    bool? countsAsWorkTime,
    List<String>? assignedWorkerIds,
    WorkerScope? workerScope,
  }) => Event(
    id: id,
    name: name ?? this.name,
    colorSlot: colorSlot ?? this.colorSlot,
    startDateTime: startDateTime ?? this.startDateTime,
    endDateTime: endDateTime ?? this.endDateTime,
    countsAsWorkTime: countsAsWorkTime ?? this.countsAsWorkTime,
    assignedWorkerIds: assignedWorkerIds ?? this.assignedWorkerIds,
    workerScope: workerScope ?? this.workerScope,
  );

  bool occursOnDate(String dateKey) {
    final d = DateTime.parse(dateKey);
    final startDate = DateTime(startDateTime.year, startDateTime.month, startDateTime.day);
    final endDate = DateTime(endDateTime.year, endDateTime.month, endDateTime.day);
    return !d.isBefore(startDate) && !d.isAfter(endDate);
  }

  int get startMins => startDateTime.hour * 60 + startDateTime.minute;
  int get endMins => endDateTime.hour * 60 + endDateTime.minute;

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'colorSlot': colorSlot,
    'startDateTime': startDateTime.toIso8601String(),
    'endDateTime': endDateTime.toIso8601String(),
    'countsAsWorkTime': countsAsWorkTime,
    'assignedWorkerIds': assignedWorkerIds,
    'workerScope': workerScope.toJson(),
  };

  factory Event.fromJson(Map<String, dynamic> j) => Event(
    id: j['id'] as String? ?? generateId(),
    name: j['name'] as String? ?? '',
    colorSlot: (j['colorSlot'] as num?)?.toInt() ?? 0,
    startDateTime: DateTime.tryParse(j['startDateTime'] as String? ?? '') ?? DateTime.now(),
    endDateTime: DateTime.tryParse(j['endDateTime'] as String? ?? '') ?? DateTime.now(),
    countsAsWorkTime: j['countsAsWorkTime'] as bool? ?? false,
    assignedWorkerIds: (j['assignedWorkerIds'] as List?)?.map((e) => e as String).toList() ?? [],
    workerScope: j['workerScope'] != null
        ? WorkerScope.fromJson(j['workerScope'] as Map<String, dynamic>)
        : const WorkerScope(),
  );
}
