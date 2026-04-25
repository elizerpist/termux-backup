import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';

const List<String> _kMonthNames = [
  '', 'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
  'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December',
];

/// Shared month navigation bar used across all modes (calendar, list, kanban, worker).
/// Single source of truth — change here, changes everywhere.
class MonthNavBar extends StatelessWidget {
  final int year;
  final int month;
  final VoidCallback onPrev;
  final VoidCallback onNext;
  final void Function(int year, int month)? onPickMonth;

  const MonthNavBar({
    super.key,
    required this.year,
    required this.month,
    required this.onPrev,
    required this.onNext,
    this.onPickMonth,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
      child: Row(
        children: [
          GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: onPrev,
            child: const SizedBox(
              width: 52, height: 44,
              child: Center(
                child: Text('‹', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: AppColors.textSecondary)),
              ),
            ),
          ),
          Expanded(
            child: GestureDetector(
              onTap: onPickMonth != null ? () => _showPicker(context) : null,
              child: Text(
                '${_kMonthNames[month]} $year',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                  color: AppColors.text,
                ),
              ),
            ),
          ),
          GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: onNext,
            child: const SizedBox(
              width: 52, height: 44,
              child: Center(
                child: Text('›', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: AppColors.textSecondary)),
              ),
            ),
          ),
        ],
      ),
    );
  }

  void _showPicker(BuildContext context) async {
    final initial = DateTime(year, month);
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2020),
      lastDate: DateTime(2040),
      initialDatePickerMode: DatePickerMode.year,
      builder: (ctx, child) => Theme(
        data: Theme.of(ctx).copyWith(
          colorScheme: ColorScheme.light(
            primary: AppColors.primary,
            onPrimary: Colors.white,
            surface: Colors.white,
            onSurface: AppColors.text,
          ),
          dialogBackgroundColor: Colors.white,
        ),
        child: child!,
      ),
    );
    if (picked != null) {
      onPickMonth?.call(picked.year, picked.month);
    }
  }
}
