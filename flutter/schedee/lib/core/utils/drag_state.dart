import 'package:flutter/foundation.dart';

class DragState {
  DragState._();
  static final ValueNotifier<String?> draggedWorkerId = ValueNotifier(null);
  static final ValueNotifier<bool> shiftPageDragActive = ValueNotifier(false);
}
