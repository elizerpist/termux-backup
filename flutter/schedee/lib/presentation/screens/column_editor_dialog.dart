import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';

Future<void> showColumnEditorDialog(
  BuildContext context, {
  required String dateKey,
  required String columnId,
  required int columnIndex,
  required VoidCallback onChanged,
}) async {
  final db = AppDatabase.instance;
  final cols = db.getDayColumns(dateKey);
  final col = cols.where((c) => c.id == columnId).firstOrNull;
  if (col == null) return;

  final nameCtrl = TextEditingController(text: col.name);
  int? colorSlot = col.customColorSlot;

  await showDialog(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setDlgState) => AlertDialog(backgroundColor: Colors.white,
        title: Text(
          'Oszlop szerkesztése',
          style: TextStyle(color: AppColors.text),
        ),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(
            controller: nameCtrl,
            style: TextStyle(color: AppColors.text),
            decoration: InputDecoration(
              hintText: 'Oszlop neve',
              hintStyle: TextStyle(color: AppColors.textSecondary),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
            ),
          ),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerLeft,
            child: Text(
              'Szín',
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.text,
              ),
            ),
          ),
          const SizedBox(height: 6),
          SizedBox(width: 260, child: Wrap(
            spacing: 6,
            runSpacing: 6,
            children: getAllColumnColorSlots().map((s) {
              final slot = s['slot'] as int;
              final colors = getColumnGradient(slot);
              final selected = colorSlot == slot;
              return GestureDetector(
                onTap: () => setDlgState(() => colorSlot = selected ? null : slot),
                child: Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: LinearGradient(
                      colors: colors,
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    border: selected
                        ? Border.all(color: Colors.black, width: 2.5)
                        : null,
                  ),
                  child: selected
                      ? const Icon(Icons.check, size: 16, color: Colors.white)
                      : null,
                ),
              );
            }).toList(),
          )),
        ]),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Mégse'),
          ),
          TextButton(
            onPressed: () async {
              Navigator.pop(ctx);
              if (!context.mounted) return;
              final confirm = await showDialog<bool>(
                context: context,
                builder: (c) => AlertDialog(backgroundColor: Colors.white,
                  title: Text(
                    'Oszlop törlése',
                    style: TextStyle(color: AppColors.text),
                  ),
                  content: Text(
                    'Biztosan törlöd ezt az oszlopot? Az összes beosztás benne elveszik.',
                    style: TextStyle(color: AppColors.text),
                  ),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.pop(c, false),
                      child: const Text('Mégse'),
                    ),
                    TextButton(
                      onPressed: () => Navigator.pop(c, true),
                      child: const Text('Törlés', style: TextStyle(color: Colors.red)),
                    ),
                  ],
                ),
              );
              if (confirm == true && context.mounted) {
                await db.removeScheduleColumn(dateKey, columnId);
                onChanged();
              }
            },
            child: const Text('Törlés', style: TextStyle(color: Colors.red)),
          ),
          TextButton(
            onPressed: () async {
              await db.updateColumnName(dateKey, columnId, nameCtrl.text.trim());
              await db.updateColumnColor(dateKey, columnId, colorSlot);
              if (ctx.mounted) Navigator.pop(ctx);
              onChanged();
            },
            child: const Text('Mentés'),
          ),
        ],
      ),
    ),
  );
}
