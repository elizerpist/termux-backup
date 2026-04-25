import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:lucide_icons/lucide_icons.dart';
import 'package:animated_reorderable_list/animated_reorderable_list.dart';
import 'package:animated_reorderable_list/src/component/drag_listener.dart';
import '../../core/database/app_database.dart';
import '../../core/models/skill.dart';
import '../../core/models/role_group.dart';
import '../../core/models/shift_group.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/theme/app_colors.dart';
import '../widgets/skill_card.dart';
import 'add_skill_screen.dart';
import 'edit_skill_screen.dart';
import 'worker_section.dart' show AutoScrollZone;
import '../../core/models/tag.dart';
import '../../core/utils/debug_console.dart';
import '../painters/painter_cache.dart';
import '../painters/collapsed_role_card_painter.dart';
import '../painters/collapsed_shift_card_painter.dart';
import '../painters/skill_grid_painter.dart';

// ─── Add Tag Dialog ───────────────────────────────────────────────────────────
Future<void> _showAddTagDialog(BuildContext context, VoidCallback onCreated) async {
  final nameCtrl = TextEditingController();
  int colorSlot = 0;
  await showDialog(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Új tag'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(
            controller: nameCtrl,
            decoration: InputDecoration(
              hintText: 'Tag neve',
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)),
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: getAllTagColorSlots().map((s) {
              final slot = s['slot'] as int;
              final colors = getTagGradient(slot);
              final selected = colorSlot == slot;
              return GestureDetector(
                onTap: () => setState(() => colorSlot = slot),
                child: Container(
                  width: 32, height: 32,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                    border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                  ),
                  child: selected ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
                ),
              );
            }).toList(),
          ),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
          TextButton(
            onPressed: () async {
              if (nameCtrl.text.trim().isEmpty) {
                ScaffoldMessenger.of(ctx).showSnackBar(
                  const SnackBar(content: Text('Kérlek add meg a tag nevét!')),
                );
                return;
              }
              await AppDatabase.instance.createTag(
                name: nameCtrl.text.trim(),
                colorSlot: colorSlot,
              );
              if (ctx.mounted) Navigator.pop(ctx);
              onCreated();
            },
            child: const Text('Létrehozás'),
          ),
        ],
      ),
    ),
  );
}

// ─── Edit Tag Dialog (with integrated delete button) ─────────────────────────
Future<void> _showEditTagDialog(BuildContext context, Tag tag, VoidCallback onUpdated) async {
  final nameCtrl = TextEditingController(text: tag.name);
  int colorSlot = tag.colorSlot;
  await showDialog(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setDlgState) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Tag szerkesztése'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(
            controller: nameCtrl,
            decoration: InputDecoration(
              hintText: 'Tag neve',
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)),
            ),
          ),
          const SizedBox(height: 12),
          const Align(
            alignment: Alignment.centerLeft,
            child: Text('Szín', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: getAllTagColorSlots().map((s) {
              final slot = s['slot'] as int;
              final colors = getTagGradient(slot);
              final selected = colorSlot == slot;
              return GestureDetector(
                onTap: () => setDlgState(() => colorSlot = slot),
                child: Container(
                  width: 32, height: 32,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                    border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                  ),
                  child: selected ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
                ),
              );
            }).toList(),
          ),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
          // Delete button integrated into edit dialog
          TextButton(
            onPressed: () async {
              Navigator.pop(ctx);
              if (!context.mounted) return;
              final confirm = await showDialog<bool>(
                context: context,
                builder: (c) => AlertDialog(backgroundColor: Colors.white,
                  title: const Text('Tag törlése'),
                  content: Text('Biztosan törlöd a(z) "${tag.name}" taget? Ez eltávolítja az összes skillről.'),
                  actions: [
                    TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Mégse')),
                    TextButton(
                      onPressed: () => Navigator.pop(c, true),
                      child: const Text('Törlés', style: TextStyle(color: Colors.red)),
                    ),
                  ],
                ),
              );
              if (confirm == true && context.mounted) {
                await AppDatabase.instance.deleteTag(tag.id);
                onUpdated();
              }
            },
            child: const Text('Törlés', style: TextStyle(color: Colors.red)),
          ),
          TextButton(
            onPressed: () async {
              if (nameCtrl.text.trim().isEmpty) {
                ScaffoldMessenger.of(ctx).showSnackBar(
                  const SnackBar(content: Text('Kérlek add meg a tag nevét!')),
                );
                return;
              }
              await AppDatabase.instance.updateTag(
                tag.id,
                name: nameCtrl.text.trim(),
                colorSlot: colorSlot,
              );
              if (ctx.mounted) Navigator.pop(ctx);
              onUpdated();
            },
            child: const Text('Mentés'),
          ),
        ],
      ),
    ),
  );
}

// ─── Add Shift Dialog ─────────────────────────────────────────────────────────
Future<void> _showAddShiftDialog(BuildContext context, VoidCallback onCreated) async {
  final nameCtrl = TextEditingController();
  int colorSlot = 0;
  final shiftBreaks = <ShiftBreak>[];
  await showDialog(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Új shift mappa'),
        content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(
            controller: nameCtrl,
            decoration: InputDecoration(
              hintText: 'Shift neve',
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)),
            ),
          ),
          const SizedBox(height: 12),
          const Align(alignment: Alignment.centerLeft,
              child: Text('Szín', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600))),
          const SizedBox(height: 6),
          SizedBox(width: 260, child: Wrap(
            spacing: 5, runSpacing: 5,
            children: getAllShiftColorSlots().map((s) {
              final slot = s['slot'] as int;
              final shiftColor = getShiftColor(slot);
              final selected = colorSlot == slot;
              return GestureDetector(
                onTap: () => setState(() => colorSlot = slot),
                child: Container(
                  width: 30, height: 30,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: shiftColor,
                    border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                  ),
                  child: selected ? const Icon(Icons.check, size: 14, color: Colors.white) : null,
                ),
              );
            }).toList(),
          )),
          const SizedBox(height: 16),
          ..._buildBreakRows(ctx, shiftBreaks, setState),
        ])),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
          TextButton(
            onPressed: () async {
              if (nameCtrl.text.trim().isEmpty) return;
              await AppDatabase.instance.createShift(
                name: nameCtrl.text.trim(),
                colorSlot: colorSlot,
                breaks: shiftBreaks,
              );
              if (ctx.mounted) Navigator.pop(ctx);
              onCreated();
            },
            child: const Text('Létrehozás'),
          ),
        ],
      ),
    ),
  );
}

/// Shared break editor rows for shift create/edit dialogs.
List<Widget> _buildBreakRows(BuildContext ctx, List<ShiftBreak> breaks, void Function(void Function()) setState) {
  return [
    Row(
      children: [
        const Text('Szünetek', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
        const Spacer(),
        GestureDetector(
          onTap: () => setState(() => breaks.add(const ShiftBreak(startMins: 720, durationMins: 30))),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: Colors.blue.shade50,
              borderRadius: BorderRadius.circular(6),
            ),
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.add, size: 14, color: Colors.blue),
                SizedBox(width: 2),
                Text('Hozzáadás', style: TextStyle(fontSize: 11, color: Colors.blue)),
              ],
            ),
          ),
        ),
      ],
    ),
    for (int i = 0; i < breaks.length; i++) ...[
      const SizedBox(height: 8),
      Row(
        children: [
          GestureDetector(
            onTap: () async {
              final picked = await showTimePicker(
                context: ctx,
                initialTime: TimeOfDay(
                  hour: breaks[i].startMins ~/ 60,
                  minute: breaks[i].startMins % 60,
                ),
              );
              if (picked != null) {
                setState(() => breaks[i] = ShiftBreak(
                  startMins: picked.hour * 60 + picked.minute,
                  durationMins: breaks[i].durationMins,
                ));
              }
            },
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                border: Border.all(color: Colors.grey.shade400),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                '${(breaks[i].startMins ~/ 60).toString().padLeft(2, '0')}:${(breaks[i].startMins % 60).toString().padLeft(2, '0')}',
                style: const TextStyle(fontSize: 14),
              ),
            ),
          ),
          const SizedBox(width: 8),
          DropdownButton<int>(
            value: breaks[i].durationMins,
            underline: const SizedBox(),
            isDense: true,
            items: const [
              DropdownMenuItem(value: 15, child: Text('15p')),
              DropdownMenuItem(value: 20, child: Text('20p')),
              DropdownMenuItem(value: 30, child: Text('30p')),
              DropdownMenuItem(value: 45, child: Text('45p')),
              DropdownMenuItem(value: 60, child: Text('60p')),
            ],
            onChanged: (v) => setState(() => breaks[i] = ShiftBreak(
              startMins: breaks[i].startMins,
              durationMins: v!,
            )),
          ),
          const Spacer(),
          GestureDetector(
            onTap: () => setState(() => breaks.removeAt(i)),
            child: const Icon(Icons.close, size: 18, color: Colors.red),
          ),
        ],
      ),
    ],
  ];
}

// ─── Role BigBox ──────────────────────────────────────────────────────────────
class _RoleBigBox extends StatelessWidget {
  final RoleGroup role;
  final List<Skill> members;
  final VoidCallback onCollapse;
  final VoidCallback onEditRole;
  final VoidCallback onDeleteRole;
  final void Function(Skill) onEditSkill;
  final int listIndex;
  final bool hovering;
  final Key? containerKey;
  final GlobalKey? gridKey;
  final GlobalKey Function(String skillId)? cellKeyProvider;
  final GlobalKey Function(String skillId)? memberWidgetKeyProvider;
  final void Function(Skill)? onSkillDragStarted;
  final void Function(DraggableDetails, Skill)? onSkillDragEnd;

  const _RoleBigBox({super.key,
    required this.role,
    required this.members,
    required this.onCollapse,
    required this.onEditRole,
    required this.onDeleteRole,
    required this.onEditSkill,
    required this.listIndex,
    this.hovering = false,
    this.containerKey,
    this.gridKey,
    this.cellKeyProvider,
    this.memberWidgetKeyProvider,
    this.onSkillDragStarted,
    this.onSkillDragEnd,
  });

  @override
  Widget build(BuildContext context) {
    final roleGrad = getRoleAvatarGradient(role.colorSlot);
    final roleColor = getRoleColor(role.colorSlot);
    // No DragTarget here — handled externally (identical to _TeamBigBox pattern).
    // bottom margin kivéve innen — a DragTarget fölötti Padding wrapper adja,
    // hogy a padding területre ejtés ne essen bele a role DragTarget-be.
    return Stack(
      children: [
        AnimatedContainer(
          key: containerKey,
          duration: const Duration(milliseconds: 150),
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            gradient: LinearGradient(colors: roleGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Role header — tap to collapse
              GestureDetector(
                onTap: onCollapse,
                behavior: HitTestBehavior.opaque,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  child: Row(children: [
                    // Folder icon — outside drag listener for reliable tap
                    GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: onCollapse,
                      child: const SizedBox(
                        width: 36, height: 36,
                        child: Center(child: Icon(LucideIcons.folderOpen, size: 15, color: Colors.white70)),
                      ),
                    ),
                    Expanded(
                      child: ReorderableDragStartListener(
                        index: listIndex,
                        child: Row(children: [
                          const Icon(Icons.drag_indicator, size: 18, color: Colors.white54),
                          const SizedBox(width: 6),
                          const Icon(Icons.workspaces_outlined, size: 18, color: Colors.white),
                          const SizedBox(width: 8),
                          Expanded(child: Text(role.name,
                              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Colors.white),
                              maxLines: 1, overflow: TextOverflow.ellipsis)),
                          Text('${members.length} skill', style: const TextStyle(fontSize: 12, color: Colors.white70)),
                          const SizedBox(width: 8),
                        ]),
                      ),
                    ),
                    GestureDetector(
                      onTap: onEditRole,
                      behavior: HitTestBehavior.opaque,
                      child: const Padding(padding: EdgeInsets.all(4), child: Icon(Icons.edit_outlined, size: 16, color: Colors.white70)),
                    ),
                    const SizedBox(width: 4),
                    GestureDetector(
                      onTap: onDeleteRole,
                      behavior: HitTestBehavior.opaque,
                      child: const Padding(padding: EdgeInsets.all(4), child: Icon(Icons.delete_outline, size: 16, color: Colors.white70)),
                    ),
                    const SizedBox(width: 4),
                  ]),
                ),
              ),
              // Skills grid — AnimatedPositioned (same as TeamBigBox)
              if (members.isEmpty)
                const Padding(
                  padding: EdgeInsets.fromLTRB(12, 8, 12, 12),
                  child: Center(child: Text('Húzz ide skillt',
                      style: TextStyle(color: Colors.white70, fontSize: 12))),
                )
              else
                Padding(
                  padding: const EdgeInsets.all(8),
                  child: Container(
                    key: gridKey,
                    child: LayoutBuilder(
                      builder: (ctx, box) {
                        const cols = 3;
                        const spacing = 6.0;
                        const cellH = 135.0;
                        final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                        final rowCount = (members.length / cols).ceil();
                        final totalH = rowCount > 0
                            ? rowCount * (cellH + spacing) - spacing
                            : 0.0;
                        return SizedBox(
                          height: totalH,
                          child: Stack(
                            children: members.asMap().entries.map((e) {
                              final i = e.key;
                              final skill = e.value;
                              final Key itemKey = memberWidgetKeyProvider?.call(skill.id)
                                  ?? ValueKey('rm-${role.id}-${skill.id}');
                              final left = (i % cols) * (cellW + spacing);
                              final top = (i ~/ cols) * (cellH + spacing);
                              return AnimatedPositioned(
                                key: ValueKey('rm-pos-${role.id}-${skill.id}'),
                                duration: const Duration(milliseconds: 200),
                                curve: Curves.easeOut,
                                left: left, top: top,
                                width: cellW, height: cellH,
                                child: _DraggableSkillCell(
                                  key: itemKey,
                                  skill: skill,
                                  onEditSkill: onEditSkill,
                                  cellKey: cellKeyProvider?.call(skill.id),
                                  onDragStarted: onSkillDragStarted != null ? () => onSkillDragStarted!(skill) : null,
                                  onDragEnd: onSkillDragEnd != null ? (d) => onSkillDragEnd!(d, skill) : null,
                                ),
                              );
                            }).toList(),
                          ),
                        );
                      },
                    ),
                  ),
                ),
            ],
          ),
        ),
        // Foreground border overlay: painted AFTER children so it appears on top
        // of the header gradient (Flutter paints BoxDecoration border before children).
        Positioned.fill(
          child: IgnorePointer(
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 150),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                border: hovering
                    ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
                    : Border.all(color: roleColor.withOpacity(0.25)),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

// ─── Small rounded-square skill avatar with optional tag badge ───────────────
class _SkillAvatar extends StatelessWidget {
  final Skill skill;
  final double size;
  final bool showBadge;
  const _SkillAvatar({required this.skill, this.size = 30, this.showBadge = false});

  @override
  Widget build(BuildContext context) {
    final avatarGrad = getSkillAvatarGradient(skill.colorSlot);
    final icon = getIconData(skill.iconSlot);
    final tag = showBadge ? AppDatabase.instance.getSkillTag(skill.id) : null;
    final badgeSize = (size * 0.35).clamp(8.0, 20.0);
    return Stack(
      clipBehavior: Clip.none,
      children: [
        Container(
          width: size, height: size,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(size * 0.25),
            gradient: LinearGradient(colors: avatarGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
          ),
          child: Center(child: Icon(icon, size: size * 0.4, color: Colors.white)),
        ),
        if (tag != null)
          Positioned(
            bottom: -badgeSize * 0.25, right: -badgeSize * 0.25,
            child: Container(
              width: badgeSize, height: badgeSize,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: LinearGradient(
                  colors: getTagGradient(tag.colorSlot),
                  begin: Alignment.topLeft, end: Alignment.bottomRight,
                ),
                border: Border.all(color: Colors.white, width: 1.5),
              ),
              child: Center(child: Icon(Icons.local_offer, size: badgeSize * 0.45, color: Colors.white)),
            ),
          ),
      ],
    );
  }
}

/// Role avatar — rounded square, identical shape to _SkillAvatar but with role gradient & icon.
class _RoleAvatar extends StatelessWidget {
  final RoleGroup role;
  final double size;
  const _RoleAvatar({required this.role, this.size = 30});

  @override
  Widget build(BuildContext context) {
    final avatarGrad = getRoleAvatarGradient(role.colorSlot);
    return Container(
      width: size, height: size,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(size * 0.25),
        gradient: LinearGradient(colors: avatarGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
      ),
      child: Center(child: Icon(Icons.workspaces_outlined, size: size * 0.4, color: Colors.white)),
    );
  }
}

// ─── Collapsed role card (identical structure to _CollapsedTeamCard) ──────────
class _CollapsedRoleCard extends StatefulWidget {
  final RoleGroup role;
  final List<Skill> members;
  final VoidCallback onExpand;
  final void Function(Skill)? onSkillDrop;
  final int? listIndex;
  final bool hovering;
  final GlobalKey? containerKey;
  final VoidCallback? onDragStarted;
  final void Function(DraggableDetails)? onDragEnd;

  const _CollapsedRoleCard({super.key,
    required this.role,
    required this.members,
    required this.onExpand,
    this.listIndex,
    this.onSkillDrop,
    this.hovering = false,
    this.containerKey,
    this.onDragStarted,
    this.onDragEnd,
  });

  @override
  State<_CollapsedRoleCard> createState() => _CollapsedRoleCardState();
}

class _CollapsedRoleCardState extends State<_CollapsedRoleCard> {
  int _page = 0;

  int get _totalPages =>
      widget.members.isEmpty ? 1 : ((widget.members.length + 8) ~/ 9).clamp(1, 999);

  @override
  void didUpdateWidget(_CollapsedRoleCard old) {
    super.didUpdateWidget(old);
    final mx = _totalPages - 1;
    if (_page > mx) setState(() => _page = mx);
  }

  /// Adaptive avatar grid — identical logic to _CollapsedTeamCard._workersPage
  Widget _skillsPage(int page) {
    final start = page * 9;
    final end = (start + 9).clamp(0, widget.members.length);
    final ss = widget.members.sublist(start, end);
    final count = ss.length;
    final cols = count <= 2 ? count.clamp(1, 2) : count == 3 ? 3 : count == 4 ? 2 : 3;
    final rows = <List<Skill>>[];
    for (int i = 0; i < ss.length; i += cols) {
      rows.add(ss.sublist(i, (i + cols).clamp(0, ss.length)));
    }
    return LayoutBuilder(builder: (ctx, c) {
      const cap = 60.0;
      final mw = c.maxWidth > 0 ? ((c.maxWidth - 4) / cols - 4).clamp(10.0, cap) : 30.0;
      final mh = c.maxHeight > 0 && rows.isNotEmpty ? ((c.maxHeight - 4) / rows.length - 4).clamp(10.0, cap) : 30.0;
      final sz = min(mw, mh);
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: rows.map((row) => Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: row.map((s) => Padding(
              padding: const EdgeInsets.all(2),
              child: _SkillAvatar(skill: s, size: sz, showBadge: true),
            )).toList(),
          )).toList(),
        ),
      );
    });
  }

  Widget _dots(int total) => Wrap(
    alignment: WrapAlignment.center,
    spacing: 4,
    children: List.generate(total, (i) => Container(
      width: 5, height: 5,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: i == _page ? const Color(0xFF2ECDC4) : const Color(0xFFCCCCCC),
      ),
    )),
  );

  @override
  Widget build(BuildContext context) {
    final roleGrad = getRoleAvatarGradient(widget.role.colorSlot);
    final total = _totalPages;

    final screenW = MediaQuery.of(context).size.width;
    final cardW = (screenW - 24.0 - 12.0) / 3;
    final cardH = cardW * 128.0 / 90.0;

    List<AvatarData> _pageAvatars(int page) {
      final start = page * 9;
      final end = (start + 9).clamp(0, widget.members.length);
      return widget.members.sublist(start, end).map((s) => AvatarData(
        gradient: getSkillAvatarGradient(s.colorSlot),
        iconData: getIconData(s.iconSlot),
      )).toList();
    }

    Widget card(bool localHovering, {bool showBorder = true, GlobalKey? wrapKey}) => GestureDetector(
      key: wrapKey,
      onTapUp: (details) {
        if (details.localPosition.dy < 30) {
          widget.onExpand?.call();
        } else {
          setState(() => _page = (_page + 1) % total);
        }
      },
      child: RepaintBoundary(
        child: CustomPaint(
          painter: CollapsedRoleCardPainter(
            roleName: widget.role.name,
            headerGrad: roleGrad,
            avatars: _pageAvatars(_page),
            currentPage: _page,
            totalPages: total,
            hoverHighlight: (showBorder && (localHovering || widget.hovering)),
          ),
          size: Size(cardW, cardH),
        ),
      ),
    );

    // Ghost: same size as card, no border overlay
    final ghost = Material(
      type: MaterialType.transparency,
      child: SizedBox(
        width: cardW, height: cardH,
        child: Opacity(opacity: 0.88, child: card(false, showBorder: false)),
      ),
    );

    return LongPressDraggable<RoleGroup>(
      data: widget.role,
      delay: const Duration(milliseconds: 350),
      onDragStarted: () { setState(() {}); widget.onDragStarted?.call(); },
      onDragEnd: (d) { setState(() {}); widget.onDragEnd?.call(d); },
      onDraggableCanceled: (_, __) => setState(() {}),
      feedback: ghost,
      childWhenDragging: Opacity(opacity: 0, child: card(false)),
      child: DragTarget<Skill>(
        onWillAcceptWithDetails: (d) => widget.onSkillDrop != null,
        onAcceptWithDetails: (d) => widget.onSkillDrop?.call(d.data),
        builder: (ctx, sc, _) => card(sc.isNotEmpty, wrapKey: widget.containerKey),
      ),
    );
  }
}

// ─── Role card inside a shift (identical structure to collapsed card) ─────────
class _ShiftRoleCard extends StatefulWidget {
  final RoleGroup role;
  final List<Skill> skills;
  final VoidCallback onExpand;
  final void Function(Skill)? onSkillDrop;

  const _ShiftRoleCard({super.key, required this.role, required this.skills, required this.onExpand, this.onSkillDrop});

  @override
  State<_ShiftRoleCard> createState() => _ShiftRoleCardState();
}

class _ShiftRoleCardState extends State<_ShiftRoleCard> {
  int _page = 0;

  int get _totalPages =>
      widget.skills.isEmpty ? 1 : ((widget.skills.length + 8) ~/ 9).clamp(1, 999);

  @override
  void didUpdateWidget(_ShiftRoleCard old) {
    super.didUpdateWidget(old);
    final mx = _totalPages - 1;
    if (_page > mx) setState(() => _page = mx);
  }

  Widget _skillsPage(int page) {
    final start = page * 9;
    final end = (start + 9).clamp(0, widget.skills.length);
    final ss = widget.skills.sublist(start, end);
    final count = ss.length;
    final cols = count <= 2 ? count.clamp(1, 2) : count == 3 ? 3 : count == 4 ? 2 : 3;
    final rows = <List<Skill>>[];
    for (int i = 0; i < ss.length; i += cols) {
      rows.add(ss.sublist(i, (i + cols).clamp(0, ss.length)));
    }
    return LayoutBuilder(builder: (ctx, c) {
      const cap = 60.0;
      final mw = c.maxWidth > 0 ? ((c.maxWidth - 4) / cols - 4).clamp(10.0, cap) : 30.0;
      final mh = c.maxHeight > 0 && rows.isNotEmpty ? ((c.maxHeight - 4) / rows.length - 4).clamp(10.0, cap) : 30.0;
      final sz = min(mw, mh);
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: rows.map((row) => Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: row.map((s) => Padding(
              padding: const EdgeInsets.all(2),
              child: _SkillAvatar(skill: s, size: sz, showBadge: true),
            )).toList(),
          )).toList(),
        ),
      );
    });
  }

  Widget _dots(int total) => Wrap(
    alignment: WrapAlignment.center,
    spacing: 4,
    children: List.generate(total, (i) => Container(
      width: 5, height: 5,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: i == _page ? const Color(0xFF2ECDC4) : const Color(0xFFCCCCCC),
      ),
    )),
  );

  @override
  Widget build(BuildContext context) {
    final roleGrad = getRoleAvatarGradient(widget.role.colorSlot);
    final total = _totalPages;

    Widget cardContent(bool hovering) => Stack(children: [
      AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(12),
          boxShadow: const [BoxShadow(color: Color(0x14000000), offset: Offset(0, 1), blurRadius: 3)],
        ),
        child: Column(children: [
          Container(
            height: 30,
            decoration: BoxDecoration(
              gradient: LinearGradient(colors: roleGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
            ),
            child: Row(children: [
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 5),
                child: Icon(Icons.drag_indicator, size: 13, color: Colors.white54),
              ),
              const Icon(LucideIcons.folder, size: 10, color: Colors.white54),
              const SizedBox(width: 3),
              const Icon(Icons.workspaces_outlined, size: 11, color: Colors.white70),
              const SizedBox(width: 4),
              Expanded(child: GestureDetector(
                onTap: widget.onExpand,
                behavior: HitTestBehavior.opaque,
                child: Text(widget.role.name,
                  style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white),
                  maxLines: 1, overflow: TextOverflow.ellipsis),
              )),
            ]),
          ),
          Expanded(
            child: GestureDetector(
              onTap: () => setState(() => _page = (_page + 1) % total),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(6, 6, 6, 4),
                child: Column(children: [
                  Expanded(child: _skillsPage(_page)),
                  if (total > 1) ...[const SizedBox(height: 3), _dots(total)],
                ]),
              ),
            ),
          ),
        ]),
      ),
      Positioned.fill(
        child: IgnorePointer(
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 150),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: hovering
                  ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
                  : Border.all(color: const Color(0xFFEEEEEE)),
            ),
          ),
        ),
      ),
    ]);

    return DragTarget<Skill>(
      onWillAcceptWithDetails: (_) => widget.onSkillDrop != null,
      onAcceptWithDetails: (d) => widget.onSkillDrop?.call(d.data),
      builder: (ctx, candidates, _) => cardContent(candidates.isNotEmpty),
    );
  }
}

// ─── Role box inside a shift (expanded, box design) ───────────────────────────
class _ShiftRoleBoxOpen extends StatelessWidget {
  final RoleGroup role;
  final List<Skill> skills;
  final VoidCallback onCollapse;
  final VoidCallback? onEdit;
  final VoidCallback? onDelete;
  final void Function(Skill)? onSkillDrop;
  final void Function(Skill)? onEditSkill;
  final GlobalKey? gridKey;
  final GlobalKey? containerKey;
  final GlobalKey Function(String skillId)? cellKeyProvider;
  final GlobalKey Function(String skillId)? memberWidgetKeyProvider;
  final void Function(Skill)? onSkillDragStarted;
  final void Function(DraggableDetails, Skill)? onSkillDragEnd;
  final String? draggingSkillId;

  const _ShiftRoleBoxOpen({super.key,
    required this.role,
    required this.skills,
    required this.onCollapse,
    this.onEdit,
    this.onDelete,
    this.onSkillDrop,
    this.onEditSkill,
    this.gridKey,
    this.containerKey,
    this.cellKeyProvider,
    this.memberWidgetKeyProvider,
    this.onSkillDragStarted,
    this.onSkillDragEnd,
    this.draggingSkillId,
  });

  @override
  Widget build(BuildContext context) {
    final roleGrad = getRoleAvatarGradient(role.colorSlot);
    final roleColor = getRoleColor(role.colorSlot);

    return DragTarget<Skill>(
      onWillAcceptWithDetails: (d) {
        final already = skills.any((s) => s.id == d.data.id);
        final result = !already;
        DebugConsole.log('🎯 ShiftRoleBox[${role.name}] onWillAccept "${d.data.name}" already=$already → $result');
        return result;
      },
      onAcceptWithDetails: (d) {
        DebugConsole.log('🎯 ShiftRoleBox[${role.name}] ACCEPT "${d.data.name}"');
        onSkillDrop?.call(d.data);
      },
      builder: (ctx, candidates, _) {
        final hovering = candidates.isNotEmpty;
        return AnimatedContainer(
          key: containerKey,
          duration: const Duration(milliseconds: 150),
          margin: const EdgeInsets.only(bottom: 8),
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            gradient: LinearGradient(colors: roleGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
            borderRadius: BorderRadius.circular(10),
            border: hovering
                ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
                : Border.all(color: roleColor.withValues(alpha: 0.25)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GestureDetector(
                onTap: onCollapse,
                behavior: HitTestBehavior.opaque,
                child: Container(
                  padding: const EdgeInsets.fromLTRB(10, 8, 4, 6),
                  child: Row(children: [
                    const SizedBox(
                      width: 30, height: 30,
                      child: Center(child: Icon(LucideIcons.folderOpen, size: 13, color: Colors.white70)),
                    ),
                    const Icon(Icons.workspaces_outlined, size: 14, color: Colors.white),
                    const SizedBox(width: 6),
                    Expanded(child: Text(role.name, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white))),
                    Text('${skills.length} skill', style: const TextStyle(fontSize: 10, color: Colors.white70)),
                    if (onEdit != null) ...[
                      const SizedBox(width: 8),
                      GestureDetector(onTap: onEdit, child: const Icon(Icons.edit_outlined, size: 14, color: Colors.white70)),
                    ],
                    if (onDelete != null) ...[
                      const SizedBox(width: 8),
                      GestureDetector(onTap: onDelete, child: const Icon(Icons.delete_outline, size: 14, color: Colors.white70)),
                    ],
                    const SizedBox(width: 4),
                  ]),
                ),
              ),
              if (skills.isEmpty)
                Padding(
                  padding: const EdgeInsets.fromLTRB(8, 0, 8, 8),
                  child: Center(child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text('Húzz ide skillt', style: TextStyle(color: hovering ? AppColors.primary : Colors.white70, fontSize: 11)),
                  )),
                )
              else
                Padding(
                  padding: const EdgeInsets.fromLTRB(8, 0, 8, 8),
                  child: Container(
                    key: gridKey,
                    child: LayoutBuilder(
                      builder: (ctx2, box) {
                        const cols = 3;
                        const spacing = 6.0;
                        const cellH = 135.0;
                        final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                        final rowCount = (skills.length / cols).ceil();
                        final totalH = rowCount > 0 ? rowCount * (cellH + spacing) - spacing : 0.0;
                        return SizedBox(
                          height: totalH,
                          child: Stack(
                            children: skills.asMap().entries.map((e) {
                              final i = e.key;
                              final skill = e.value;
                              final Key itemKey = memberWidgetKeyProvider?.call(skill.id)
                                  ?? ValueKey('srm-${role.id}-${skill.id}');
                              final left = (i % cols) * (cellW + spacing);
                              final top = (i ~/ cols) * (cellH + spacing);
                              return AnimatedPositioned(
                                key: ValueKey('srm-pos-${role.id}-${skill.id}'),
                                duration: const Duration(milliseconds: 200),
                                curve: Curves.easeOut,
                                left: left, top: top,
                                width: cellW, height: cellH,
                                child: _DraggableSkillCell(
                                      key: itemKey,
                                      skill: skill,
                                      onEditSkill: onEditSkill ?? (_) {},
                                      cellKey: cellKeyProvider?.call(skill.id),
                                      onDragStarted: onSkillDragStarted != null ? () => onSkillDragStarted!(skill) : null,
                                      onDragEnd: onSkillDragEnd != null ? (d) => onSkillDragEnd!(d, skill) : null,
                                    ),
                              );
                            }).toList(),
                          ),
                        );
                      },
                    ),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

// ─── Skill cell in shift (drag-only removal, no X button) ─────────────────────

// ─── Shift BigBox ─────────────────────────────────────────────────────────────
/// Accepts drops of both [Skill] and [RoleGroup] via DragTarget<Object>.
class _ShiftBigBox extends StatelessWidget {
  final ShiftGroup shift;
  final List<Skill> skills;
  final List<RoleGroup> roleGroups;
  final Map<String, List<Skill>> roleSkillsMap;
  final Set<String> shiftCollapsedRoles;
  final VoidCallback onCollapse;
  final VoidCallback onEdit;
  final VoidCallback onDelete;
  final void Function(Skill) onSkillDrop;
  final void Function(RoleGroup) onRoleDrop;
  final void Function(Skill, String roleId)? onSkillDropOnRole;
  final void Function(String roleId)? onCollapseRole;
  final void Function(String roleId)? onExpandRole;
  final void Function(RoleGroup)? onEditRole;
  final void Function(RoleGroup)? onDeleteRole;
  final void Function(Skill)? onEditSkill;
  final int listIndex;
  final void Function(Skill)? onSkillDragStarted;
  final void Function(DraggableDetails, Skill)? onSkillDragEnd;
  final void Function(int oldIndex, int newIndex)? onSkillReorderInShift;
  final GlobalKey? containerKey;
  final VoidCallback? onSkillDragAccepted;
  final GlobalKey? shiftGridKey;
  final GlobalKey Function(String skillId)? cellKeyProvider;
  final GlobalKey Function(String skillId)? memberWidgetKeyProvider;
  /// The skill being dragged from this shift, when it has left the grid (offstage).
  /// Used to keep the LongPressDraggable alive in an Offstage widget inside this box.
  final Skill? offstageSkill;
  /// ID of the shift skill currently hovered by the drag ghost (for merge highlight).
  final String? hoveredSkillId;
  /// Key providers for role skill grids inside this shift (reorder animation).
  final GlobalKey Function(String roleId)? roleGridKeyProvider;
  final GlobalKey Function(String roleId)? roleFolderBoxKeyProvider;
  final GlobalKey Function(String skillId)? roleCellKeyProvider;
  final GlobalKey Function(String skillId)? roleMemberWidgetKeyProvider;
  /// Role-specific drag callbacks for skills inside roles in this shift.
  final void Function(Skill skill, String roleId)? onRoleSkillDragStarted;
  final void Function(DraggableDetails details, Skill skill, String roleId)? onRoleSkillDragEnd;
  /// ID of the currently dragging skill (to hide original during drag).
  final String? draggingSkillId;
  /// When true, the shift DragTarget rejects skill drops (let drag-end handler decide).
  final bool isDraggingFromRole;
  /// Manual border highlight when pointer is over this shift during a role drag
  /// (DragTarget rejects role drags, so we use pointer-based detection instead).
  final bool pointerHighlight;
  /// Skill being dragged from a role in this shift, when ghost left the role box.
  /// Rendered in Offstage to keep LongPressDraggable alive while the role box shrinks.
  final Skill? offstageRoleSkill;
  final void Function(Skill)? offstageRoleSkillDragStarted;
  final void Function(DraggableDetails, Skill)? offstageRoleSkillDragEnd;
  const _ShiftBigBox({super.key,
    required this.shift,
    required this.skills,
    required this.roleGroups,
    required this.roleSkillsMap,
    required this.shiftCollapsedRoles,
    required this.onCollapse,
    required this.onEdit,
    required this.onDelete,
    required this.onSkillDrop,
    required this.onRoleDrop,
    required this.listIndex,
    this.onSkillDropOnRole,
    this.onCollapseRole,
    this.onExpandRole,
    this.onEditRole,
    this.onDeleteRole,
    this.onEditSkill,
    this.onSkillDragStarted,
    this.onSkillDragEnd,
    this.onSkillReorderInShift,
    this.containerKey,
    this.onSkillDragAccepted,
    this.shiftGridKey,
    this.cellKeyProvider,
    this.memberWidgetKeyProvider,
    this.offstageSkill,
    this.hoveredSkillId,
    this.roleGridKeyProvider,
    this.roleFolderBoxKeyProvider,
    this.roleCellKeyProvider,
    this.roleMemberWidgetKeyProvider,
    this.onRoleSkillDragStarted,
    this.onRoleSkillDragEnd,
    this.draggingSkillId,
    this.isDraggingFromRole = false,
    this.pointerHighlight = false,
    this.offstageRoleSkill,
    this.offstageRoleSkillDragStarted,
    this.offstageRoleSkillDragEnd,
  });

  @override
  Widget build(BuildContext context) {
    final shiftGrad = getShiftAvatarGradient(shift.colorSlot);
    final shiftColor = getShiftColor(shift.colorSlot);
    final total = skills.length + roleGroups.length;
    final closedRoles = roleGroups.where((r) => shiftCollapsedRoles.contains(r.id)).toList();
    final openRoles = roleGroups.where((r) => !shiftCollapsedRoles.contains(r.id)).toList();
    DebugConsole.log('_ShiftBigBox.build  shift=${shift.name}  skills=[${skills.map((s) => s.name).join(", ")}]');

    return DragTarget<Object>(
      onWillAcceptWithDetails: (d) {
        if (d.data is Skill) {
          final s = d.data as Skill;
          final isFromRole = isDraggingFromRole;
          final inLoose = skills.any((sk) => sk.id == s.id);
          final inRole = roleSkillsMap.values.any((m) => m.any((sk) => sk.id == s.id));
          if (isFromRole) {
            DebugConsole.log('🎯 ShiftBox[${shift.name}] onWillAccept "${s.name}" REJECT: isDraggingFromRole');
            return false;
          }
          if (inLoose) {
            DebugConsole.log('🎯 ShiftBox[${shift.name}] onWillAccept "${s.name}" REJECT: already loose in shift');
            return false;
          }
          if (inRole) {
            DebugConsole.log('🎯 ShiftBox[${shift.name}] onWillAccept "${s.name}" REJECT: in role inside shift');
            return false;
          }
          DebugConsole.log('🎯 ShiftBox[${shift.name}] onWillAccept "${s.name}" ACCEPT: not in this shift');
          return true;
        }
        if (d.data is RoleGroup) {
          final result = AppDatabase.instance.getRoleShift((d.data as RoleGroup).id) != shift.id;
          DebugConsole.log('🎯 ShiftBox[${shift.name}] onWillAccept ROLE "${(d.data as RoleGroup).name}" → $result');
          return result;
        }
        return false;
      },
      onAcceptWithDetails: (d) {
        if (d.data is Skill) {
          DebugConsole.log('🎯 ShiftBox[${shift.name}] ACCEPT SKILL "${(d.data as Skill).name}"');
          onSkillDrop(d.data as Skill);
        }
        if (d.data is RoleGroup) {
          DebugConsole.log('🎯 ShiftBox[${shift.name}] ACCEPT ROLE "${(d.data as RoleGroup).name}"');
          onRoleDrop(d.data as RoleGroup);
        }
      },
      builder: (ctx, candidateData, _) {
        final hovering = candidateData.isNotEmpty || pointerHighlight;
        return Stack(
          children: [
          AnimatedContainer(
          key: containerKey,
          duration: const Duration(milliseconds: 150),
          margin: const EdgeInsets.only(bottom: 12),
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: shiftColor.withOpacity(0.10),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Shift header — tap to collapse
              GestureDetector(
                onTap: onCollapse,
                behavior: HitTestBehavior.opaque,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(colors: shiftGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
                  ),
                  child: Row(children: [
                    // Folder icon — outside drag listener for reliable tap
                    GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: onCollapse,
                      child: const SizedBox(
                        width: 36, height: 36,
                        child: Center(child: Icon(LucideIcons.folderOpen, size: 15, color: Colors.white70)),
                      ),
                    ),
                    Expanded(
                      child: ReorderableDragStartListener(
                        index: listIndex,
                        child: Row(children: [
                          const Icon(Icons.drag_indicator, size: 18, color: Colors.white54),
                          const SizedBox(width: 6),
                          const Icon(Icons.schedule, size: 18, color: Colors.white),
                          const SizedBox(width: 8),
                          Expanded(child: Text(shift.name,
                              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Colors.white),
                              maxLines: 1, overflow: TextOverflow.ellipsis)),
                          Text('$total elem', style: const TextStyle(fontSize: 12, color: Colors.white70)),
                          const SizedBox(width: 8),
                        ]),
                      ),
                    ),
                    GestureDetector(
                      onTap: onEdit,
                      behavior: HitTestBehavior.opaque,
                      child: const Padding(
                        padding: EdgeInsets.all(4),
                        child: Icon(Icons.edit_outlined, size: 16, color: Colors.white70),
                      ),
                    ),
                    const SizedBox(width: 4),
                    GestureDetector(
                      onTap: onDelete,
                      behavior: HitTestBehavior.opaque,
                      child: const Padding(
                        padding: EdgeInsets.all(4),
                        child: Icon(Icons.delete_outline, size: 16, color: Colors.white70),
                      ),
                    ),
                    const SizedBox(width: 4),
                  ]),
                ),
              ),
              // Content
              if (total == 0)
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Center(
                    child: Text(
                      hovering ? 'Engedd el itt' : 'Húzz ide skillt vagy role mappát',
                      style: TextStyle(
                        color: hovering ? const Color(0xFF2ECDC4) : AppColors.textSecondary,
                        fontSize: 12,
                      ),
                    ),
                  ),
                )
              else
                Padding(
                  padding: const EdgeInsets.fromLTRB(8, 4, 8, 8),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // TOP: closed role cards (3-column grid)
                      if (closedRoles.isNotEmpty) ...[
                        LayoutBuilder(builder: (ctx, box) {
                          const cols = 3;
                          const spacing = 6.0;
                          final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                          final cellH = cellW * 128 / 90;
                          final rowCount = (closedRoles.length / cols).ceil();
                          final totalH = rowCount > 0 ? rowCount * (cellH + spacing) - spacing : 0.0;
                          return SizedBox(
                            height: totalH,
                            child: Stack(
                              children: closedRoles.asMap().entries.map((e) {
                                final i = e.key;
                                final role = e.value;
                                final left = (i % cols) * (cellW + spacing);
                                final top = (i ~/ cols) * (cellH + spacing);
                                return Positioned(
                                  key: ValueKey('shift-role-card-${role.id}'),
                                  left: left, top: top,
                                  width: cellW, height: cellH,
                                  child: _ShiftRoleCard(
                                    role: role,
                                    skills: roleSkillsMap[role.id] ?? [],
                                    onExpand: () => onExpandRole?.call(role.id),
                                    onSkillDrop: onSkillDropOnRole != null ? (skill) => onSkillDropOnRole!(skill, role.id) : null,
                                  ),
                                );
                              }).toList(),
                            ),
                          );
                        }),
                        if (openRoles.isNotEmpty || skills.isNotEmpty) const SizedBox(height: 8),
                      ],
                      // MIDDLE: open role boxes
                      ...openRoles.map((r) => _ShiftRoleBoxOpen(
                        key: ValueKey('shift-role-box-${r.id}'),
                        role: r,
                        skills: roleSkillsMap[r.id] ?? [],
                        onCollapse: () => onCollapseRole?.call(r.id),
                        onEdit: onEditRole != null ? () => onEditRole!(r) : null,
                        onDelete: onDeleteRole != null ? () => onDeleteRole!(r) : null,
                        onSkillDrop: onSkillDropOnRole != null ? (skill) => onSkillDropOnRole!(skill, r.id) : null,
                        onEditSkill: onEditSkill,
                        gridKey: roleGridKeyProvider?.call(r.id),
                        containerKey: roleFolderBoxKeyProvider?.call(r.id),
                        cellKeyProvider: roleCellKeyProvider,
                        memberWidgetKeyProvider: roleMemberWidgetKeyProvider,
                        // Use role-specific drag handlers (not shift-loose handlers)
                        onSkillDragStarted: onRoleSkillDragStarted != null
                            ? (skill) => onRoleSkillDragStarted!(skill, r.id)
                            : onSkillDragStarted,
                        onSkillDragEnd: onRoleSkillDragEnd != null
                            ? (d, skill) => onRoleSkillDragEnd!(d, skill, r.id)
                            : onSkillDragEnd,
                        draggingSkillId: draggingSkillId,
                      )),
                      // BOTTOM: individual skills — Stack+AnimatedPositioned identical to _RoleBigBox
                      if (skills.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: LayoutBuilder(
                            builder: (ctx, box) {
                              const cols = 3;
                              const spacing = 6.0;
                              const cellH = 135.0;
                              final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                              final rowCount = (skills.length / cols).ceil();
                              final totalH = rowCount > 0
                                  ? rowCount * (cellH + spacing) - spacing
                                  : 0.0;
                              return SizedBox(
                                key: shiftGridKey,
                                height: totalH,
                                child: Stack(
                                  children: skills.asMap().entries.map((e) {
                                    final i = e.key;
                                    final skill = e.value;
                                    final left = (i % cols) * (cellW + spacing);
                                    final top = (i ~/ cols) * (cellH + spacing);
                                    return AnimatedPositioned(
                                      key: ValueKey('ss-pos-${shift.id}-${skill.id}'),
                                      duration: const Duration(milliseconds: 200),
                                      curve: Curves.easeOut,
                                      left: left, top: top,
                                      width: cellW, height: cellH,
                                      child: _DraggableSkillCell(
                                        key: memberWidgetKeyProvider?.call(skill.id)
                                            ?? ValueKey('ss-${shift.id}-${skill.id}'),
                                        skill: skill,
                                        isHovered: skill.id == hoveredSkillId,
                                        onEditSkill: onEditSkill ?? (_) {},
                                        cellKey: cellKeyProvider?.call(skill.id),
                                        onDragStarted: onSkillDragStarted != null ? () => onSkillDragStarted!(skill) : null,
                                        onDragEnd: onSkillDragEnd != null ? (d) => onSkillDragEnd!(d, skill) : null,
                                      ),
                                    );
                                  }).toList(),
                                ),
                              );
                            },
                          ),
                        ),
                      // Offstage: keep LongPressDraggable alive when skill leaves this shift
                      if (offstageSkill != null)
                        Offstage(
                          offstage: true,
                          child: _DraggableSkillCell(
                            key: memberWidgetKeyProvider?.call(offstageSkill!.id)
                                ?? ValueKey('ss-offstage-${shift.id}-${offstageSkill!.id}'),
                            skill: offstageSkill!,
                            onEditSkill: onEditSkill ?? (_) {},
                            cellKey: cellKeyProvider?.call(offstageSkill!.id),
                            onDragStarted: onSkillDragStarted != null ? () => onSkillDragStarted!(offstageSkill!) : null,
                            onDragEnd: onSkillDragEnd != null ? (d) => onSkillDragEnd!(d, offstageSkill!) : null,
                          ),
                        ),
                      // Offstage: keep LongPressDraggable alive when role skill ghost leaves role box
                      // Offstage: keep LongPressDraggable alive when role skill ghost leaves role box.
                      // Uses UNIQUE keys (not shared with grid cell) to avoid GlobalKey conflicts.
                      if (offstageRoleSkill != null)
                        Offstage(
                          offstage: true,
                          child: _DraggableSkillCell(
                            key: ValueKey('sr-offstage-${shift.id}-${offstageRoleSkill!.id}'),
                            skill: offstageRoleSkill!,
                            onEditSkill: onEditSkill ?? (_) {},
                            // No cellKey — use unique keys only
                            onDragStarted: offstageRoleSkillDragStarted != null ? () => offstageRoleSkillDragStarted!(offstageRoleSkill!) : null,
                            onDragEnd: offstageRoleSkillDragEnd != null ? (d) => offstageRoleSkillDragEnd!(d, offstageRoleSkill!) : null,
                          ),
                        ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        // Foreground border overlay — identical to _TeamBigBox / _RoleBigBox
        Positioned(
          left: 0, right: 0, top: 0,
          bottom: 12, // match AnimatedContainer bottom margin
          child: IgnorePointer(
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 150),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                border: hovering
                    ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
                    : Border.all(color: shiftColor.withOpacity(0.25)),
              ),
            ),
          ),
        ),
        ],
        );
      },
    );
  }
}

// ─── Collapsed shift card (compact, team mappa card style) ───────────────────
class _CollapsedShiftCard extends StatefulWidget {
  final ShiftGroup shift;
  final List<Skill> shiftSkills;
  final List<RoleGroup> shiftRoles;
  final VoidCallback onExpand;
  final int? listIndex;
  final bool hovering;
  final GlobalKey? containerKey;
  final VoidCallback? onDragStarted;
  final void Function(DraggableDetails)? onDragEnd;
  final void Function(Skill)? onSkillDrop;
  final void Function(RoleGroup)? onRoleDrop;

  const _CollapsedShiftCard({super.key,
    required this.shift,
    required this.shiftSkills,
    required this.shiftRoles,
    required this.onExpand,
    this.listIndex,
    this.hovering = false,
    this.containerKey,
    this.onDragStarted,
    this.onDragEnd,
    this.onSkillDrop,
    this.onRoleDrop,
  });

  @override
  State<_CollapsedShiftCard> createState() => _CollapsedShiftCardState();
}

class _CollapsedShiftCardState extends State<_CollapsedShiftCard> {
  int _page = 0;

  /// Combined member list: roles first, then loose skills — same ordering as _CollapsedRoleCard.
  List<Object> get _allMembers {
    return [...widget.shiftRoles, ...widget.shiftSkills];
  }

  int get _totalPages {
    final total = _allMembers.length;
    if (total == 0) return 1;
    return ((total + 8) ~/ 9).clamp(1, 999);
  }

  @override
  void didUpdateWidget(_CollapsedShiftCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    final max = _totalPages - 1;
    if (_page > max) setState(() => _page = max);
  }

  /// Adaptive avatar grid — identical logic to _CollapsedRoleCard._skillsPage
  Widget _membersPage(int page) {
    final all = _allMembers;
    if (all.isEmpty) {
      final shiftGrad = getShiftAvatarGradient(widget.shift.colorSlot);
      return Center(
        child: Container(
          width: 64, height: 64,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            gradient: LinearGradient(colors: shiftGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
          ),
          child: const Center(child: Icon(Icons.schedule, size: 26, color: Colors.white)),
        ),
      );
    }
    final start = page * 9;
    final end = (start + 9).clamp(0, all.length);
    final ss = all.sublist(start, end);
    final count = ss.length;
    final cols = count <= 2 ? count.clamp(1, 2) : count == 3 ? 3 : count == 4 ? 2 : 3;
    final rows = <List<Object>>[];
    for (int i = 0; i < ss.length; i += cols) {
      rows.add(ss.sublist(i, (i + cols).clamp(0, ss.length)));
    }
    return LayoutBuilder(builder: (ctx, c) {
      const cap = 60.0;
      final mw = c.maxWidth > 0 ? ((c.maxWidth - 4) / cols - 4).clamp(10.0, cap) : 30.0;
      final mh = c.maxHeight > 0 && rows.isNotEmpty ? ((c.maxHeight - 4) / rows.length - 4).clamp(10.0, cap) : 30.0;
      final sz = min(mw, mh);
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: rows.map((row) => Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: row.map((member) => Padding(
              padding: const EdgeInsets.all(2),
              child: member is Skill
                  ? _SkillAvatar(skill: member, size: sz, showBadge: true)
                  : _RoleAvatar(role: member as RoleGroup, size: sz),
            )).toList(),
          )).toList(),
        ),
      );
    });
  }

  Widget _dots(int total) => Wrap(
    alignment: WrapAlignment.center,
    spacing: 4,
    children: List.generate(total, (i) => Container(
      width: 5, height: 5,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: i == _page ? const Color(0xFF2ECDC4) : const Color(0xFFCCCCCC),
      ),
    )),
  );

  @override
  Widget build(BuildContext context) {
    final shiftGrad = getShiftAvatarGradient(widget.shift.colorSlot);
    final totalPages = _totalPages;

    final screenW = MediaQuery.of(context).size.width;
    final cardW = (screenW - 24.0 - 12.0) / 3;
    final cardH = cardW * 128.0 / 90.0;

    List<AvatarData> _pageAvatars(int page) {
      final all = _allMembers;
      if (all.isEmpty) return [];
      final start = page * 9;
      final end = (start + 9).clamp(0, all.length);
      return all.sublist(start, end).map((member) {
        if (member is Skill) {
          return AvatarData(gradient: getSkillAvatarGradient(member.colorSlot), iconData: getIconData(member.iconSlot));
        } else {
          final role = member as RoleGroup;
          return AvatarData(gradient: getRoleAvatarGradient(role.colorSlot), iconData: Icons.workspaces_outlined);
        }
      }).toList();
    }

    Widget card(bool localHovering, {bool showBorder = true, GlobalKey? wrapKey}) => GestureDetector(
      key: wrapKey,
      onTapUp: (details) {
        if (details.localPosition.dy < 30) {
          widget.onExpand?.call();
        } else {
          setState(() => _page = (_page + 1) % totalPages);
        }
      },
      child: RepaintBoundary(
        child: CustomPaint(
          painter: CollapsedShiftCardPainter(
            shiftName: widget.shift.name,
            headerGrad: shiftGrad,
            avatars: _pageAvatars(_page),
            currentPage: _page,
            totalPages: totalPages,
            hoverHighlight: (showBorder && (localHovering || widget.hovering)),
            isEmpty: _allMembers.isEmpty,
          ),
          size: Size(cardW, cardH),
        ),
      ),
    );

    // Ghost: same size as card, no border overlay — identical to _CollapsedRoleCard
    final ghost = Material(
      type: MaterialType.transparency,
      child: SizedBox(
        width: cardW, height: cardH,
        child: Opacity(opacity: 0.88, child: card(false, showBorder: false)),
      ),
    );

    return LongPressDraggable<ShiftGroup>(
      data: widget.shift,
      delay: const Duration(milliseconds: 350),
      onDragStarted: () { setState(() {}); widget.onDragStarted?.call(); },
      onDragEnd: (d) { setState(() {}); widget.onDragEnd?.call(d); },
      onDraggableCanceled: (_, __) => setState(() {}),
      feedback: ghost,
      childWhenDragging: Opacity(opacity: 0, child: card(false)),
      child: DragTarget<Object>(
        onWillAcceptWithDetails: (d) {
          if (d.data is Skill && widget.onSkillDrop != null) {
            return AppDatabase.instance.getSkillShift((d.data as Skill).id) != widget.shift.id;
          }
          if (d.data is RoleGroup && widget.onRoleDrop != null) {
            return AppDatabase.instance.getRoleShift((d.data as RoleGroup).id) != widget.shift.id;
          }
          return false;
        },
        onAcceptWithDetails: (d) {
          if (d.data is Skill) widget.onSkillDrop?.call(d.data as Skill);
          if (d.data is RoleGroup) widget.onRoleDrop?.call(d.data as RoleGroup);
        },
        builder: (ctx, candidates, _) => card(candidates.isNotEmpty, wrapKey: widget.containerKey),
      ),
    );
  }
}

// ─── Skill Grid ───────────────────────────────────────────────────────────────
class _SkillGrid extends StatelessWidget {
  final List<Skill> skills;
  final void Function(Skill) onEditSkill;
  final void Function(int, int)? onReorder;
  final void Function(Skill)? onSkillDragStarted;
  final void Function(DraggableDetails, Skill)? onSkillDragEnd;

  const _SkillGrid({required this.skills, required this.onEditSkill, this.onReorder,
    this.onSkillDragStarted, this.onSkillDragEnd});

  @override
  Widget build(BuildContext context) {
    if (onReorder != null) {
      return AnimatedReorderableGridView<Skill>(
        items: skills,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        longPressDraggable: false,
        sliverGridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 3, crossAxisSpacing: 6, mainAxisSpacing: 6,
          mainAxisExtent: 135,
        ),
        onReorder: onReorder!,
        isSameItem: (a, b) => a.id == b.id,
        enterTransition: [ScaleIn()],
        proxyDecorator: _proxyDecorator,
        itemBuilder: (ctx, i) => _DraggableSkillCell(
          key: ValueKey('skill-${skills[i].id}'),
          skill: skills[i], onEditSkill: onEditSkill, reorderIndex: i,
          onDragStarted: onSkillDragStarted != null ? () => onSkillDragStarted!(skills[i]) : null,
          onDragEnd: onSkillDragEnd != null ? (d) => onSkillDragEnd!(d, skills[i]) : null,
        ),
      );
    }
    return LayoutBuilder(builder: (ctx, box) {
      const cols = 3;
      const spacing = 6.0;
      const cellH = 135.0;
      final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
      final rowCount = (skills.length / cols).ceil();
      final totalH = rowCount > 0 ? rowCount * (cellH + spacing) - spacing : 0.0;
      final db = AppDatabase.instance;

      // Viewport culling
      Rect? visibleRect;
      final ro = ctx.findRenderObject() as RenderBox?;
      if (ro != null && ro.attached) {
        final gridGlobal = ro.localToGlobal(Offset.zero);
        final screenH = MediaQuery.of(ctx).size.height;
        final visTop = -gridGlobal.dy;
        final visBottom = screenH - gridGlobal.dy;
        visibleRect = Rect.fromLTRB(0, visTop - cellH, box.maxWidth, visBottom + cellH);
      }

      final (startRow, endRow) = SkillGridPainter.visibleRowRange(
        visibleRect, rowCount, cellH, spacing);

      final cardData = skills.map((s) {
        final grad = getSkillAvatarGradient(s.colorSlot);
        final tag = db.getSkillTag(s.id);
        return SkillCardData(
          id: s.id,
          name: s.name,
          timeRange: '${s.startTime}–${s.endTime}',
          gradA: grad[0],
          gradB: grad[1],
          iconData: getIconData(s.iconSlot),
          tagGradient: tag != null ? getTagGradient(tag.colorSlot) : null,
        );
      }).toList();

      return SizedBox(
        height: totalH,
        child: Stack(
          children: [
            Positioned.fill(
              child: RepaintBoundary(
                child: CustomPaint(
                  painter: SkillGridPainter(
                    cards: cardData,
                    columns: cols,
                    cellWidth: cellW,
                    cellHeight: cellH,
                    spacing: spacing,
                    visibleRect: visibleRect,
                  ),
                ),
              ),
            ),
            ...skills.asMap().entries
                .where((e) {
                  final row = e.key ~/ cols;
                  return row >= startRow && row < endRow;
                })
                .map((e) {
              final i = e.key;
              final skill = e.value;
              final left = (i % cols) * (cellW + spacing);
              final top = (i ~/ cols) * (cellH + spacing);
              return Positioned(
                key: ValueKey('sg-${skill.id}'),
                left: left, top: top,
                width: cellW, height: cellH,
                child: DragTarget<Tag>(
                  onWillAcceptWithDetails: (_) => true,
                  onAcceptWithDetails: (details) async {
                    await db.setSkillTag(skill.id, details.data.id);
                  },
                  builder: (ctx, candidates, _) {
                    return LongPressDraggable<Skill>(
                      data: skill,
                      delay: const Duration(milliseconds: 400),
                      onDragStarted: onSkillDragStarted != null ? () => onSkillDragStarted!(skill) : null,
                      onDragEnd: onSkillDragEnd != null ? (d) => onSkillDragEnd!(d, skill) : null,
                      feedback: Builder(builder: (ctx) {
                        final w = (MediaQuery.of(ctx).size.width - 24 - 12) / 3;
                        return Material(
                          type: MaterialType.transparency,
                          child: SizedBox(width: w, height: 135,
                            child: Opacity(opacity: 0.88, child: SkillCard(skill: skill, tag: db.getSkillTag(skill.id)))),
                        );
                      }),
                      childWhenDragging: const SizedBox.expand(),
                      child: GestureDetector(
                        behavior: HitTestBehavior.translucent,
                        onTap: () => onEditSkill(skill),
                        child: const SizedBox.expand(),
                      ),
                    );
                  },
                ),
              );
            }),
          ],
        ),
      );
    });
  }
}

Widget _proxyDecorator(Widget child, int index, Animation<double> animation) {
  return Material(
    type: MaterialType.transparency,
    child: child,
  );
}

class _DraggableSkillCell extends StatelessWidget {
  final Skill skill;
  final void Function(Skill) onEditSkill;
  final int? reorderIndex;
  final bool isHovered;
  final VoidCallback? onDragStarted;
  final void Function(DraggableDetails)? onDragEnd;
  final GlobalKey? cellKey;

  const _DraggableSkillCell({
    super.key,
    required this.skill,
    required this.onEditSkill,
    this.reorderIndex,
    this.isHovered = false,
    this.onDragStarted,
    this.onDragEnd,
    this.cellKey,
  });

  @override
  Widget build(BuildContext context) {
    return DragTarget<Tag>(
      onWillAcceptWithDetails: (_) => true,
      onAcceptWithDetails: (details) async {
        await AppDatabase.instance.setSkillTag(skill.id, details.data.id);
        // _reload triggered via AppDatabase.addListener in _RoleSectionState
      },
      builder: (ctx, candidates, _) {
        final tagHovering = candidates.isNotEmpty;
        final hoverColor = (tagHovering && candidates.first != null)
            ? getTagGradient(candidates.first!.colorSlot)[0]
            : null;
        final showBorder = tagHovering || isHovered;
        final borderColor = tagHovering
            ? (hoverColor ?? const Color(0xFF2ECDC4)).withOpacity(0.85)
            : const Color(0xFF2ECDC4);
        return LongPressDraggable<Skill>(
          key: cellKey,
          data: skill,
          delay: const Duration(milliseconds: 400),
          onDragStarted: onDragStarted,
          onDragEnd: onDragEnd,
          feedback: Builder(builder: (ctx) {
            final w = (MediaQuery.of(ctx).size.width - 24 - 12) / 3;
            return Material(
              type: MaterialType.transparency,
              child: SizedBox(width: w, height: 135,
                  child: Opacity(opacity: 0.88, child: SkillCard(skill: skill, tag: AppDatabase.instance.getSkillTag(skill.id)))),
            );
          }),
          childWhenDragging: Opacity(opacity: 0, child: SkillCard(skill: skill, tag: AppDatabase.instance.getSkillTag(skill.id))),
          child: SkillCard(
            skill: skill,
            onEditPress: () => onEditSkill(skill),
            reorderIndex: reorderIndex,
            tag: AppDatabase.instance.getSkillTag(skill.id),
            highlighted: showBorder,
            highlightColor: showBorder ? borderColor : null,
          ),
        );
      },
    );
  }
}

// ─── Unified drag pointer state ───────────────────────────────────────────────
class _RoleSectionDragState {
  // No-role skill drag
  final int noRoleSlot;
  final String? hoveredNoRoleSkillId;
  // Closed role card drag
  final int closedRoleSlot;
  final String? hoveredMergeRoleId;
  // Closed shift card drag
  final int closedShiftSlot;
  final String? hoveredMergeShiftId;
  // Which open role box the skill ghost is hovering over
  final String? hoveredRoleId;
  // Shift loose skill hovered by ghost (for merge → role creation)
  final String? hoveredShiftSkillId;

  const _RoleSectionDragState({
    this.noRoleSlot = -1,
    this.hoveredNoRoleSkillId,
    this.closedRoleSlot = -1,
    this.hoveredMergeRoleId,
    this.closedShiftSlot = -1,
    this.hoveredMergeShiftId,
    this.hoveredRoleId,
    this.hoveredShiftSkillId,
  });
}

// ─── Main RoleSection ─────────────────────────────────────────────────────────
class RoleSection extends StatefulWidget {
  const RoleSection({super.key});

  @override
  State<RoleSection> createState() => _RoleSectionState();
}

class _RoleSectionState extends State<RoleSection> with SingleTickerProviderStateMixin {
  List<Skill> _skills = [];
  List<RoleGroup> _roles = [];
  List<ShiftGroup> _shifts = [];
  Map<String, String> _skillRoleMap = {};
  Map<String, String> _roleShiftMap = {};

  /// IDs of roles currently collapsed to compact card view.
  late Set<String> _collapsedRoles;
  /// IDs of shifts currently collapsed to compact card view.
  late Set<String> _collapsedShifts;
  /// IDs of roles (inside shifts) currently collapsed to card view.
  late Set<String> _shiftCollapsedRoles;
  /// Tracks last role handled by inner DragTarget (prevents outer from undoing).
  String? _lastRoleHandledId;
  final ScrollController _scrollController = ScrollController();

  bool _fabExpanded = false;
  bool _tagSheetOpen = false;
  Set<String> _activeTagIds = {};
  static const double _tagSheetHeight = 68.0;
  late AnimationController _fabCtrl;
  late Animation<double> _fabAnim;

  // ── Unified drag state ───────────────────────────────────────────────────────
  Offset _dragOffset = Offset.zero;
  Offset _lastPointerPos = Offset.zero;
  final ValueNotifier<_RoleSectionDragState> _dragNotifier =
      ValueNotifier(const _RoleSectionDragState());

  // No-role skill drag (also used when dragging FROM a role folder)
  Skill? _draggingSkill;
  String? _draggingFromRoleId; // null = no-role drag, non-null = from this role
  String? _draggingFromShiftId; // non-null when dragging a loose skill out of a shift
  String? _hoveredRoleId; // which open role box the ghost is currently over
  String? _hoveredShiftId; // which shift box the ghost is over (for manual border highlight during role drags)
  int _noRoleInsertSlot = -1;
  Skill? _hoveredSkill;
  bool _skillDragAccepted = false; // true = DragTarget handled the drop (identical to _dragAccepted in worker section)
  bool _suppressReload = false; // suppress intermediate _reload during batch DB ops
  final GlobalKey _noRoleGridKey = GlobalKey();
  final Map<String, GlobalKey> _noRoleCellKeys = {};

  // Closed role card drag
  RoleGroup? _draggingRole;
  int _closedRoleInsertSlot = -1;
  RoleGroup? _hoveredMergeRole;
  final GlobalKey _closedRoleGridKey = GlobalKey();
  final Map<String, GlobalKey> _roleFolderBoxKeys = {};

  // Closed shift card drag
  ShiftGroup? _draggingShift;
  int _closedShiftInsertSlot = -1;
  ShiftGroup? _hoveredMergeShift;
  final GlobalKey _closedShiftGridKey = GlobalKey();
  final Map<String, GlobalKey> _shiftFolderBoxKeys = {};

  // In-role skill drag (gap position inside role folder)
  int _roleSkillInsertSlot = -1;
  final Map<String, GlobalKey> _roleGridKeys = {};
  final Map<String, GlobalKey> _roleCellKeys = {};
  final Map<String, GlobalKey> _roleMemberWidgetKeys = {};

  // In-shift skill drag (gap position inside shift folder — same pattern as _roleSkillInsertSlot)
  int _shiftSkillInsertSlot = -1;
  Skill? _hoveredShiftSkill; // shift loose skill hovered by ghost (>25% overlap → role creation)
  final Map<String, GlobalKey> _shiftGridKeys = {};
  final Map<String, GlobalKey> _shiftCellKeys = {};
  final Map<String, GlobalKey> _shiftMemberWidgetKeys = {};

  // ── Search state ────────────────────────────────────────────────────────────
  String _searchText = '';
  final TextEditingController _searchCtrl = TextEditingController();
  /// Shifts expanded inline within search results.
  final Set<String> _searchExpandedShifts = {};
  /// Roles expanded inline within search results.
  final Set<String> _searchExpandedRoles = {};

  @override
  void initState() {
    super.initState();
    final db = AppDatabase.instance;
    _collapsedRoles = Set<String>.from(db.collapsedRoleIds);
    _collapsedShifts = Set<String>.from(db.collapsedShiftIds);
    _shiftCollapsedRoles = Set<String>.from(db.shiftCollapsedRoleIds);
    _fabCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 250));
    _fabAnim = CurvedAnimation(parent: _fabCtrl, curve: Curves.easeOutCubic);
    db.addListener(_reload);
    _reload();
  }

  @override
  void dispose() {
    AppDatabase.instance.removeListener(_reload);
    _fabCtrl.dispose();
    _scrollController.dispose();
    _searchCtrl.dispose();
    _dragNotifier.dispose();
    super.dispose();
  }

  void _reload() {
    PainterCache.invalidate(); // clear stale TextPainters on data change
    if (_suppressReload) {
      DebugConsole.log('🔄 _reload SUPPRESSED');
      return;
    }
    final db = AppDatabase.instance;
    final noRoleOrder = db.skills.where((s) => db.getSkillRole(s.id) == null && db.getSkillShift(s.id) == null).map((s) => s.name).join(', ');
    final shiftDetails = db.shifts.map((sh) {
      final loose = db.skills.where((s) => db.getSkillShift(s.id) == sh.id && db.getSkillRole(s.id) == null).map((s) => s.name).join(',');
      final roles = db.roles.where((r) => db.getRoleShift(r.id) == sh.id).map((r) {
        final members = db.skills.where((s) => db.getSkillRole(s.id) == r.id).map((s) => s.name).join(',');
        return '${r.name}[$members]';
      }).join(' ');
      return '${sh.name}(loose=[$loose] roles=[$roles])';
    }).join('  ');
    DebugConsole.log('🔄 _reload  noRole=[$noRoleOrder]  shifts=[$shiftDetails]');
    setState(() {
      _skills = List<Skill>.from(db.skills);
      _roles = List<RoleGroup>.from(db.roles);
      _shifts = List<ShiftGroup>.from(db.shifts);
      _skillRoleMap = {
        for (final s in db.skills)
          if (db.getSkillRole(s.id) != null) s.id: db.getSkillRole(s.id)!
      };
      _roleShiftMap = {
        for (final r in db.roles)
          if (db.getRoleShift(r.id) != null) r.id: db.getRoleShift(r.id)!
      };
      // Remove stale collapsed IDs for deleted items
      _collapsedRoles.removeWhere((id) => !_roles.any((r) => r.id == id));
      _collapsedShifts.removeWhere((id) => !_shifts.any((s) => s.id == id));
      _shiftCollapsedRoles.removeWhere((id) => !_roles.any((r) => r.id == id));
    });
    _persistCollapsedState();
  }

  void _persistCollapsedState() {
    AppDatabase.instance.saveCollapsedState(
      roles: _collapsedRoles,
      shifts: _collapsedShifts,
      shiftRoles: _shiftCollapsedRoles,
    );
  }

  List<Skill> _getRoleSkills(String roleId) =>
      _skills.where((s) => _skillRoleMap[s.id] == roleId).toList();

  List<RoleGroup> _getShiftRoles(String shiftId) =>
      _roles.where((r) => _roleShiftMap[r.id] == shiftId).toList();

  List<Skill> get _noRoleSkills {
    final db = AppDatabase.instance;
    return _skills.where((s) =>
      !_skillRoleMap.containsKey(s.id) && db.getSkillShift(s.id) == null
    ).toList();
  }

  /// Loose skills in a shift — uses in-memory _skills order (not DB) so reorder is reflected immediately.
  List<Skill> _getShiftLooseSkills(String shiftId) {
    final db = AppDatabase.instance;
    return _skills.where((s) =>
      !_skillRoleMap.containsKey(s.id) && db.getSkillShift(s.id) == shiftId
    ).toList();
  }

  // ── Key providers ────────────────────────────────────────────────────────────
  GlobalKey _getNoRoleCellKey(String skillId) =>
      _noRoleCellKeys.putIfAbsent(skillId, () => GlobalKey());
  GlobalKey _getRoleFolderBoxKey(String id) =>
      _roleFolderBoxKeys.putIfAbsent(id, () => GlobalKey());
  GlobalKey _getShiftFolderBoxKey(String id) =>
      _shiftFolderBoxKeys.putIfAbsent(id, () => GlobalKey());
  GlobalKey _getRoleGridKey(String id) =>
      _roleGridKeys.putIfAbsent(id, () => GlobalKey());
  GlobalKey _getShiftGridKey(String id) =>
      _shiftGridKeys.putIfAbsent(id, () => GlobalKey());
  GlobalKey _getRoleCellKey(String skillId) =>
      _roleCellKeys.putIfAbsent(skillId, () => GlobalKey());
  GlobalKey _getShiftCellKey(String skillId) =>
      _shiftCellKeys.putIfAbsent(skillId, () => GlobalKey());
  GlobalKey _getShiftMemberWidgetKey(String skillId) =>
      _shiftMemberWidgetKeys.putIfAbsent(skillId, () => GlobalKey());
  GlobalKey _getRoleMemberWidgetKey(String skillId) =>
      _roleMemberWidgetKeys.putIfAbsent(skillId, () => GlobalKey());

  // ── No-role drag helpers ────────────────────────────────────────────────────

  List<Skill> _noRoleBase() => List<Skill>.from(_noRoleSkills);

  /// Returns the no-role list (optionally tag-filtered) with a gap placeholder
  /// inserted at [_noRoleInsertSlot] during drag.
  List<Skill> _buildDisplayedNoRole(List<Skill> base) {
    if (_draggingSkill == null) return base;
    // If from-role drag and ghost is still in the source role → don't show in no-role area
    if (_draggingFromRoleId != null && _hoveredRoleId == _draggingFromRoleId) return base;
    // If from-shift drag and ghost is still inside the shift grid → don't show in no-role area
    if (_draggingFromShiftId != null && _shiftSkillInsertSlot >= 0) return base;
    if (_noRoleInsertSlot < 0) return base;
    final without = base.where((s) => s.id != _draggingSkill!.id).toList();
    final slot = _noRoleInsertSlot.clamp(0, without.length);
    without.insert(slot, _draggingSkill!);
    return without;
  }

  /// Builds the displayed member list for [roleId] with a gap placeholder when
  /// dragging from that role and the ghost is over the same role box.
  /// CRITICAL: Never remove the dragging skill from the list — removing it
  /// unmounts its LongPressDraggable, which prevents onDragEnd from firing.
  /// The card is visually hidden by LongPressDraggable.childWhenDragging.
  List<Skill> _buildDisplayedRoleMembers(String roleId) {
    final base = _getRoleSkills(roleId);
    if (_draggingSkill == null || _draggingFromRoleId != roleId) return base;
    // Ghost over this role → show gap at the computed slot
    final without = base.where((s) => s.id != _draggingSkill!.id).toList();
    if (_hoveredRoleId == roleId) {
      // Ghost over this role → show gap at the computed slot
      final orig = base.indexWhere((s) => s.id == _draggingSkill!.id);
      final slot = _roleSkillInsertSlot >= 0 ? _roleSkillInsertSlot : orig;
      without.insert(slot.clamp(0, without.length), _draggingSkill!);
      return without;
    }
    // Ghost outside role → remove skill (role box shrinks for hit-testing).
    // The LongPressDraggable is kept alive via offstageRoleSkill in _ShiftBigBox.
    return without;
  }

  /// Builds displayed shift loose skills with ghost placeholder during drag — same as _buildDisplayedRoleMembers.
  List<Skill> _buildDisplayedShiftSkills(String shiftId) {
    final base = _getShiftLooseSkills(shiftId);
    if (_draggingSkill == null || _draggingFromShiftId != shiftId) return base;
    final without = base.where((s) => s.id != _draggingSkill!.id).toList();
    if (_shiftSkillInsertSlot >= 0) {
      without.insert(_shiftSkillInsertSlot.clamp(0, without.length), _draggingSkill!);
      return without;
    }
    // Not hovering over shift grid → return without dragging skill
    return without;
  }

  void _updateSkillDragState(Offset pointer) {
    _lastPointerPos = pointer;

    // ── Skill drag (no-role OR from-role folder) ────────────────────────────────
    if (_draggingSkill != null) {
      const cols = 3;
      const spacing = 6.0;
      const cellH = 135.0;

      // Ghost center for hit-testing
      final ntBox = _noRoleGridKey.currentContext?.findRenderObject() as RenderBox?;
      final gCellW = (ntBox != null && ntBox.hasSize)
          ? (ntBox.size.width - spacing * (cols - 1)) / cols
          : 90.0;
      final ghostCenter = Offset(
        pointer.dx - _dragOffset.dx + gCellW / 2,
        pointer.dy - _dragOffset.dy + cellH / 2,
      );

      // 0. Determine which shift box the ghost is over (for border highlight during role drags)
      //    Exclude the 12px bottom margin from hit-testing so the gap between
      //    shifts is a "no-shift" zone (drops to non-folder area).
      String? newHovShift;
      if (_draggingFromRoleId != null) {
        for (final shift in _shifts) {
          if (_collapsedShifts.contains(shift.id)) continue;
          final sbox = _shiftFolderBoxKeys[shift.id]?.currentContext?.findRenderObject() as RenderBox?;
          if (sbox == null || !sbox.hasSize || !sbox.attached) continue;
          try {
            final full = sbox.localToGlobal(Offset.zero) & sbox.size;
            final r = Rect.fromLTRB(full.left, full.top, full.right, full.bottom - 12);
            if (r.contains(ghostCenter)) { newHovShift = shift.id; break; }
          } catch (_) {}
        }
      }

      // 1. Determine which open role GRID (if any) the ghost is over
      //    Uses _roleGridKeys (card area only) — NOT _roleFolderBoxKeys (container+header).
      //    This way the role header and bottom padding count as "shift area",
      //    making it possible to drag a card out of the role into the shift.
      String? newHovRole;
      if (_draggingFromRoleId != null) {
        for (final role in _roles) {
          if (_collapsedRoles.contains(role.id)) continue;
          if (_shiftCollapsedRoles.contains(role.id)) continue;
          final rbox = _roleGridKeys[role.id]?.currentContext?.findRenderObject() as RenderBox?;
          if (rbox == null || !rbox.hasSize || !rbox.attached) continue;
          Rect r;
          try { r = rbox.localToGlobal(Offset.zero) & rbox.size; } catch (_) { continue; }
          if (r.contains(ghostCenter)) { newHovRole = role.id; break; }
        }
      }

      // 2a. Intra-role insert slot (only when dragging from a role over the SAME role)
      int newRoleSlot = _roleSkillInsertSlot;
      if (newHovRole != null && newHovRole == _draggingFromRoleId) {
        final gridBox = _roleGridKeys[newHovRole]?.currentContext?.findRenderObject() as RenderBox?;
        if (gridBox != null && gridBox.hasSize && gridBox.attached) {
          final cellW = (gridBox.size.width - spacing * (cols - 1)) / cols;
          final localGhostCenter = Offset(
            pointer.dx - _dragOffset.dx + cellW / 2,
            pointer.dy - _dragOffset.dy + cellH / 2,
          );
          final local = gridBox.globalToLocal(localGhostCenter);
          if (local.dy > -cellH && local.dx > -cellW && local.dx < gridBox.size.width + cellW) {
            final col = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
            final row = max(0, (local.dy / (cellH + spacing)).floor());
            final members = _getRoleSkills(newHovRole!);
            final wo = members.where((s) => s.id != _draggingSkill!.id).toList();
            newRoleSlot = (row * cols + col).clamp(0, wo.length);
          }
        }
      }

      // 2a-shift. Intra-shift insert slot + hovered shift skill (role-creation trigger)
      int newShiftSlot = _shiftSkillInsertSlot;
      Skill? newHovShiftS;
      if (_draggingFromShiftId != null) {
        // First check if ghost center is inside the shift folder box (mirrors role hover detection)
        final shiftFolderBox = _shiftFolderBoxKeys[_draggingFromShiftId]?.currentContext?.findRenderObject() as RenderBox?;
        bool ghostInShift = false;
        if (shiftFolderBox != null && shiftFolderBox.hasSize && shiftFolderBox.attached) {
          try { ghostInShift = (shiftFolderBox.localToGlobal(Offset.zero) & shiftFolderBox.size).contains(ghostCenter); } catch (_) {}
        }
        if (ghostInShift) {
          final sgBox = _shiftGridKeys[_draggingFromShiftId]?.currentContext?.findRenderObject() as RenderBox?;
          if (sgBox != null && sgBox.hasSize && sgBox.attached) {
            final cellW = (sgBox.size.width - spacing * (cols - 1)) / cols;
            final localGhostCenter = Offset(
              pointer.dx - _dragOffset.dx + cellW / 2,
              pointer.dy - _dragOffset.dy + cellH / 2,
            );
            final local = sgBox.globalToLocal(localGhostCenter);
            final col = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
            final row = max(0, (local.dy / (cellH + spacing)).floor());
            final wo = _getShiftLooseSkills(_draggingFromShiftId!).where((s) => s.id != _draggingSkill!.id).toList();
            newShiftSlot = (row * cols + col).clamp(0, wo.length);

            // Overlap detection: which shift skill does the ghost overlap? (>25% → role creation)
            final cellArea = cellW * cellH;
            final ghostLocalTL = local - Offset(cellW / 2, cellH / 2);
            final ghostRect = ghostLocalTL & Size(cellW, cellH);
            final currentSlot = _shiftSkillInsertSlot >= 0 ? _shiftSkillInsertSlot : newShiftSlot;
            final overlapList = List<Skill>.from(wo);
            overlapList.insert(currentSlot.clamp(0, overlapList.length), _draggingSkill!);
            double maxOverlapPct = 0;
            for (int i = 0; i < overlapList.length; i++) {
              final s = overlapList[i];
              if (s.id == _draggingSkill!.id) continue;
              final iCol = i % cols;
              final iRow = i ~/ cols;
              final cardRect = Rect.fromLTWH(iCol * (cellW + spacing), iRow * (cellH + spacing), cellW, cellH);
              final inter = ghostRect.intersect(cardRect);
              if (!inter.isEmpty) {
                final pct = (inter.width * inter.height) / cellArea;
                if (pct > maxOverlapPct) { maxOverlapPct = pct; newHovShiftS = s; }
              }
            }
            if (maxOverlapPct < 0.25) newHovShiftS = null;
          }
        } else {
          newShiftSlot = -1; // ghost left the shift folder
        }
      }

      // 2b. No-role insert slot + hovered skill (when ghost NOT over source role)
      int newSlot = _noRoleInsertSlot;
      Skill? newHovS;

      if (newHovRole == null || newHovRole != _draggingFromRoleId) {
        final box = _noRoleGridKey.currentContext?.findRenderObject() as RenderBox?;
        if (box != null && box.hasSize && box.attached) {
          final cellW = (box.size.width - spacing * (cols - 1)) / cols;
          final cellArea = cellW * cellH;
          final ghostCenterLocal = Offset(
            pointer.dx - _dragOffset.dx + cellW / 2,
            pointer.dy - _dragOffset.dy + cellH / 2,
          );
          final local = box.globalToLocal(ghostCenterLocal);
          final ghostLocalTL = local - Offset(cellW / 2, cellH / 2);
          final ghostRect = ghostLocalTL & Size(cellW, cellH);

          if (local.dy > -cellH && local.dx > -cellW && local.dx < box.size.width + cellW) {
            final col = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
            final row = max(0, (local.dy / (cellH + spacing)).floor());
            final wo = _noRoleBase().where((s) => s.id != _draggingSkill!.id).toList();
            newSlot = (row * cols + col).clamp(0, wo.length);

            final currentSlot = _noRoleInsertSlot >= 0 ? _noRoleInsertSlot : newSlot;
            final overlapList = List<Skill>.from(wo);
            overlapList.insert(currentSlot.clamp(0, overlapList.length), _draggingSkill!);

            double maxOverlapPct = 0;
            for (int i = 0; i < overlapList.length; i++) {
              final s = overlapList[i];
              if (s.id == _draggingSkill!.id) continue;
              final iCol = i % cols;
              final iRow = i ~/ cols;
              final cardRect = Rect.fromLTWH(
                iCol * (cellW + spacing), iRow * (cellH + spacing), cellW, cellH,
              );
              final inter = ghostRect.intersect(cardRect);
              if (!inter.isEmpty) {
                final pct = (inter.width * inter.height) / cellArea;
                if (pct > maxOverlapPct) { maxOverlapPct = pct; newHovS = s; }
              }
            }
            // Minimum 25% overlap to trigger merge highlight (prevents accidental role creation during reorder)
            if (maxOverlapPct < 0.25) newHovS = null;
          }
        }
      }

      // Suppress shift highlight when ghost is over the source role GRID.
      // (Now using _roleGridKeys for hover detection, so this only suppresses
      // when the ghost is actually over the card area, not the header/padding.)
      if (newHovRole != null && newHovRole == _draggingFromRoleId) {
        newHovShift = null;
      }

      // 3. Update state when something changed
      final roleChanged = newHovRole != _hoveredRoleId || newRoleSlot != _roleSkillInsertSlot;
      final noRoleChanged = newSlot != _noRoleInsertSlot || newHovS?.id != _hoveredSkill?.id;
      final shiftChanged = newShiftSlot != _shiftSkillInsertSlot || newHovShiftS?.id != _hoveredShiftSkill?.id;
      final shiftHoverChanged = newHovShift != _hoveredShiftId;

      if (roleChanged || noRoleChanged || shiftChanged || shiftHoverChanged) {
        final roleName = newHovRole != null ? _roles.where((r) => r.id == newHovRole).map((r) => r.name).firstOrNull ?? '?' : 'null';
        DebugConsole.log('📍 DRAG-STATE Δ  '
            'hovRole=$roleName(${newHovRole?.substring(0, 6) ?? "-"})  '
            'roleSlot=$newRoleSlot  '
            'noSlot=$newSlot  '
            'hovSkill=${newHovS?.name ?? "-"}  '
            'shiftSlot=$newShiftSlot  '
            'hovShiftSkill=${newHovShiftS?.name ?? "-"}  '
            'fromRole=${_draggingFromRoleId?.substring(0, 6) ?? "-"}  '
            'fromShift=${_draggingFromShiftId?.substring(0, 6) ?? "-"}');
        _hoveredRoleId = newHovRole;
        _hoveredShiftId = newHovShift;
        _roleSkillInsertSlot = newRoleSlot;
        _noRoleInsertSlot = newSlot;
        _hoveredSkill = newHovS;
        _shiftSkillInsertSlot = newShiftSlot;
        _hoveredShiftSkill = newHovShiftS;
        _dragNotifier.value = _RoleSectionDragState(
          noRoleSlot: newSlot,
          hoveredNoRoleSkillId: newHovS?.id,
          hoveredRoleId: newHovRole,
          hoveredShiftSkillId: newHovShiftS?.id,
        );
        if (_draggingFromRoleId != null || _draggingFromShiftId != null) {
          setState(() {});
        }
      }
      return;
    }

    // ── Closed role card drag ───────────────────────────────────────────────────
    if (_draggingRole != null) {
      final box = _closedRoleGridKey.currentContext?.findRenderObject() as RenderBox?;
      if (box == null || !box.hasSize || !box.attached) return;

      const cols = 3;
      const spacing = 6.0;
      final cellW = (box.size.width - spacing * (cols - 1)) / cols;
      final cellH = cellW * 128 / 90;
      final cellArea = cellW * cellH;

      final ghostCenter = Offset(
        pointer.dx - _dragOffset.dx + cellW / 2,
        pointer.dy - _dragOffset.dy + cellH / 2,
      );
      final local = box.globalToLocal(ghostCenter);
      final ghostLocalTL = local - Offset(cellW / 2, cellH / 2);
      final ghostRect = ghostLocalTL & Size(cellW, cellH);

      final base = _closedRoleBase();
      final wo = base.where((r) => r.id != _draggingRole!.id).toList();

      int newSlot = _closedRoleInsertSlot;
      RoleGroup? newHovR;

      if (local.dy > -cellH && local.dx > -cellW && local.dx < box.size.width + cellW) {
        final col = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
        final row = max(0, (local.dy / (cellH + spacing)).floor());
        newSlot = (row * cols + col).clamp(0, wo.length);

        final currentSlot = _closedRoleInsertSlot >= 0 ? _closedRoleInsertSlot : newSlot;
        final overlapList = List<RoleGroup>.from(wo);
        overlapList.insert(currentSlot.clamp(0, overlapList.length), _draggingRole!);

        double maxOverlapPct = 0;
        for (int i = 0; i < overlapList.length; i++) {
          final r = overlapList[i];
          if (r.id == _draggingRole!.id) continue;
          final iCol = i % cols;
          final iRow = i ~/ cols;
          final cardRect = Rect.fromLTWH(
            iCol * (cellW + spacing), iRow * (cellH + spacing), cellW, cellH,
          );
          final inter = ghostRect.intersect(cardRect);
          if (!inter.isEmpty) {
            final pct = (inter.width * inter.height) / cellArea;
            if (pct > maxOverlapPct) { maxOverlapPct = pct; newHovR = r; }
          }
        }
        // Minimum 25% overlap to trigger merge highlight (matches skill card threshold)
        if (maxOverlapPct < 0.25) newHovR = null;
      }

      final changed = newSlot != _closedRoleInsertSlot || newHovR?.id != _hoveredMergeRole?.id;
      if (changed) {
        if (newHovR?.id != _hoveredMergeRole?.id) {
          if (newHovR != null) {
            DebugConsole.log('ROLE-CARD HOVER  "${newHovR.name}"  slot=$newSlot');
          } else if (_hoveredMergeRole != null) {
            DebugConsole.log('ROLE-CARD HOVER  off  slot=$newSlot');
          }
        }
        _closedRoleInsertSlot = newSlot;
        _hoveredMergeRole = newHovR;
        _dragNotifier.value = _RoleSectionDragState(
          closedRoleSlot: newSlot,
          hoveredMergeRoleId: newHovR?.id,
        );
      }
      return;
    }

    // ── Closed shift card drag ──────────────────────────────────────────────────
    if (_draggingShift != null) {
      final box = _closedShiftGridKey.currentContext?.findRenderObject() as RenderBox?;
      if (box == null || !box.hasSize || !box.attached) return;

      const cols = 3;
      const spacing = 6.0;
      final cellW = (box.size.width - spacing * (cols - 1)) / cols;
      final cellH = cellW * 128 / 90;
      final cellArea = cellW * cellH;

      final ghostCenter = Offset(
        pointer.dx - _dragOffset.dx + cellW / 2,
        pointer.dy - _dragOffset.dy + cellH / 2,
      );
      final local = box.globalToLocal(ghostCenter);
      final ghostLocalTL = local - Offset(cellW / 2, cellH / 2);
      final ghostRect = ghostLocalTL & Size(cellW, cellH);

      final base = _closedShiftBase();
      final wo = base.where((s) => s.id != _draggingShift!.id).toList();

      int newSlot = _closedShiftInsertSlot;
      ShiftGroup? newHovSh;

      if (local.dy > -cellH && local.dx > -cellW && local.dx < box.size.width + cellW) {
        final col = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
        final row = max(0, (local.dy / (cellH + spacing)).floor());
        newSlot = (row * cols + col).clamp(0, wo.length);

        final currentSlot = _closedShiftInsertSlot >= 0 ? _closedShiftInsertSlot : newSlot;
        final overlapList = List<ShiftGroup>.from(wo);
        overlapList.insert(currentSlot.clamp(0, overlapList.length), _draggingShift!);

        double maxOverlapPct = 0;
        for (int i = 0; i < overlapList.length; i++) {
          final s = overlapList[i];
          if (s.id == _draggingShift!.id) continue;
          final iCol = i % cols;
          final iRow = i ~/ cols;
          final cardRect = Rect.fromLTWH(
            iCol * (cellW + spacing), iRow * (cellH + spacing), cellW, cellH,
          );
          final inter = ghostRect.intersect(cardRect);
          if (!inter.isEmpty) {
            final pct = (inter.width * inter.height) / cellArea;
            if (pct > maxOverlapPct) { maxOverlapPct = pct; newHovSh = s; }
          }
        }
        // Minimum 25% overlap to trigger merge highlight
        if (maxOverlapPct < 0.25) newHovSh = null;
      }

      final changed = newSlot != _closedShiftInsertSlot || newHovSh?.id != _hoveredMergeShift?.id;
      if (changed) {
        _closedShiftInsertSlot = newSlot;
        _hoveredMergeShift = newHovSh;
        _dragNotifier.value = _RoleSectionDragState(
          closedShiftSlot: newSlot,
          hoveredMergeShiftId: newHovSh?.id,
        );
      }
    }
  }

  Offset _computeSkillDragOffset(GlobalKey key) {
    try {
      final box = key.currentContext?.findRenderObject() as RenderBox?;
      if (box != null && box.hasSize && box.attached) {
        return _lastPointerPos - box.localToGlobal(Offset.zero);
      }
    } catch (_) {}
    return const Offset(45, 67);
  }

  void _onNoRoleSkillDragStarted(Skill skill) {
    _dragOffset = _computeSkillDragOffset(_getNoRoleCellKey(skill.id));
    final base = _noRoleBase();
    final orig = base.indexWhere((s) => s.id == skill.id);
    setState(() {
      _draggingSkill = skill;
      _draggingFromRoleId = null;
      _draggingFromShiftId = null;
      _skillDragAccepted = false;
      _hoveredRoleId = null;
      _noRoleInsertSlot = orig.clamp(0, max(0, base.length - 1));
      _hoveredSkill = null;
    });
  }

  void _onNoRoleSkillDragEnd(DraggableDetails details, Skill skill) {
    final slot = _noRoleInsertSlot;
    final hov = _hoveredSkill;
    final accepted = _skillDragAccepted;

    DebugConsole.log('SKILL DRAG END  "${skill.name}"  slot=$slot  hov=${hov?.name ?? "-"}  accepted=$accepted  noRoleCount=${_noRoleSkills.length}');

    setState(() {
      _draggingSkill = null;
      _noRoleInsertSlot = -1;
      _hoveredSkill = null;
      _skillDragAccepted = false;
    });
    _dragNotifier.value = const _RoleSectionDragState();

    if (accepted) { DebugConsole.log('  → DragTarget handled'); return; }

    if (hov != null) {
      DebugConsole.log('  → ROLE CREATE  "${skill.name}" + "${hov.name}"  slot=$slot');
      if (slot >= 0) _applyNoRoleReorder(skill, slot);
      _createRoleFromSkillDrop(skill, hov);
      return;
    }

    if (slot >= 0) {
      DebugConsole.log('  → REORDER to slot $slot');
      _applyNoRoleReorder(skill, slot);
    } else {
      DebugConsole.log('  → SNAP BACK (slot<0)');
    }
  }

  /// Loose shift skill long-press drag started — tracks drag so no-role insert indicators appear.
  void _onShiftLooseSkillDragStarted(Skill skill, String shiftId) {
    _dragOffset = _computeSkillDragOffset(_getShiftCellKey(skill.id));
    final shiftSkills = _getShiftLooseSkills(shiftId);
    final orig = shiftSkills.indexWhere((s) => s.id == skill.id);
    final shiftName = _shifts.where((s) => s.id == shiftId).map((s) => s.name).firstOrNull ?? '?';
    DebugConsole.log('SHIFT-LOOSE DRAG START  "${skill.name}"  shift=$shiftName($shiftId)  orig=$orig  looseCount=${shiftSkills.length}  allSkills=[${shiftSkills.map((s) => s.name).join(", ")}]');
    setState(() {
      _draggingSkill = skill;
      _draggingFromRoleId = null;
      _draggingFromShiftId = shiftId;
      _skillDragAccepted = false;
      _hoveredRoleId = null;
      _noRoleInsertSlot = _noRoleBase().length;
      _hoveredSkill = null;
      _hoveredShiftSkill = null;
      _shiftSkillInsertSlot = orig.clamp(0, max(0, shiftSkills.length - 1));
    });
  }

  /// Loose shift skill long-press drag ended — if dropped outside shift, remove from shift + reorder.
  void _onShiftLooseSkillDragEnd(DraggableDetails details, Skill skill, String shiftId) {
    final slot = _noRoleInsertSlot;
    final shiftSlot = _shiftSkillInsertSlot;
    final hov = _hoveredSkill;
    final hovShift = _hoveredShiftSkill;
    final accepted = _skillDragAccepted;

    DebugConsole.log('SHIFT-LOOSE DRAG END  "${skill.name}"  shift=$shiftId  slot=$slot  shiftSlot=$shiftSlot  hov=${hov?.name ?? "-"}  hovShift=${hovShift?.name ?? "-"}  accepted=$accepted');

    setState(() {
      _draggingSkill = null;
      _draggingFromShiftId = null;
      _hoveredShiftId = null;
      _noRoleInsertSlot = -1;
      _shiftSkillInsertSlot = -1;
      _hoveredSkill = null;
      _hoveredShiftSkill = null;
      _skillDragAccepted = false;
    });
    _dragNotifier.value = const _RoleSectionDragState();

    if (accepted) { DebugConsole.log('  → DragTarget handled'); return; }

    // If pointer is still inside the shift box → merge or reorder (same pattern as no-role)
    bool pointerInShift = false;
    try {
      final box = _shiftFolderBoxKeys[shiftId]?.currentContext?.findRenderObject() as RenderBox?;
      if (box != null && box.hasSize && box.attached) {
        pointerInShift = (box.localToGlobal(Offset.zero) & box.size).contains(_lastPointerPos);
      }
    } catch (_) {}
    if (pointerInShift) {
      // Priority 1: merge (ghost overlapped another loose skill — same as no-role hover merge)
      if (hovShift != null) {
        DebugConsole.log('  → ROLE CREATE IN SHIFT  "${skill.name}" + "${hovShift.name}"  shift=$shiftId');
        // Don't reorder before role creation — it causes a flash via _reload().
        // The role creation handles positioning directly.
        _createRoleFromSkillDropInShift(skill, hovShift, shiftId);
        return;
      }
      // Priority 2: intra-shift reorder
      if (shiftSlot >= 0) {
        final shiftSkills = _getShiftLooseSkills(shiftId);
        final oldIndex = shiftSkills.indexWhere((s) => s.id == skill.id);
        if (oldIndex >= 0 && oldIndex != shiftSlot) {
          DebugConsole.log('  → INTRA-SHIFT REORDER  $oldIndex → $shiftSlot');
          _onSkillReorderInShift(shiftId, shiftSkills, oldIndex, shiftSlot);
          return;
        }
      }
      DebugConsole.log('  → SNAP BACK (inside shift, same slot)');
      return;
    }

    // Dropped outside the shift → remove from shift
    DebugConsole.log('  → LEAVING SHIFT');
    AppDatabase.instance.setSkillShift(skill.id, null);

    if (hov != null) {
      DebugConsole.log('  → ROLE CREATE  "${skill.name}" + "${hov.name}"  slot=$slot');
      if (slot >= 0) _applyNoRoleReorder(skill, slot);
      _createRoleFromSkillDrop(skill, hov);
      return;
    }

    if (slot >= 0) {
      DebugConsole.log('  → REORDER to no-role slot $slot');
      _applyNoRoleReorder(skill, slot);
    } else {
      DebugConsole.log('  → SNAP BACK (slot<0)');
    }
  }

  void _onRoleSkillDragStarted(Skill skill, String roleId) {
    _dragOffset = _computeSkillDragOffset(_getRoleCellKey(skill.id));
    final members = _getRoleSkills(roleId);
    final orig = members.indexWhere((s) => s.id == skill.id);
    DebugConsole.log('ROLE DRAG START  "${skill.name}"  from role=$roleId  orig=$orig');
    setState(() {
      _draggingSkill = skill;
      _draggingFromRoleId = roleId;
      _skillDragAccepted = false;
      _hoveredRoleId = roleId; // ghost starts inside the source role
      _roleSkillInsertSlot = orig.clamp(0, max(0, members.length - 1));
      _noRoleInsertSlot = -1; // not in no-role area yet
      _hoveredSkill = null;
    });
  }

  void _onRoleSkillDragEnd(DraggableDetails details, Skill skill, String roleId) {
    // Capture state BEFORE clearing (these values are needed for the action)
    final roleSlot = _roleSkillInsertSlot;
    final noSlot = _noRoleInsertSlot;
    final hov = _hoveredSkill;
    final hovRole = _hoveredRoleId;
    final hovShiftAtDrop = _hoveredShiftId; // which shift was highlighted at drop time
    final accepted = _skillDragAccepted;
    final roleShiftId = _roleShiftMap[roleId];
    final lastPointer = _lastPointerPos;

    DebugConsole.log(
      '╔══ ROLE DRAG END ══════════════════════════════════════\n'
      '║ skill="${skill.name}" (${skill.id})\n'
      '║ fromRole=$roleId  roleShiftId=$roleShiftId\n'
      '║ roleSlot=$roleSlot  noSlot=$noSlot\n'
      '║ hovRole=$hovRole  hovSkill=${hov?.name ?? "null"}\n'
      '║ accepted=$accepted\n'
      '║ lastPointer=$lastPointer\n'
      '╚══════════════════════════════════════════════════════',
    );

    // Clear drag state WITHOUT setState — the action's setState will include these
    // in the same render frame, preventing the card from flashing back into the role.
    _draggingSkill = null;
    _draggingFromRoleId = null;
    _draggingFromShiftId = null;
    _roleSkillInsertSlot = -1;
    _hoveredRoleId = null;
    _hoveredShiftId = null;
    _noRoleInsertSlot = -1;
    _hoveredSkill = null;
    _skillDragAccepted = false;
    _dragNotifier.value = const _RoleSectionDragState();

    // If a DragTarget already handled it (its setState will rebuild)
    if (accepted) { DebugConsole.log('  ▶ BAIL: DragTarget handled (accepted=true)'); return; }

    // Execute action immediately — its setState will rebuild with both
    // drag state cleared AND skill moved, in one render frame (no flash).
    _applyRoleDragDrop(skill, roleId, roleShiftId, roleSlot, noSlot, hov, hovRole, hovShiftAtDrop, lastPointer);
  }

  /// Applies the actual data mutation for a role-skill drag after the UI has
  /// had a chance to render the card back in place (decoupled from drag-end).
  void _applyRoleDragDrop(Skill skill, String roleId, String? roleShiftId,
      int roleSlot, int noSlot, Skill? hov, String? hovRole, String? hovShiftAtDrop, Offset lastPointer) {
    DebugConsole.log(
      '╔══ _applyRoleDragDrop (POST-FRAME) ═══════════════════\n'
      '║ skill="${skill.name}"  fromRole=$roleId\n'
      '║ roleShiftId=$roleShiftId  roleSlot=$roleSlot  noSlot=$noSlot\n'
      '║ hovRole=$hovRole  hovSkill=${hov?.name ?? "null"}\n'
      '║ hovShiftAtDrop=$hovShiftAtDrop\n'
      '║ pointer=$lastPointer\n'
      '╚══════════════════════════════════════════════════════',
    );
    // Move to a different role box (detected by hover)
    if (hovRole != null && hovRole != roleId) {
      DebugConsole.log('  ▶ MOVE TO ROLE $hovRole');
      _onSkillDrop(skill, hovRole);
      return;
    }

    // If the SOURCE SHIFT was highlighted at drop time, leave role, stay in shift.
    // hovShiftAtDrop is null when ghost is over the role grid (suppressed),
    // so this only fires when the ghost was moved to the shift header/padding area.
    if (hovShiftAtDrop != null && hovShiftAtDrop == roleShiftId) {
      DebugConsole.log('  ▶ SHIFT HIGHLIGHT ACTIVE → LEAVE ROLE, STAY IN SHIFT $hovShiftAtDrop');
      _onSkillToShift(skill, hovShiftAtDrop);
      return;
    }

    // Check if pointer is inside the source role GRID (card area only, not header/padding)
    bool pointerInRole = false;
    try {
      final rbox = _roleGridKeys[roleId]?.currentContext?.findRenderObject() as RenderBox?;
      if (rbox != null && rbox.hasSize && rbox.attached) {
        final roleRect = rbox.localToGlobal(Offset.zero) & rbox.size;
        pointerInRole = roleRect.contains(lastPointer);
        DebugConsole.log('  ⓘ roleGridRect=$roleRect  pointer=$lastPointer  pointerInRole=$pointerInRole');
      }
    } catch (e) {
      DebugConsole.log('  ⚠ roleFolderBox error: $e');
    }
    if (pointerInRole) {
      final effectiveSlot = roleSlot >= 0 ? roleSlot : 0;
      final members = _getRoleSkills(roleId);
      final origIdx = members.indexWhere((s) => s.id == skill.id);
      if (origIdx == effectiveSlot || (origIdx >= 0 && effectiveSlot >= members.length - 1 && origIdx == members.length - 1)) {
        DebugConsole.log('  ▶ SNAP BACK (same position: orig=$origIdx slot=$effectiveSlot)');
        setState(() {}); // rebuild to clear drag visual state
        return;
      }
      DebugConsole.log('  ▶ INTRA-ROLE REORDER  orig=$origIdx → slot=$effectiveSlot');
      _applyIntraRoleReorder(skill, roleId, effectiveSlot);
      return;
    }

    // Skill is leaving the role.
    DebugConsole.log('  ⓘ Skill leaving role. roleShiftId=$roleShiftId  hov=${hov?.name ?? "null"}');

    // If the role is inside a shift → stay in shift as loose skill (unless hovering a no-role card).
    if (roleShiftId != null && hov == null) {
      bool pointerInShift = false;
      try {
        final sbox = _shiftFolderBoxKeys[roleShiftId]?.currentContext?.findRenderObject() as RenderBox?;
        if (sbox != null && sbox.hasSize && sbox.attached) {
          final full = sbox.localToGlobal(Offset.zero) & sbox.size;
          // Exclude 12px bottom margin so gap between shifts → non-folder
          final shiftRect = Rect.fromLTRB(full.left, full.top, full.right, full.bottom - 12);
          pointerInShift = shiftRect.contains(lastPointer);
          DebugConsole.log('  ⓘ shiftRect=$shiftRect  pointer=$lastPointer  pointerInShift=$pointerInShift');
        }
      } catch (e) {
        DebugConsole.log('  ⚠ shiftFolderBox error: $e');
      }
      if (pointerInShift) {
        DebugConsole.log('  ▶ LEAVE ROLE, STAY IN SHIFT $roleShiftId');
        _onSkillToShift(skill, roleShiftId);
        return;
      }
      DebugConsole.log('  ⓘ Pointer NOT in source shift → check other shifts');
    }

    // Cross-shift: use hovShiftAtDrop (matches visual highlight) for consistency.
    // If another shift was highlighted at drop time, move there.
    // If no shift was highlighted (gap/non-folder area), fall through to no-role.
    if (hovShiftAtDrop != null && hovShiftAtDrop != roleShiftId) {
      final shiftName = _shifts.where((s) => s.id == hovShiftAtDrop).map((s) => s.name).firstOrNull ?? '?';
      DebugConsole.log('  ▶ CROSS-SHIFT: MOVE TO SHIFT $shiftName ($hovShiftAtDrop)');
      _onSkillToShift(skill, hovShiftAtDrop);
      return;
    }

    final dropSlot = noSlot >= 0 ? noSlot : _noRoleBase().length;
    final effectiveShiftId = AppDatabase.instance.getSkillShift(skill.id) ?? roleShiftId;

    if (hov != null) {
      DebugConsole.log('  → ROLE CREATE  "${skill.name}" + "${hov.name}"  slot=$dropSlot');
      _performCrossRoleDrop(skill, roleId, effectiveShiftId, hov, dropSlot);
      return;
    }

    DebugConsole.log('  → MOVE TO NO-ROLE  slot=$dropSlot');
    _performCrossRoleDrop(skill, roleId, effectiveShiftId, null, dropSlot);
  }

  Future<void> _applyIntraRoleReorder(Skill skill, String roleId, int slot) async {
    final roleMembers = _getRoleSkills(roleId);
    final memberNames = roleMembers.map((s) => s.name).join(', ');
    DebugConsole.log('INTRA-ROLE REORDER START  "${skill.name}"  role=$roleId  slot=$slot  members=[$memberNames]');
    setState(() {
      final base = _getRoleSkills(roleId);
      final without = base.where((s) => s.id != skill.id).toList();
      final clampedSlot = slot.clamp(0, without.length);
      final si = _skills.indexWhere((s) => s.id == skill.id);
      if (si < 0) return;
      _skills.removeAt(si);
      if (clampedSlot >= without.length) {
        final li = without.isNotEmpty
            ? _skills.lastIndexWhere((s) => without.any((m) => m.id == s.id))
            : -1;
        _skills.insert(li >= 0 ? li + 1 : _skills.length, skill);
      } else {
        final ai = _skills.indexWhere((s) => s.id == without[clampedSlot].id);
        _skills.insert(ai >= 0 ? ai : _skills.length, skill);
      }
    });
    final newMembers = _getRoleSkills(roleId).map((s) => s.name).join(', ');
    DebugConsole.log('INTRA-ROLE REORDER  optimistic done  new members=[$newMembers]');
    // Suppress intermediate _reload from DB listener to prevent order reset
    _suppressReload = true;
    try {
      await AppDatabase.instance.persistSkillOrder(_skills.toList());
      DebugConsole.log('INTRA-ROLE REORDER  DB persist done');
    } finally {
      _suppressReload = false;
    }
    _reload();
    DebugConsole.log('INTRA-ROLE REORDER END');
  }

  /// Reorder loose skills within a shift folder (same logic as _applyIntraRoleReorder
  /// but scoped to the given shift's loose skills).
  Future<void> _onSkillReorderInShift(String shiftId, List<Skill> shiftLooseSkills, int oldIndex, int newIndex) async {
    if (oldIndex == newIndex || shiftLooseSkills.isEmpty) return;
    final skill = shiftLooseSkills[oldIndex];
    final before = shiftLooseSkills.map((s) => s.name).join(', ');
    DebugConsole.log('SHIFT REORDER  "${skill.name}"  shift=$shiftId  $oldIndex→$newIndex  before=[$before]');
    setState(() {
      final without = shiftLooseSkills.where((s) => s.id != skill.id).toList();
      final slot = newIndex.clamp(0, without.length);
      final si = _skills.indexWhere((s) => s.id == skill.id);
      if (si < 0) return;
      _skills.removeAt(si);
      if (slot >= without.length) {
        final li = without.isNotEmpty
            ? _skills.lastIndexWhere((s) => without.any((m) => m.id == s.id))
            : -1;
        _skills.insert(li >= 0 ? li + 1 : _skills.length, skill);
      } else {
        final ai = _skills.indexWhere((s) => s.id == without[slot].id);
        _skills.insert(ai >= 0 ? ai : _skills.length, skill);
      }
    });
    final after = _getShiftLooseSkills(shiftId).map((s) => s.name).join(', ');
    DebugConsole.log('SHIFT REORDER  optimistic done  after=[$after]');
    // Suppress intermediate _reload from DB listener to prevent order reset
    _suppressReload = true;
    try {
      await AppDatabase.instance.persistSkillOrder(_skills.toList());
      DebugConsole.log('SHIFT REORDER  DB persist done');
    } finally {
      _suppressReload = false;
    }
    _reload();
    DebugConsole.log('SHIFT REORDER END');
  }

  Future<void> _performCrossRoleDrop(Skill skill, String? fromRoleId, String? fromShiftId, Skill? dropOnSkill, int slot) async {
    DebugConsole.log('⚡ crossRoleDrop START  "${skill.name}"  from=$fromRoleId  slot=$slot  dropOn=${dropOnSkill?.name ?? "-"}');

    // Compute remaining members of the source role (if any)
    final remaining = fromRoleId != null
        ? _skills.where((s) => _skillRoleMap[s.id] == fromRoleId && s.id != skill.id).toList()
        : <Skill>[];
    final willDissolveRole = fromRoleId != null && remaining.length <= 1;
    DebugConsole.log('⚡ crossRoleDrop  remaining=${remaining.length}  willDissolve=$willDissolveRole');

    // Check if the source role was inside a shift
    final roleShiftId = fromRoleId != null ? _roleShiftMap[fromRoleId] : null;

    setState(() {
      // Remove from role/shift mapping
      _skillRoleMap.remove(skill.id);

      if (willDissolveRole && fromRoleId != null) {
        // Dissolve role
        if (remaining.length == 1) _skillRoleMap.remove(remaining.first.id);
        _roles.removeWhere((r) => r.id == fromRoleId);
        _collapsedRoles.remove(fromRoleId);
        _shiftCollapsedRoles.remove(fromRoleId);
        if (roleShiftId != null) _roleShiftMap.remove(fromRoleId);
        // If role was in a shift, keep remaining member in place (stays in shift
        // after DB sets its shift). Only move to end if role was NOT in a shift.
        if (remaining.isNotEmpty && roleShiftId == null) {
          final wi = _skills.indexWhere((s) => s.id == remaining.first.id);
          if (wi >= 0) {
            final s = _skills.removeAt(wi);
            _skills.add(s);
          }
        }
      }

      // Place dragged skill at slot in no-role list
      final noRoleNow = _skills
          .where((s) => !_skillRoleMap.containsKey(s.id) && AppDatabase.instance.getSkillShift(s.id) == null && s.id != skill.id)
          .toList();
      final wi = _skills.indexWhere((s) => s.id == skill.id);
      if (wi >= 0) _skills.removeAt(wi);
      final insertAt = slot.clamp(0, noRoleNow.length);
      DebugConsole.log('⚡ crossRoleDrop  noRoleNow=[${noRoleNow.map((s) => s.name).join(", ")}]  insertAt=$insertAt');
      if (insertAt >= noRoleNow.length) {
        if (noRoleNow.isNotEmpty) {
          final li = _skills.lastIndexWhere((s) => noRoleNow.any((n) => n.id == s.id));
          _skills.insert(li >= 0 ? li + 1 : _skills.length, skill);
        } else {
          _skills.add(skill);
        }
      } else {
        final ai = _skills.indexWhere((s) => s.id == noRoleNow[insertAt].id);
        _skills.insert(ai >= 0 ? ai : _skills.length, skill);
      }
    });

    // ── Capture desired order BEFORE async DB ops ──
    // Each DB call triggers _save() → notifyListeners() → _reload(), which
    // replaces _skills with the DB's old order. Capture now so we can
    // persist the correct order at the end.
    final desiredSkillOrder = _skills.toList();
    final noRoleAfter = desiredSkillOrder.where((s) => !_skillRoleMap.containsKey(s.id) && AppDatabase.instance.getSkillShift(s.id) == null).map((s) => s.name).join(', ');
    DebugConsole.log('⚡ crossRoleDrop  desiredNoRole=[$noRoleAfter]');

    // Suppress intermediate _reload during batch DB ops to prevent flickering
    _suppressReload = true;
    final db = AppDatabase.instance;
    try {
      if (fromShiftId != null) await db.setSkillShift(skill.id, null);
      await db.setSkillRole(skill.id, null);

      if (willDissolveRole && fromRoleId != null) {
        if (remaining.length == 1) {
          await db.setSkillRole(remaining.first.id, null);
          // If the role was in a shift, keep the remaining skill in the shift
          if (roleShiftId != null) {
            await db.setSkillShift(remaining.first.id, roleShiftId);
          }
        }
        await db.deleteRole(fromRoleId);
        _collapsedRoles.remove(fromRoleId);
        _shiftCollapsedRoles.remove(fromRoleId);
      }

      await db.persistSkillOrder(desiredSkillOrder);
      DebugConsole.log('⚡ crossRoleDrop  persistSkillOrder DONE');
    } finally {
      _suppressReload = false;
    }

    if (dropOnSkill != null) {
      // Drop on another no-role skill → role creation dialog
      await _createRoleFromSkillDrop(skill, dropOnSkill);
    } else {
      _reload();
    }
    DebugConsole.log('⚡ crossRoleDrop END');
  }

  void _applyNoRoleReorder(Skill skill, int displayedSlot) {
    DebugConsole.log('  applyReorder  "${skill.name}"  displayedSlot=$displayedSlot  skillsBefore=${_skills.length}');
    setState(() {
      final base = _noRoleBase();
      final without = base.where((s) => s.id != skill.id).toList();
      final slot = displayedSlot.clamp(0, without.length);
      final si = _skills.indexWhere((s) => s.id == skill.id);
      if (si < 0) { DebugConsole.log('  applyReorder SKIP: skill not in _skills'); return; }
      _skills.removeAt(si);
      if (slot >= without.length) {
        final li = without.isNotEmpty ? _skills.indexWhere((s) => s.id == without.last.id) : -1;
        _skills.insert(li >= 0 ? li + 1 : _skills.length, skill);
      } else {
        final ai = _skills.indexWhere((s) => s.id == without[slot].id);
        _skills.insert(ai >= 0 ? ai : _skills.length, skill);
      }
    });
    final noRoleOrder = _noRoleSkills.map((s) => s.name).join(', ');
    DebugConsole.log('  applyReorder DONE  noRole order=[$noRoleOrder]');
    AppDatabase.instance.persistSkillOrder(_skills.toList());
    DebugConsole.log('  persistSkillOrder called (async)');
  }

  // ── Closed role card drag helpers ────────────────────────────────────────────

  List<RoleGroup> _closedRoleBase() {
    final db = AppDatabase.instance;
    return _roles.where((r) => db.getRoleShift(r.id) == null && _collapsedRoles.contains(r.id)).toList();
  }

  List<RoleGroup> _buildDisplayedClosedRoles(List<RoleGroup> base) {
    if (_draggingRole == null || _closedRoleInsertSlot < 0) return base;
    final without = base.where((r) => r.id != _draggingRole!.id).toList();
    final slot = _closedRoleInsertSlot.clamp(0, without.length);
    without.insert(slot, _draggingRole!);
    return without;
  }

  void _onClosedRoleDragStarted(RoleGroup role) {
    _dragOffset = _computeSkillDragOffset(_getRoleFolderBoxKey(role.id));
    final base = _closedRoleBase();
    final orig = base.indexWhere((r) => r.id == role.id);
    DebugConsole.log('ROLE-CARD DRAG START  "${role.name}"  orig=$orig  total=${base.length}');
    setState(() {
      _draggingRole = role;
      _closedRoleInsertSlot = orig.clamp(0, max(0, base.length - 1));
      _hoveredMergeRole = null;
    });
  }

  void _onClosedRoleDragEnd(DraggableDetails details, RoleGroup role) {
    final slot = _closedRoleInsertSlot;
    final hov = _hoveredMergeRole;
    final stillExists = _closedRoleBase().any((r) => r.id == role.id);
    DebugConsole.log(
      'ROLE-CARD DRAG END  "${role.name}"  slot=$slot  '
      'merge=${hov?.name ?? "-"}  stillExists=$stillExists',
    );
    // Atomically clear drag state + apply reorder (avoids intermediate rebuild).
    setState(() {
      _draggingRole = null;
      _closedRoleInsertSlot = -1;
      _hoveredMergeRole = null;
      if (stillExists && hov == null && slot >= 0) {
        _applyClosedRoleReorderSync(role, slot);
      }
      // Optimistic merge: remove source role + remap skills immediately.
      if (stillExists && hov != null) {
        // Remap source skills to target so avatars appear instantly.
        for (final entry in _skillRoleMap.entries.toList()) {
          if (entry.value == role.id) _skillRoleMap[entry.key] = hov.id;
        }
        _roles.removeWhere((r) => r.id == role.id);
        _collapsedRoles.remove(role.id);
      }
    });
    _dragNotifier.value = const _RoleSectionDragState();
    if (stillExists && hov == null && slot >= 0) {
      DebugConsole.log('  → REORDER  slot=$slot  new order: ${_closedRoleBase().map((r) => r.name).join(", ")}');
      AppDatabase.instance.persistRoleOrder(_roles.toList());
    }
    // Ghost-center merge: DragTarget didn't fire, but ghost overlapped target → merge now.
    if (stillExists && hov != null) {
      DebugConsole.log('  → GHOST MERGE  "${role.name}" into "${hov.name}"');
      _mergeRoles(role, hov);
    }
  }

  // Called INSIDE a setState lambda — no nested setState.
  void _applyClosedRoleReorderSync(RoleGroup role, int displayedSlot) {
    final base = _closedRoleBase();
    final without = base.where((r) => r.id != role.id).toList();
    final slot = displayedSlot.clamp(0, without.length);
    final ri = _roles.indexWhere((r) => r.id == role.id);
    if (ri < 0) {
      DebugConsole.log('  REORDER SKIP: role not in _roles!');
      return;
    }
    _roles.removeAt(ri);
    if (slot >= without.length) {
      final li = without.isNotEmpty ? _roles.indexWhere((r) => r.id == without.last.id) : -1;
      _roles.insert(li >= 0 ? li + 1 : _roles.length, role);
    } else {
      final ai = _roles.indexWhere((r) => r.id == without[slot].id);
      _roles.insert(ai >= 0 ? ai : _roles.length, role);
    }
  }

  void _applyClosedRoleReorder(RoleGroup role, int displayedSlot) {
    setState(() => _applyClosedRoleReorderSync(role, displayedSlot));
  }

  Future<void> _mergeRoles(RoleGroup source, RoleGroup target) async {
    _collapsedRoles.remove(source.id);
    _suppressReload = true;
    try {
      await AppDatabase.instance.mergeRoles(source.id, target.id);
    } finally {
      _suppressReload = false;
    }
    _reload();
  }

  // ── Closed shift card drag helpers ────────────────────────────────────────────

  List<ShiftGroup> _closedShiftBase() =>
      _shifts.where((s) => _collapsedShifts.contains(s.id)).toList();

  List<ShiftGroup> _buildDisplayedClosedShifts(List<ShiftGroup> base) {
    if (_draggingShift == null || _closedShiftInsertSlot < 0) return base;
    final without = base.where((s) => s.id != _draggingShift!.id).toList();
    final slot = _closedShiftInsertSlot.clamp(0, without.length);
    without.insert(slot, _draggingShift!);
    return without;
  }

  void _onClosedShiftDragStarted(ShiftGroup shift) {
    _dragOffset = _computeSkillDragOffset(_getShiftFolderBoxKey(shift.id));
    final base = _closedShiftBase();
    final orig = base.indexWhere((s) => s.id == shift.id);
    setState(() {
      _draggingShift = shift;
      _closedShiftInsertSlot = orig.clamp(0, max(0, base.length - 1));
      _hoveredMergeShift = null;
    });
  }

  void _onClosedShiftDragEnd(DraggableDetails details, ShiftGroup shift) {
    final slot = _closedShiftInsertSlot;
    final hov = _hoveredMergeShift;
    setState(() {
      _draggingShift = null;
      _closedShiftInsertSlot = -1;
      _hoveredMergeShift = null;
    });
    _dragNotifier.value = const _RoleSectionDragState();
    if (slot >= 0) _applyClosedShiftReorder(shift, slot);
    if (hov != null) _mergeShifts(shift, hov);
  }

  void _applyClosedShiftReorder(ShiftGroup shift, int displayedSlot) {
    setState(() {
      final base = _closedShiftBase();
      final without = base.where((s) => s.id != shift.id).toList();
      final slot = displayedSlot.clamp(0, without.length);
      final si = _shifts.indexWhere((s) => s.id == shift.id);
      if (si < 0) return;
      _shifts.removeAt(si);
      if (slot >= without.length) {
        final li = without.isNotEmpty ? _shifts.indexWhere((s) => s.id == without.last.id) : -1;
        _shifts.insert(li >= 0 ? li + 1 : _shifts.length, shift);
      } else {
        final ai = _shifts.indexWhere((s) => s.id == without[slot].id);
        _shifts.insert(ai >= 0 ? ai : _shifts.length, shift);
      }
    });
  }

  Future<void> _mergeShifts(ShiftGroup source, ShiftGroup target) async {
    final db = AppDatabase.instance;
    // Move all roles and skills from source shift to target shift
    final sourceRoles = _getShiftRoles(source.id);
    for (final role in sourceRoles) {
      await db.setRoleShift(role.id, target.id);
    }
    final sourceSkills = db.getShiftSkills(source.id);
    for (final skill in sourceSkills) {
      await db.setSkillShift(skill.id, target.id);
    }
    _collapsedShifts.remove(source.id);
    await db.deleteShift(source.id);
    _reload();
  }


  Future<void> _createRoleFromSkillDrop(Skill dropped, Skill recipient) async {
    await Future.delayed(const Duration(milliseconds: 50));
    if (!mounted) return;

    final nameCtrl = TextEditingController(text: 'Role');
    int colorSlot = 0;
    String? finalName;
    int finalSlot = 0;

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(builder: (ctx, ss) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Új role mappa'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: nameCtrl,
            decoration: InputDecoration(hintText: 'Role neve',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)))),
          const SizedBox(height: 12),
          SizedBox(width: 260, child: Wrap(spacing: 6, runSpacing: 6,
            children: getAllRoleColorSlots().map((s) {
              final slot = s['slot'] as int;
              final roleColor = getRoleColor(slot);
              final sel = colorSlot == slot;
              return GestureDetector(
                onTap: () => ss(() => colorSlot = slot),
                child: Container(width: 32, height: 32,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: roleColor,
                    border: sel ? Border.all(color: Colors.black, width: 2.5) : null,
                  ),
                  child: sel ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
                ),
              );
            }).toList())),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Mégse')),
          TextButton(
            onPressed: () {
              if (nameCtrl.text.trim().isEmpty) return;
              finalName = nameCtrl.text.trim();
              finalSlot = colorSlot;
              Navigator.pop(ctx, true);
            },
            child: const Text('OK'),
          ),
        ],
      )),
    );
    nameCtrl.dispose();
    if (ok != true || finalName == null) return;

    // Optimistic UI update
    final optimisticId = 'tmp_${DateTime.now().millisecondsSinceEpoch}';
    final optimisticRole = RoleGroup(
      id: optimisticId,
      name: finalName!,
      colorSlot: finalSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    final oldRoleId = _skillRoleMap[dropped.id];
    DebugConsole.log('⚡ createRole  optimistic=$optimisticId  dropped=${dropped.name}  recipient=${recipient.name}  oldRoleId=$oldRoleId');
    setState(() {
      _roles.add(optimisticRole);
      _skillRoleMap[dropped.id] = optimisticId;
      _skillRoleMap[recipient.id] = optimisticId;
      _collapsedRoles.add(optimisticId);
    });

    // DB save — single batched operation (ONE _save())
    final db = AppDatabase.instance;
    String? realId;
    try {
      final newRole = await db.createRoleWithMembers(
        name: finalName!,
        colorSlot: finalSlot,
        skillIds: [dropped.id, recipient.id],
        dissolveRoleId: oldRoleId,
      );
      realId = newRole.id;
      DebugConsole.log('⚡ createRole  realId=$realId');
    } catch (e) {
      DebugConsole.log('⚡ createRole  ERROR: $e');
    }

    if (realId != null) _collapsedRoles.add(realId);
    _collapsedRoles.remove(optimisticId);

    // Ensure the new role is at the END of the list by persisting order
    _reload();
    if (realId != null) {
      // After reload, _roles comes from DB sorted by sortOrder.
      // Ensure the new role is last: move it to end and persist.
      final idx = _roles.indexWhere((r) => r.id == realId);
      if (idx >= 0 && idx < _roles.length - 1) {
        final role = _roles.removeAt(idx);
        _roles.add(role);
        DebugConsole.log('⚡ createRole  moved to end: idx=$idx → ${_roles.length - 1}');
        await db.persistRoleOrder(_roles.toList());
        _reload();
      }
    }
    DebugConsole.log('⚡ createRole END  roles=[${_roles.map((r) => '${r.name}(${r.sortOrder})').join(", ")}]');
  }

  Future<void> _createRoleFromSkillDropInShift(Skill dropped, Skill recipient, String shiftId) async {
    // Immediate creation — no dialog, uses default name "Role" and colorSlot 0.
    // User can edit the role name/color later via the role edit button.
    const finalName = 'Role';
    const finalSlot = 0;

    // Optimistic UI update
    final optimisticId = 'tmp_${DateTime.now().millisecondsSinceEpoch}';
    final optimisticRole = RoleGroup(
      id: optimisticId,
      name: finalName!,
      colorSlot: finalSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    final oldRoleId = _skillRoleMap[dropped.id];
    DebugConsole.log('⚡ createRoleInShift  optimistic=$optimisticId  shift=$shiftId  dropped=${dropped.name}  recipient=${recipient.name}');
    setState(() {
      _roles.add(optimisticRole);
      _skillRoleMap[dropped.id] = optimisticId;
      _skillRoleMap[recipient.id] = optimisticId;
      _roleShiftMap[optimisticId] = shiftId;
      // Don't add to _shiftCollapsedRoles — show as open box immediately
    });

    // DB save — suppress intermediate _reload from DB listener
    final db = AppDatabase.instance;
    String? realId;
    _suppressReload = true;
    try {
      final newRole = await db.createRoleWithMembers(
        name: finalName,
        colorSlot: finalSlot,
        skillIds: [dropped.id, recipient.id],
        dissolveRoleId: oldRoleId,
        assignToShiftId: shiftId,
      );
      realId = newRole.id;
      DebugConsole.log('⚡ createRoleInShift  realId=$realId');
    } catch (e) {
      DebugConsole.log('⚡ createRoleInShift  ERROR: $e');
    }

    // Keep role open (not collapsed) after creation
    _shiftCollapsedRoles.remove(optimisticId);

    // Ensure the new role is at the END of the list
    _suppressReload = false;
    _reload();
    if (realId != null) {
      final idx = _roles.indexWhere((r) => r.id == realId);
      if (idx >= 0 && idx < _roles.length - 1) {
        final role = _roles.removeAt(idx);
        _roles.add(role);
        DebugConsole.log('⚡ createRoleInShift  moved to end: idx=$idx → ${_roles.length - 1}');
        _suppressReload = true;
        try {
          await db.persistRoleOrder(_roles.toList());
        } finally {
          _suppressReload = false;
        }
        _reload();
      }
    }
    DebugConsole.log('⚡ createRoleInShift END');
  }

  Future<void> _onSkillDrop(Skill skill, String? roleId) async {
    _skillDragAccepted = true;
    final oldRoleId = _skillRoleMap[skill.id];
    DebugConsole.log('⚡ _onSkillDrop "${skill.name}" → roleId=$roleId  oldRole=${oldRoleId ?? "null"}');

    // ── Optimistic UI update (before any await) ──────────────────────
    setState(() {
      _skillRoleMap.remove(skill.id);
      if (roleId != null) _skillRoleMap[skill.id] = roleId;

      // Move skill to end of target role members in _skills
      final wi = _skills.indexWhere((s) => s.id == skill.id);
      if (wi >= 0) {
        _skills.removeAt(wi);
        if (roleId != null) {
          // Insert after the last member of the target role
          int insertAt = _skills.length;
          for (int i = _skills.length - 1; i >= 0; i--) {
            if (_skillRoleMap[_skills[i].id] == roleId) {
              insertAt = i + 1;
              break;
            }
          }
          _skills.insert(insertAt, skill);
        } else {
          // Moving to no-role → append at end
          _skills.add(skill);
        }
      }

      // Dissolve old role if it now has ≤1 member
      if (oldRoleId != null && oldRoleId != roleId) {
        final remaining = _skills
            .where((s) => _skillRoleMap[s.id] == oldRoleId && s.id != skill.id)
            .toList();
        if (remaining.length <= 1) {
          if (remaining.length == 1) _skillRoleMap.remove(remaining.first.id);
          _roles.removeWhere((r) => r.id == oldRoleId);
          _collapsedRoles.remove(oldRoleId);
        }
      }
    });
    DebugConsole.log('⚡ _onSkillDrop optimistic setState done');

    // ── DB save (suppress intermediate _reload) ─────────────────────
    _suppressReload = true;
    try {
      await AppDatabase.instance.moveSkillToRole(
        skill.id, roleId,
        oldRoleId: (oldRoleId != null && oldRoleId != roleId) ? oldRoleId : null,
      );
      await AppDatabase.instance.persistSkillOrder(_skills.toList());
    } finally {
      _suppressReload = false;
    }
    DebugConsole.log('⚡ _onSkillDrop DB save done');
    _reload();
    DebugConsole.log('⚡ _onSkillDrop END');
  }

  Future<void> _onSkillToShift(Skill skill, String shiftId) async {
    _skillDragAccepted = true;
    final oldRoleId = _skillRoleMap[skill.id];
    DebugConsole.log('⚡ _onSkillToShift "${skill.name}" → shiftId=$shiftId  oldRole=${oldRoleId ?? "null"}');

    // ── Optimistic UI update (before any await) ──────────────────────
    setState(() {
      _skillRoleMap.remove(skill.id);

      // Remove skill from current position
      final wi = _skills.indexWhere((s) => s.id == skill.id);
      if (wi >= 0) _skills.removeAt(wi);

      // Insert after the last skill that belongs to this shift (loose or in role)
      // so it becomes the last loose skill in the shift without disrupting other skills.
      final db = AppDatabase.instance;
      int insertAt = _skills.length; // fallback: end of list
      for (int i = _skills.length - 1; i >= 0; i--) {
        final sid = _skills[i].id;
        final skillShift = db.getSkillShift(sid);
        final skillRole = _skillRoleMap[sid];
        final roleShift = skillRole != null ? _roleShiftMap[skillRole] : null;
        if (skillShift == shiftId || roleShift == shiftId) {
          insertAt = i + 1;
          break;
        }
      }
      _skills.insert(insertAt, skill);

      // Don't dissolve role optimistically — let DB + _reload() handle it.
    });
    DebugConsole.log('⚡ _onSkillToShift optimistic setState done');

    // ── DB save (suppress intermediate _reload) ─────────────────────
    // Capture remaining members BEFORE DB op (role might dissolve)
    final remainingMembers = oldRoleId != null
        ? _skills.where((s) => _skillRoleMap[s.id] == oldRoleId && s.id != skill.id).toList()
        : <Skill>[];
    final sourceShiftId = oldRoleId != null ? _roleShiftMap[oldRoleId] : null;

    _suppressReload = true;
    try {
      await AppDatabase.instance.moveSkillToShift(
        skill.id, shiftId,
        oldRoleId: oldRoleId,
      );
      // If role dissolved and was in a shift, ensure remaining member stays in the shift
      if (remainingMembers.length == 1 && sourceShiftId != null) {
        final remaining = remainingMembers.first;
        if (AppDatabase.instance.getSkillShift(remaining.id) == null) {
          DebugConsole.log('⚡ _onSkillToShift  setting remaining "${remaining.name}" shift=$sourceShiftId');
          await AppDatabase.instance.setSkillShift(remaining.id, sourceShiftId);
        }
      }
      await AppDatabase.instance.persistSkillOrder(_skills.toList());
    } finally {
      _suppressReload = false;
    }
    DebugConsole.log('⚡ _onSkillToShift DB save done');
    _reload();
    DebugConsole.log('⚡ _onSkillToShift END');
  }

  Future<void> _onRoleToShift(RoleGroup role, String shiftId) async {
    _lastRoleHandledId = role.id;
    await AppDatabase.instance.setRoleShift(role.id, shiftId);
    _reload();
  }

  void _toggleFab() {
    setState(() => _fabExpanded = !_fabExpanded);
    if (_fabExpanded) { _fabCtrl.forward(); } else { _fabCtrl.reverse(); }
  }

  void _openAddSkill() {
    setState(() => _fabExpanded = false);
    _fabCtrl.reverse();
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => AddSkillScreen(onSkillCreated: _reload)),
    );
  }

  void _openEditSkill(Skill skill) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => EditSkillScreen(skillId: skill.id, onSkillUpdated: _reload)),
    );
  }

  Future<void> _editRole(RoleGroup role) async {
    final nameCtrl = TextEditingController(text: role.name);
    int colorSlot = role.colorSlot;
    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(backgroundColor: Colors.white,
          title: const Text('Role szerkesztése'),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              TextField(controller: nameCtrl,
                  decoration: InputDecoration(hintText: 'Role neve',
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)))),
              const SizedBox(height: 12),
              SizedBox(width: 260, child: Wrap(spacing: 5, runSpacing: 5,
                  children: getAllRoleColorSlots().map((s) {
                    final slot = s['slot'] as int;
                    final roleColor = getRoleColor(slot);
                    final selected = colorSlot == slot;
                    return GestureDetector(
                      onTap: () => setState(() => colorSlot = slot),
                      child: Container(
                        width: 30, height: 30,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: roleColor,
                          border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                        ),
                        child: selected ? const Icon(Icons.check, size: 14, color: Colors.white) : null,
                      ),
                    );
                  }).toList())),
            ]),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
            TextButton(
              onPressed: () async {
                await AppDatabase.instance.updateRole(role.id,
                    name: nameCtrl.text.trim(), colorSlot: colorSlot);
                if (ctx.mounted) Navigator.pop(ctx);
                _reload();
              },
              child: const Text('Mentés'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _deleteRole(RoleGroup role) async {
    final inShift = AppDatabase.instance.getRoleShift(role.id) != null;
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Role törlése'),
        content: Text('Biztosan törlöd a(z) "${role.name}" role mappát? ${inShift ? 'A skillek a shift mappában maradnak role nélkül.' : 'A skillek szerepkör nélküliek lesznek.'}'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Mégse')),
          TextButton(onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Törlés', style: TextStyle(color: Colors.red))),
        ],
      ),
    );
    if (confirm != true) return;
    final roleSkills = _getRoleSkills(role.id);
    _collapsedRoles.remove(role.id);
    _shiftCollapsedRoles.remove(role.id);
    await AppDatabase.instance.deleteRole(role.id);
    // Move freed skills to end of _skills
    setState(() {
      for (final s in roleSkills) {
        final wi = _skills.indexWhere((sk) => sk.id == s.id);
        if (wi >= 0) {
          final removed = _skills.removeAt(wi);
          _skills.add(removed);
        }
      }
    });
    await AppDatabase.instance.persistSkillOrder(_skills.toList());
    _reload();
  }

  Future<void> _editShift(ShiftGroup shift) async {
    final nameCtrl = TextEditingController(text: shift.name);
    int colorSlot = shift.colorSlot;
    final shiftBreaks = List<ShiftBreak>.from(shift.breaks);
    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(backgroundColor: Colors.white,
          title: const Text('Shift szerkesztése'),
          content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: nameCtrl,
                decoration: InputDecoration(hintText: 'Shift neve',
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)))),
            const SizedBox(height: 12),
            SizedBox(width: 260, child: Wrap(spacing: 5, runSpacing: 5,
                children: getAllShiftColorSlots().map((s) {
                  final slot = s['slot'] as int;
                  final shiftColor = getShiftColor(slot);
                  final selected = colorSlot == slot;
                  return GestureDetector(
                    onTap: () => setState(() => colorSlot = slot),
                    child: Container(
                      width: 30, height: 30,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: shiftColor,
                        border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                      ),
                      child: selected ? const Icon(Icons.check, size: 14, color: Colors.white) : null,
                    ),
                  );
                }).toList())),
            const SizedBox(height: 16),
            ..._buildBreakRows(ctx, shiftBreaks, setState),
          ])),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
            TextButton(
              onPressed: () async {
                await AppDatabase.instance.updateShift(shift.id,
                    name: nameCtrl.text.trim(),
                    colorSlot: colorSlot,
                    breaks: shiftBreaks,
                );
                if (ctx.mounted) Navigator.pop(ctx);
                _reload();
              },
              child: const Text('Mentés'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _deleteShift(ShiftGroup shift) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Shift törlése'),
        content: Text('Biztosan törlöd a(z) "${shift.name}" shift mappát?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Mégse')),
          TextButton(onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Törlés', style: TextStyle(color: Colors.red))),
        ],
      ),
    );
    if (confirm != true) return;
    final db = AppDatabase.instance;
    // Collect all skills that will be freed
    final directSkills = db.getShiftSkills(shift.id);
    final shiftRoles = _getShiftRoles(shift.id);
    final roleSkills = shiftRoles.expand((r) => _getRoleSkills(r.id)).toList();
    final allFreedSkills = [...directSkills, ...roleSkills];

    _collapsedShifts.remove(shift.id);
    await db.deleteShift(shift.id);
    // Move freed skills to end of _skills
    setState(() {
      for (final s in allFreedSkills) {
        final wi = _skills.indexWhere((sk) => sk.id == s.id);
        if (wi >= 0) {
          final removed = _skills.removeAt(wi);
          _skills.add(removed);
        }
      }
    });
    await db.persistSkillOrder(_skills.toList());
    _reload();
  }


  /// Returns true if [text] prefix-matches any word in [target] (case-insensitive).
  bool _prefixMatch(String target, String query) {
    if (query.isEmpty) return true;
    final qParts = query.toLowerCase().split(' ').where((p) => p.isNotEmpty).toList();
    final tParts = target.toLowerCase().split(' ').where((p) => p.isNotEmpty).toList();
    int qi = 0;
    for (final tp in tParts) {
      if (qi < qParts.length && tp.startsWith(qParts[qi])) qi++;
    }
    return qi == qParts.length;
  }

  bool get _hasSearch => _searchText.trim().isNotEmpty;

  Widget _sectionHeader(String text) => Padding(
    padding: const EdgeInsets.only(top: 16, bottom: 8),
    child: Text(text, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
  );

  void _closeTagSheet() {
    setState(() => _tagSheetOpen = false);
    // After animation completes, clamp scroll if empty space at bottom
    Future.delayed(const Duration(milliseconds: 260), () {
      if (!mounted) return;
      final sc = _scrollController;
      if (sc.hasClients && sc.offset > sc.position.maxScrollExtent) {
        sc.animateTo(
          sc.position.maxScrollExtent,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Widget _buildSearchRow() {
    final hasSearch = _hasSearch;
    final db = AppDatabase.instance;
    final hasFilter = hasSearch || _activeTagIds.isNotEmpty;

    // Active tag pills + text field
    final content = SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(children: [
        ..._activeTagIds.map((tid) {
          final tag = db.getTagById(tid);
          if (tag == null) return const SizedBox.shrink();
          final grad = getTagGradient(tag.colorSlot);
          return Padding(
            padding: const EdgeInsets.only(right: 6),
            child: Container(
              padding: const EdgeInsets.fromLTRB(8, 4, 4, 4),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                gradient: LinearGradient(colors: grad, begin: Alignment.topLeft, end: Alignment.bottomRight),
              ),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.local_offer, size: 11, color: Colors.white),
                const SizedBox(width: 4),
                Text(tag.name, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white)),
                const SizedBox(width: 4),
                GestureDetector(
                  onTap: () => setState(() => _activeTagIds.remove(tid)),
                  child: const Icon(Icons.close, size: 12, color: Colors.white70),
                ),
              ]),
            ),
          );
        }),
        IntrinsicWidth(
          child: TextField(
            controller: _searchCtrl,
            style: const TextStyle(fontSize: 13),
            cursorOpacityAnimates: false,
            decoration: InputDecoration(
              hintText: _activeTagIds.isEmpty ? 'Keresés...' : '',
              hintStyle: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
              border: InputBorder.none,
              isDense: true,
              contentPadding: EdgeInsets.zero,
            ),
            onChanged: (v) => setState(() => _searchText = v),
          ),
        ),
      ]),
    );

    return AnimatedContainer(
      duration: const Duration(milliseconds: 200),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(30),
        boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 8, offset: Offset(0, 2))],
        border: hasFilter
            ? Border.all(color: const Color(0xFF2ECDC4), width: 1.5)
            : Border.all(color: const Color(0xFFEEEEEE)),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        child: Row(
          children: [
            const Icon(Icons.search, size: 18, color: AppColors.textSecondary),
            const SizedBox(width: 8),
            Expanded(child: content),
            if (hasFilter) ...[
              const SizedBox(width: 8),
              GestureDetector(
                onTap: () => setState(() {
                  _searchText = '';
                  _searchCtrl.clear();
                  _activeTagIds.clear();
                  _searchExpandedShifts.clear();
                  _searchExpandedRoles.clear();
                }),
                child: const Icon(Icons.close, size: 18, color: AppColors.textSecondary),
              ),
            ],
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final noRole = _noRoleSkills;
    final displaySkills = _activeTagIds.isEmpty
        ? noRole
        : noRole.where((s) {
            final tid = AppDatabase.instance.getSkillTagId(s.id);
            return tid != null && _activeTagIds.contains(tid);
          }).toList();
    final db = AppDatabase.instance;
    return Stack(
      children: [
        // Outer DragTarget to remove skill from any role (drop on empty area)
        DragTarget<Object>(
          onWillAcceptWithDetails: (d) {
            if (d.data is Skill) {
              final s = d.data as Skill;
              final fromRole = _draggingFromRoleId;
              final fromShift = _draggingFromShiftId;
              final inMap = _skillRoleMap.containsKey(s.id);
              final inShift = AppDatabase.instance.getSkillShift(s.id) != null;
              if (fromRole != null) {
                DebugConsole.log('🎯 OUTER-DT onWillAccept "${s.name}" REJECT: fromRole=$fromRole');
                return false;
              }
              if (fromShift != null) {
                DebugConsole.log('🎯 OUTER-DT onWillAccept "${s.name}" REJECT: fromShift=$fromShift');
                return false;
              }
              final result = inMap || inShift;
              DebugConsole.log('🎯 OUTER-DT onWillAccept "${s.name}" inMap=$inMap inShift=$inShift → $result');
              return result;
            }
            if (d.data is RoleGroup) {
              return AppDatabase.instance.getRoleShift((d.data as RoleGroup).id) != null;
            }
            return false;
          },
          onAcceptWithDetails: (d) async {
            if (d.data is Skill) {
              final skill = d.data as Skill;
              if (_draggingFromRoleId != null) return;
              if (_draggingFromShiftId != null) return;
              DebugConsole.log('⚡ OUTER-DT ACCEPT "${skill.name}" → null  (accepted=true)');
              _skillDragAccepted = true;
              if (AppDatabase.instance.getSkillShift(skill.id) != null) {
                await AppDatabase.instance.setSkillShift(skill.id, null);
              }
              await _onSkillDrop(skill, null);
            } else if (d.data is RoleGroup) {
              final role = d.data as RoleGroup;
              if (_lastRoleHandledId == role.id) { _lastRoleHandledId = null; return; }
              await AppDatabase.instance.setRoleShift(role.id, null);
              _reload();
            }
          },
          builder: (ctx, candidateData, _) {
            final query = _searchText.trim();
            return Listener(
              onPointerDown: (e) => _lastPointerPos = e.position,
              onPointerMove: (e) {
                _lastPointerPos = e.position;
                _updateSkillDragState(e.position);
              },
              child: ListView(
              controller: _scrollController,
              padding: EdgeInsets.fromLTRB(12, 70, 12, _tagSheetOpen ? 100 + _tagSheetHeight : 100),
              children: [
                // ── Search filtered view ──────────────────────────────────
                if (_hasSearch) ...[
                  Builder(builder: (ctx) {
                    final matchSkills = _skills.where((s) {
                      final nameMatch = _prefixMatch(s.name, query);
                      final tagMatch = _activeTagIds.isEmpty ||
                          _activeTagIds.contains(AppDatabase.instance.getSkillTagId(s.id));
                      return nameMatch && tagMatch;
                    }).toList();
                    final matchRoles = _roles.where((r) => _prefixMatch(r.name, query)).toList();
                    final matchShifts = _shifts.where((s) => _prefixMatch(s.name, query)).toList();
                    if (matchSkills.isEmpty && matchRoles.isEmpty && matchShifts.isEmpty) {
                      return const Padding(
                        padding: EdgeInsets.only(top: 40),
                        child: Center(child: Text('Nincs találat',
                            style: TextStyle(color: AppColors.textSecondary, fontSize: 14))),
                      );
                    }
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (matchShifts.isNotEmpty) ...[
                          _sectionHeader('Shift mappák (${matchShifts.length})'),
                          // Closed shifts: 3-column grid, open shifts: full-width box
                          Builder(builder: (ctx) {
                            final closedInSearch = matchShifts.where((s) => !_searchExpandedShifts.contains(s.id)).toList();
                            final openInSearch = matchShifts.where((s) => _searchExpandedShifts.contains(s.id)).toList();
                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (closedInSearch.isNotEmpty)
                                  LayoutBuilder(builder: (ctx, box) {
                                    const cols = 3;
                                    const spacing = 6.0;
                                    final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                                    final cellH = cellW * 128 / 90;
                                    final rowCount = (closedInSearch.length / cols).ceil();
                                    final totalH = rowCount > 0 ? rowCount * (cellH + spacing) - spacing : 0.0;
                                    return SizedBox(
                                      height: totalH,
                                      child: Stack(
                                        children: closedInSearch.asMap().entries.map((e) {
                                          final i = e.key;
                                          final s = e.value;
                                          final left = (i % cols) * (cellW + spacing);
                                          final top = (i ~/ cols) * (cellH + spacing);
                                          return Positioned(
                                            key: ValueKey('search-shift-${s.id}'),
                                            left: left, top: top,
                                            width: cellW, height: cellH,
                                            child: _CollapsedShiftCard(
                                              shift: s,
                                              shiftSkills: db.getShiftSkills(s.id),
                                              shiftRoles: _getShiftRoles(s.id),
                                              onExpand: () => setState(() => _searchExpandedShifts.add(s.id)),
                                              onSkillDrop: (skill) {
                                                _skillDragAccepted = true;
                                                _onSkillToShift(skill, s.id);
                                              },
                                              onRoleDrop: (role) => _onRoleToShift(role, s.id),
                                            ),
                                          );
                                        }).toList(),
                                      ),
                                    );
                                  }),
                                ...openInSearch.map((s) {
                                  final shiftSkills = _buildDisplayedShiftSkills(s.id);
                                  final shiftRoles = _getShiftRoles(s.id);
                                  final roleSkillsMap = Map.fromEntries(
                                    shiftRoles.map((r) => MapEntry(r.id, _buildDisplayedRoleMembers(r.id))));
                                  return _ShiftBigBox(
                                    key: ValueKey('search-shift-box-${s.id}'),
                                    shift: s,
                                    containerKey: _getShiftFolderBoxKey(s.id),
                                    shiftGridKey: _getShiftGridKey(s.id),
                                    cellKeyProvider: _getShiftCellKey,
                                    memberWidgetKeyProvider: _getShiftMemberWidgetKey,
                                    roleGridKeyProvider: _getRoleGridKey,
                                    roleFolderBoxKeyProvider: _getRoleFolderBoxKey,
                                    roleCellKeyProvider: _getRoleCellKey,
                                    roleMemberWidgetKeyProvider: _getRoleMemberWidgetKey,
                                    skills: shiftSkills,
                                    roleGroups: shiftRoles,
                                    roleSkillsMap: roleSkillsMap,
                                    shiftCollapsedRoles: _shiftCollapsedRoles,
                                    listIndex: 0,
                                    onCollapse: () => setState(() => _searchExpandedShifts.remove(s.id)),
                                    onEdit: () => _editShift(s),
                                    onDelete: () => _deleteShift(s),
                                    onSkillDrop: (skill) => _onSkillToShift(skill, s.id),
                                    onRoleDrop: (role) => _onRoleToShift(role, s.id),
                                    onSkillDropOnRole: (skill, roleId) => _onSkillDrop(skill, roleId),
                                    onCollapseRole: (roleId) { setState(() => _shiftCollapsedRoles.add(roleId)); _persistCollapsedState(); },
                                    onExpandRole: (roleId) { setState(() => _shiftCollapsedRoles.remove(roleId)); _persistCollapsedState(); },
                                    onEditRole: (role) => _editRole(role),
                                    onDeleteRole: (role) => _deleteRole(role),
                                    onEditSkill: _openEditSkill,
                                    onSkillReorderInShift: (oldIdx, newIdx) => _onSkillReorderInShift(s.id, _getShiftLooseSkills(s.id), oldIdx, newIdx),
                                    onSkillDragAccepted: () { _skillDragAccepted = true; },
                                    onSkillDragStarted: (sk) {
                                      final rid = _skillRoleMap[sk.id];
                                      if (rid != null) {
                                        _onRoleSkillDragStarted(sk, rid);
                                      } else {
                                        _onShiftLooseSkillDragStarted(sk, s.id);
                                      }
                                    },
                                    onSkillDragEnd: (d, sk) {
                                      final rid = _draggingFromRoleId;
                                      if (rid != null) {
                                        _onRoleSkillDragEnd(d, sk, rid);
                                      } else if (_draggingFromShiftId != null) {
                                        _onShiftLooseSkillDragEnd(d, sk, _draggingFromShiftId!);
                                      } else {
                                        _onShiftLooseSkillDragEnd(d, sk, s.id);
                                      }
                                    },
                                    offstageSkill: (_draggingFromShiftId == s.id && _shiftSkillInsertSlot < 0) ? _draggingSkill : null,
                                    hoveredSkillId: _draggingFromShiftId == s.id ? _hoveredShiftSkill?.id : null,
                                    draggingSkillId: _draggingSkill?.id,
                                    isDraggingFromRole: _draggingFromRoleId != null,
                                    pointerHighlight: _hoveredShiftId == s.id,
                                    offstageRoleSkill: (_draggingFromRoleId != null
                                        && _roleShiftMap[_draggingFromRoleId] == s.id
                                        && _hoveredRoleId != _draggingFromRoleId)
                                        ? _draggingSkill : null,
                                    offstageRoleSkillDragStarted: _draggingFromRoleId != null ? (sk) => _onRoleSkillDragStarted(sk, _draggingFromRoleId!) : null,
                                    offstageRoleSkillDragEnd: _draggingFromRoleId != null ? (d, sk) => _onRoleSkillDragEnd(d, sk, _draggingFromRoleId!) : null,
                                  );
                                }),
                              ],
                            );
                          }),
                        ],
                        if (matchRoles.isNotEmpty) ...[
                          _sectionHeader('Role mappák (${matchRoles.length})'),
                          Builder(builder: (ctx) {
                            final closedInSearch = matchRoles.where((r) => !_searchExpandedRoles.contains(r.id)).toList();
                            final openInSearch = matchRoles.where((r) => _searchExpandedRoles.contains(r.id)).toList();
                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (closedInSearch.isNotEmpty)
                                  LayoutBuilder(builder: (ctx, box) {
                                    const cols = 3;
                                    const spacing = 6.0;
                                    final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                                    final cellH = cellW * 128 / 90;
                                    final rowCount = (closedInSearch.length / cols).ceil();
                                    final totalH = rowCount > 0 ? rowCount * (cellH + spacing) - spacing : 0.0;
                                    return SizedBox(
                                      height: totalH,
                                      child: Stack(
                                        children: closedInSearch.asMap().entries.map((e) {
                                          final i = e.key;
                                          final r = e.value;
                                          final left = (i % cols) * (cellW + spacing);
                                          final top = (i ~/ cols) * (cellH + spacing);
                                          return Positioned(
                                            key: ValueKey('search-role-${r.id}'),
                                            left: left, top: top,
                                            width: cellW, height: cellH,
                                            child: _CollapsedRoleCard(
                                              role: r,
                                              members: _getRoleSkills(r.id),
                                              onExpand: () => setState(() => _searchExpandedRoles.add(r.id)),
                                            ),
                                          );
                                        }).toList(),
                                      ),
                                    );
                                  }),
                                ...openInSearch.map((r) {
                                  final members = _getRoleSkills(r.id);
                                  return Padding(
                                    padding: const EdgeInsets.only(bottom: 12),
                                    child: DragTarget<Skill>(
                                      onWillAcceptWithDetails: (d) {
                                        final mapped = _skillRoleMap[d.data.id];
                                        final result = mapped != r.id;
                                        DebugConsole.log('SEARCH-ROLE-DT onWillAccept "${d.data.name}" mapped=$mapped role=${r.id} → $result');
                                        return result;
                                      },
                                      onAcceptWithDetails: (d) {
                                        DebugConsole.log('⚡ SEARCH-ROLE-DT ACCEPT "${d.data.name}" → role ${r.id}  (accepted=true)');
                                        _skillDragAccepted = true;
                                        _onSkillDrop(d.data, r.id);
                                      },
                                      builder: (_, sc, __) => _RoleBigBox(
                                        key: ValueKey('search-role-box-${r.id}'),
                                        role: r,
                                        members: members,
                                        listIndex: 0,
                                        hovering: sc.isNotEmpty,
                                        onCollapse: () => setState(() => _searchExpandedRoles.remove(r.id)),
                                        onEditRole: () => _editRole(r),
                                        onDeleteRole: () => _deleteRole(r),
                                        onEditSkill: _openEditSkill,
                                        onSkillDragStarted: (s) => _onRoleSkillDragStarted(s, r.id),
                                        onSkillDragEnd: (d, sk) => _onRoleSkillDragEnd(d, sk, r.id),
                                      ),
                                    ),
                                  );
                                }),
                              ],
                            );
                          }),
                        ],
                        if (matchSkills.isNotEmpty) ...[
                          _sectionHeader('Skillek (${matchSkills.length})'),
                          LayoutBuilder(builder: (ctx, box) {
                            const cols = 3;
                            const spacing = 6.0;
                            const cellH = 135.0;
                            final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                            final rowCount = (matchSkills.length / cols).ceil();
                            final totalH = rowCount > 0 ? rowCount * (cellH + spacing) - spacing : 0.0;

                            // Viewport culling
                            Rect? visibleRect;
                            final ro = ctx.findRenderObject() as RenderBox?;
                            if (ro != null && ro.attached) {
                              final gridGlobal = ro.localToGlobal(Offset.zero);
                              final screenH = MediaQuery.of(ctx).size.height;
                              final visTop = -gridGlobal.dy;
                              final visBottom = screenH - gridGlobal.dy;
                              visibleRect = Rect.fromLTRB(0, visTop - cellH, box.maxWidth, visBottom + cellH);
                            }

                            final (startRow, endRow) = SkillGridPainter.visibleRowRange(
                              visibleRect, rowCount, cellH, spacing);

                            final cardData = matchSkills.map((s) {
                              final grad = getSkillAvatarGradient(s.colorSlot);
                              final tag = db.getSkillTag(s.id);
                              return SkillCardData(
                                id: s.id,
                                name: s.name,
                                timeRange: '${s.startTime}–${s.endTime}',
                                gradA: grad[0],
                                gradB: grad[1],
                                iconData: getIconData(s.iconSlot),
                                tagGradient: tag != null ? getTagGradient(tag.colorSlot) : null,
                              );
                            }).toList();

                            return SizedBox(
                              height: totalH,
                              child: Stack(
                                children: [
                                  Positioned.fill(
                                    child: RepaintBoundary(
                                      child: CustomPaint(
                                        painter: SkillGridPainter(
                                          cards: cardData,
                                          columns: cols,
                                          cellWidth: cellW,
                                          cellHeight: cellH,
                                          spacing: spacing,
                                          visibleRect: visibleRect,
                                        ),
                                      ),
                                    ),
                                  ),
                                  ...matchSkills.asMap().entries
                                      .where((e) {
                                        final row = e.key ~/ cols;
                                        return row >= startRow && row < endRow;
                                      })
                                      .map((e) {
                                    final i = e.key;
                                    final skill = e.value;
                                    final left = (i % cols) * (cellW + spacing);
                                    final top = (i ~/ cols) * (cellH + spacing);
                                    return Positioned(
                                      key: ValueKey('search-skill-${skill.id}'),
                                      left: left, top: top,
                                      width: cellW, height: cellH,
                                      child: DragTarget<Tag>(
                                        onWillAcceptWithDetails: (_) => true,
                                        onAcceptWithDetails: (details) async {
                                          await db.setSkillTag(skill.id, details.data.id);
                                        },
                                        builder: (ctx, candidates, _) {
                                          return LongPressDraggable<Skill>(
                                            data: skill,
                                            delay: const Duration(milliseconds: 400),
                                            feedback: Builder(builder: (ctx) {
                                              final w = (MediaQuery.of(ctx).size.width - 24 - 12) / 3;
                                              return Material(
                                                type: MaterialType.transparency,
                                                child: SizedBox(width: w, height: 135,
                                                  child: Opacity(opacity: 0.88, child: SkillCard(skill: skill, tag: db.getSkillTag(skill.id)))),
                                              );
                                            }),
                                            childWhenDragging: const SizedBox.expand(),
                                            child: GestureDetector(
                                              behavior: HitTestBehavior.translucent,
                                              onTap: () => _openEditSkill(skill),
                                              child: const SizedBox.expand(),
                                            ),
                                          );
                                        },
                                      ),
                                    );
                                  }),
                                ],
                              ),
                            );
                          }),
                        ],
                      ],
                    );
                  }),
                ] else ...[
                // ── Shift section header (hidden when 0 shifts) ──────────
                if (_shifts.isNotEmpty)
                  _sectionHeader('Shift mappák (${_shifts.length})'),

                // ── Shift folders — split closed/open ─────────────────────
                Builder(builder: (ctx) {
                  final closedShifts = _shifts.where((s) => _collapsedShifts.contains(s.id)).toList();
                  final openShifts = _shifts.where((s) => !_collapsedShifts.contains(s.id)).toList();
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Closed shifts first (cards) — 3-column grid
                      if (closedShifts.isNotEmpty) ...[
                        Container(
                          key: _closedShiftGridKey,
                          child: ValueListenableBuilder<_RoleSectionDragState>(
                            valueListenable: _dragNotifier,
                            builder: (ctx, ds, _) => LayoutBuilder(
                              builder: (ctx2, box) {
                                const cols = 3;
                                const spacing = 6.0;
                                final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                                final cellH = cellW * 128 / 90;
                                final displayed = _buildDisplayedClosedShifts(closedShifts);
                                final rowCount = (displayed.length / cols).ceil();
                                final totalH = rowCount > 0 ? rowCount * (cellH + spacing) - spacing : 0.0;
                                return SizedBox(
                                  height: totalH,
                                  child: Stack(
                                    children: displayed.asMap().entries.map((e) {
                                      final i = e.key;
                                      final shift = e.value;
                                      final isDragging = _draggingShift?.id == shift.id;
                                      final left = (i % cols) * (cellW + spacing);
                                      final top = (i ~/ cols) * (cellH + spacing);
                                      return AnimatedPositioned(
                                        key: ValueKey('cs-${shift.id}'),
                                        duration: const Duration(milliseconds: 200),
                                        curve: Curves.easeOut,
                                        left: left, top: top,
                                        width: cellW, height: cellH,
                                        child: _CollapsedShiftCard(
                                          key: ValueKey('shift-card-${shift.id}'),
                                          shift: shift,
                                          shiftSkills: db.getShiftSkills(shift.id),
                                          shiftRoles: _getShiftRoles(shift.id),
                                          containerKey: _getShiftFolderBoxKey(shift.id),
                                          hovering: !isDragging && ds.hoveredMergeShiftId == shift.id,
                                          onExpand: () { setState(() => _collapsedShifts.remove(shift.id)); _persistCollapsedState(); },
                                          onDragStarted: () => _onClosedShiftDragStarted(shift),
                                          onDragEnd: (d) => _onClosedShiftDragEnd(d, shift),
                                          onSkillDrop: (skill) {
                                            _skillDragAccepted = true;
                                            _onSkillToShift(skill, shift.id);
                                          },
                                          onRoleDrop: (role) => _onRoleToShift(role, shift.id),
                                        ),
                                      );
                                    }).toList(),
                                  ),
                                );
                              },
                            ),
                          ),
                        ),
                      ],
                      // Open shifts last (boxes) — maintain their order
                      if (openShifts.isNotEmpty) ...[
                        if (closedShifts.isNotEmpty) const SizedBox(height: 12),
                        ReorderableListView(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          buildDefaultDragHandles: false,
                          proxyDecorator: (child, index, animation) => Material(
                            type: MaterialType.transparency,
                            child: child,
                          ),
                          padding: EdgeInsets.zero,
                          onReorder: (oldIdx, newIdx) {
                            if (newIdx > oldIdx) newIdx--;
                            if (oldIdx == newIdx) return;
                            DebugConsole.log('OPEN-SHIFT REORDER  "${openShifts[oldIdx].name}"  $oldIdx→$newIdx');
                            setState(() {
                              final reordered = List<ShiftGroup>.from(openShifts);
                              final item = reordered.removeAt(oldIdx);
                              reordered.insert(newIdx, item);
                              int oi = 0;
                              _shifts = _shifts.map((s) {
                                if (_collapsedShifts.contains(s.id)) return s;
                                return reordered[oi++];
                              }).toList();
                            });
                            AppDatabase.instance.persistShiftOrder(_shifts.toList());
                          },
                          children: openShifts.map((shift) {
                            final index = openShifts.indexOf(shift);
                            final shiftSkills = _buildDisplayedShiftSkills(shift.id);
                            final shiftRoles = _getShiftRoles(shift.id);
                            final roleSkillsMap = Map.fromEntries(
                              shiftRoles.map((r) => MapEntry(r.id, _buildDisplayedRoleMembers(r.id))));
                            return _ShiftBigBox(
                              key: ValueKey('shift-box-${shift.id}'),
                              shift: shift,
                              containerKey: _getShiftFolderBoxKey(shift.id),
                              shiftGridKey: _getShiftGridKey(shift.id),
                              cellKeyProvider: _getShiftCellKey,
                              memberWidgetKeyProvider: _getShiftMemberWidgetKey,
                              roleGridKeyProvider: _getRoleGridKey,
                              roleFolderBoxKeyProvider: _getRoleFolderBoxKey,
                              roleCellKeyProvider: _getRoleCellKey,
                              roleMemberWidgetKeyProvider: _getRoleMemberWidgetKey,
                              skills: shiftSkills,
                              roleGroups: shiftRoles,
                              roleSkillsMap: roleSkillsMap,
                              shiftCollapsedRoles: _shiftCollapsedRoles,
                              listIndex: index,
                              onCollapse: () {
                                setState(() {
                                  _collapsedShifts.add(shift.id);
                                  final si = _shifts.indexOf(shift);
                                  if (si >= 0 && si < _shifts.length - 1) {
                                    _shifts.removeAt(si);
                                    _shifts.add(shift);
                                  }
                                  AppDatabase.instance.persistShiftOrder(_shifts.toList());
                                });
                                _persistCollapsedState();
                              },
                              onEdit: () => _editShift(shift),
                              onDelete: () => _deleteShift(shift),
                              onSkillDrop: (skill) => _onSkillToShift(skill, shift.id),
                              onRoleDrop: (role) => _onRoleToShift(role, shift.id),
                              onSkillDropOnRole: (skill, roleId) => _onSkillDrop(skill, roleId),
                              onCollapseRole: (roleId) { setState(() => _shiftCollapsedRoles.add(roleId)); _persistCollapsedState(); },
                              onExpandRole: (roleId) { setState(() => _shiftCollapsedRoles.remove(roleId)); _persistCollapsedState(); },
                              onEditRole: (role) => _editRole(role),
                              onDeleteRole: (role) => _deleteRole(role),
                              onEditSkill: _openEditSkill,
                              onSkillReorderInShift: (oldIdx, newIdx) => _onSkillReorderInShift(shift.id, _getShiftLooseSkills(shift.id), oldIdx, newIdx),
                              onSkillDragAccepted: () { _skillDragAccepted = true; },
                              onSkillDragStarted: (sk) {
                                final rid = _skillRoleMap[sk.id];
                                DebugConsole.log('⚡ SHIFT-BOX onSkillDragStarted "${sk.name}" rid=$rid shift=${shift.id}');
                                if (rid != null) {
                                  _onRoleSkillDragStarted(sk, rid);
                                } else {
                                  _onShiftLooseSkillDragStarted(sk, shift.id);
                                }
                              },
                              onSkillDragEnd: (d, sk) {
                                // Use _draggingFromRoleId (set at drag start) — _skillRoleMap might have changed during drag
                                final rid = _draggingFromRoleId;
                                DebugConsole.log('⚡ SHIFT-BOX onSkillDragEnd "${sk.name}" _draggingFromRoleId=$rid _skillRoleMap[sk]=${_skillRoleMap[sk.id]} shift=${shift.id}');
                                if (rid != null) {
                                  _onRoleSkillDragEnd(d, sk, rid);
                                } else if (_draggingFromShiftId != null) {
                                  _onShiftLooseSkillDragEnd(d, sk, _draggingFromShiftId!);
                                } else {
                                  DebugConsole.log('  ⚠ NEITHER role nor shift drag — fallback to shift');
                                  _onShiftLooseSkillDragEnd(d, sk, shift.id);
                                }
                              },
                              offstageSkill: (_draggingFromShiftId == shift.id && _shiftSkillInsertSlot < 0) ? _draggingSkill : null,
                              hoveredSkillId: _draggingFromShiftId == shift.id ? _hoveredShiftSkill?.id : null,
                              draggingSkillId: _draggingSkill?.id,
                              isDraggingFromRole: _draggingFromRoleId != null,
                              pointerHighlight: _hoveredShiftId == shift.id,
                              offstageRoleSkill: (_draggingFromRoleId != null
                                  && _roleShiftMap[_draggingFromRoleId] == shift.id
                                  && _hoveredRoleId != _draggingFromRoleId)
                                  ? _draggingSkill : null,
                              offstageRoleSkillDragStarted: (s) => _onRoleSkillDragStarted(s, _draggingFromRoleId!),
                              offstageRoleSkillDragEnd: (d, s) => _onRoleSkillDragEnd(d, s, _draggingFromRoleId!),
                            );
                          }).toList(),
                        ),
                      ],
                    ],
                  );
                }),

                // ── Role section — closed grid + open list ────────────────
                Builder(builder: (ctx) {
                  final freeRoles = _roles.where((r) => db.getRoleShift(r.id) == null).toList();
                  if (freeRoles.isEmpty) return const SizedBox.shrink();
                  final closedRoles = freeRoles.where((r) => _collapsedRoles.contains(r.id)).toList();
                  final openRoles = freeRoles.where((r) => !_collapsedRoles.contains(r.id)).toList();
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _sectionHeader('Role mappák (${freeRoles.length})'),
                      // Closed roles — AnimatedPositioned 3-column grid
                      if (closedRoles.isNotEmpty) ...[
                        Container(
                          key: _closedRoleGridKey,
                          child: ValueListenableBuilder<_RoleSectionDragState>(
                            valueListenable: _dragNotifier,
                            builder: (ctx, ds, _) => LayoutBuilder(
                              builder: (ctx2, box) {
                                const cols = 3;
                                const spacing = 6.0;
                                final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                                final cellH = cellW * 128 / 90;
                                final displayed = _buildDisplayedClosedRoles(closedRoles);
                                final rowCount = (displayed.length / cols).ceil();
                                final totalH = rowCount > 0 ? rowCount * (cellH + spacing) - spacing : 0.0;
                                return SizedBox(
                                  height: totalH,
                                  child: Stack(
                                    children: displayed.asMap().entries.map((e) {
                                      final i = e.key;
                                      final role = e.value;
                                      final isDragging = _draggingRole?.id == role.id;
                                      final left = (i % cols) * (cellW + spacing);
                                      final top = (i ~/ cols) * (cellH + spacing);
                                      return AnimatedPositioned(
                                        key: ValueKey('cr-${role.id}'),
                                        duration: const Duration(milliseconds: 200),
                                        curve: Curves.easeOut,
                                        left: left, top: top,
                                        width: cellW, height: cellH,
                                        child: _CollapsedRoleCard(
                                          key: ValueKey('role-card-${role.id}'),
                                          role: role,
                                          members: _getRoleSkills(role.id),
                                          containerKey: _getRoleFolderBoxKey(role.id),
                                          hovering: !isDragging && ds.hoveredMergeRoleId == role.id,
                                          onExpand: () { setState(() => _collapsedRoles.remove(role.id)); _persistCollapsedState(); },
                                          onDragStarted: () => _onClosedRoleDragStarted(role),
                                          onDragEnd: (d) => _onClosedRoleDragEnd(d, role),
                                          onSkillDrop: (skill) {
                                            DebugConsole.log('⚡ COLLAPSED-ROLE-DT ACCEPT "${skill.name}" → role ${role.id}  (accepted=true)');
                                            _skillDragAccepted = true;
                                            _onSkillDrop(skill, role.id);
                                          },
                                        ),
                                      );
                                    }).toList(),
                                  ),
                                );
                              },
                            ),
                          ),
                        ),
                        if (openRoles.isNotEmpty) const SizedBox(height: 12),
                      ],
                      // Offstage: keep LongPressDraggable alive when skill leaves its source role
                      if (_draggingFromRoleId != null &&
                          _draggingSkill != null &&
                          _hoveredRoleId != _draggingFromRoleId)
                        Offstage(
                          offstage: true,
                          child: _DraggableSkillCell(
                            key: _getRoleMemberWidgetKey(_draggingSkill!.id),
                            skill: _draggingSkill!,
                            cellKey: _getRoleCellKey(_draggingSkill!.id),
                            onEditSkill: _openEditSkill,
                            onDragStarted: () => _onRoleSkillDragStarted(_draggingSkill!, _draggingFromRoleId!),
                            onDragEnd: (d) => _onRoleSkillDragEnd(d, _draggingSkill!, _draggingFromRoleId!),
                          ),
                        ),
                      // Open roles — full-width list
                      if (openRoles.isNotEmpty)
                        ReorderableListView(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          buildDefaultDragHandles: false,
                          proxyDecorator: (child, index, animation) => Material(
                            type: MaterialType.transparency,
                            child: child,
                          ),
                          padding: EdgeInsets.zero,
                          onReorder: (oldIdx, newIdx) {
                            if (newIdx > oldIdx) newIdx--;
                            final r = openRoles[oldIdx];
                            DebugConsole.log('OPEN-ROLE REORDER  "${r.name}"  $oldIdx→$newIdx');
                            setState(() {
                              final mi = _roles.indexOf(r);
                              _roles.removeAt(mi);
                              final target = openRoles[newIdx < openRoles.length ? newIdx : openRoles.length - 1];
                              final ti = _roles.indexOf(target);
                              _roles.insert(ti, r);
                            });
                            DebugConsole.log('OPEN-ROLE REORDER  new order: ${_roles.map((r) => r.name).join(", ")}');
                            AppDatabase.instance.persistRoleOrder(_roles.toList());
                          },
                          children: openRoles.map((role) {
                            final index = openRoles.indexOf(role);
                            final members = _buildDisplayedRoleMembers(role.id);
                            // Padding outside DragTarget — identical to _TeamBigBox pattern:
                            // dropping in the padding gap between boxes does NOT trigger the DragTarget.
                            return Padding(
                              key: ValueKey('role-box-${role.id}'),
                              padding: const EdgeInsets.only(bottom: 12),
                              child: DragTarget<Skill>(
                                onWillAcceptWithDetails: (d) {
                                  final mapped = _skillRoleMap[d.data.id];
                                  final result = mapped != role.id;
                                  DebugConsole.log('ROLE-DT onWillAccept "${d.data.name}" mapped=$mapped role=${role.id} → $result');
                                  return result;
                                },
                                onAcceptWithDetails: (d) {
                                  DebugConsole.log('⚡ ROLE-DT ACCEPT "${d.data.name}" → role ${role.id}  (accepted=true)');
                                  _skillDragAccepted = true;
                                  _onSkillDrop(d.data, role.id);
                                },
                                builder: (_, sc, __) {
                                  return _RoleBigBox(
                                    key: ValueKey('role-box-inner-${role.id}'),
                                    role: role,
                                    members: members,
                                    listIndex: index,
                                    hovering: sc.isNotEmpty || (_hoveredRoleId == role.id && _draggingFromRoleId != role.id),
                                    containerKey: _getRoleFolderBoxKey(role.id),
                                    gridKey: _getRoleGridKey(role.id),
                                    cellKeyProvider: _getRoleCellKey,
                                    memberWidgetKeyProvider: _getRoleMemberWidgetKey,
                                    onCollapse: () {
                                      setState(() {
                                        _collapsedRoles.add(role.id);
                                        // Move to end of _roles so collapsed card appears last
                                        final ri = _roles.indexOf(role);
                                        if (ri >= 0) {
                                          _roles.removeAt(ri);
                                          _roles.add(role);
                                        }
                                        AppDatabase.instance.persistRoleOrder(_roles.toList());
                                      });
                                      _persistCollapsedState();
                                    },
                                    onEditRole: () => _editRole(role),
                                    onDeleteRole: () => _deleteRole(role),
                                    onEditSkill: _openEditSkill,
                                    onSkillDragStarted: (s) => _onRoleSkillDragStarted(s, role.id),
                                    onSkillDragEnd: (d, sk) => _onRoleSkillDragEnd(d, sk, role.id),
                                  );
                                },
                              ),
                            );
                          }).toList(),
                        ),
                    ],
                  );
                }),

                // ── Skills section ────────────────────────────────────────────
                _sectionHeader('Skillek (${_skills.length})'),
                if (noRole.isNotEmpty)
                  // AnimatedPositioned-based grid: each card slides to its new
                  // position as the gap moves → cascade reorder animation.
                  // ValueListenableBuilder: gap/hover updates rebuild ONLY this
                  // Stack, not the root widget.
                  Container(
                    key: _noRoleGridKey,
                    child: ValueListenableBuilder<_RoleSectionDragState>(
                      valueListenable: _dragNotifier,
                      builder: (ctx, ds, _) => LayoutBuilder(
                        builder: (ctx2, box) {
                          // Respect tag filter when not dragging; show all during drag
                          final base = (_draggingSkill != null || _activeTagIds.isEmpty)
                              ? List<Skill>.from(noRole)
                              : noRole.where((s) {
                                  final tid = AppDatabase.instance.getSkillTagId(s.id);
                                  return tid != null && _activeTagIds.contains(tid);
                                }).toList();
                          final displayed = _buildDisplayedNoRole(base);
                          const cols = 3;
                          const spacing = 6.0;
                          const cellH = 135.0;
                          final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                          final rowCount = (displayed.length / cols).ceil();
                          final totalH = rowCount > 0
                              ? rowCount * (cellH + spacing) - spacing
                              : 0.0;
                          // Viewport culling: compute visible rect in grid-local coords
                          final db = AppDatabase.instance;
                          Rect? visibleRect;
                          final gridBox = _noRoleGridKey.currentContext?.findRenderObject() as RenderBox?;
                          if (gridBox != null && gridBox.attached) {
                            final gridGlobal = gridBox.localToGlobal(Offset.zero);
                            final screenH = MediaQuery.of(ctx2).size.height;
                            // Visible region in grid-local Y
                            final visTop = -gridGlobal.dy;
                            final visBottom = screenH - gridGlobal.dy;
                            visibleRect = Rect.fromLTRB(0, visTop - cellH, box.maxWidth, visBottom + cellH);
                          }

                          final (startRow, endRow) = SkillGridPainter.visibleRowRange(
                            visibleRect, rowCount, cellH, spacing);

                          // Build card data for painter (all cards — painter does its own culling)
                          final cardData = displayed.map((s) {
                            final grad = getSkillAvatarGradient(s.colorSlot);
                            final tag = db.getSkillTag(s.id);
                            return SkillCardData(
                              id: s.id,
                              name: s.name,
                              timeRange: '${s.startTime}–${s.endTime}',
                              gradA: grad[0],
                              gradB: grad[1],
                              iconData: getIconData(s.iconSlot),
                              tagGradient: tag != null ? getTagGradient(tag.colorSlot) : null,
                            );
                          }).toList();

                          return SizedBox(
                            height: totalH,
                            child: Stack(
                              children: [
                                // Layer 1: Single CustomPaint — lazy: only paints visible rows
                                Positioned.fill(
                                  child: RepaintBoundary(
                                    child: CustomPaint(
                                      painter: SkillGridPainter(
                                        cards: cardData,
                                        columns: cols,
                                        cellWidth: cellW,
                                        cellHeight: cellH,
                                        spacing: spacing,
                                        draggedId: _draggingSkill?.id,
                                        hoveredId: ds.hoveredNoRoleSkillId,
                                        visibleRect: visibleRect,
                                      ),
                                    ),
                                  ),
                                ),
                                // Layer 2: Thin drag overlays
                                ...displayed.asMap().entries.map((e) {
                                  final i = e.key;
                                  final skill = e.value;
                                  final isDragging = _draggingSkill?.id == skill.id;
                                  final left = (i % cols) * (cellW + spacing);
                                  final top = (i ~/ cols) * (cellH + spacing);

                                  if (isDragging && (_draggingFromRoleId != null || _draggingFromShiftId != null)) {
                                    return AnimatedPositioned(
                                      key: ValueKey('nr-${skill.id}'),
                                      duration: const Duration(milliseconds: 200),
                                      curve: Curves.easeOut,
                                      left: left, top: top,
                                      width: cellW, height: cellH,
                                      child: const SizedBox(),
                                    );
                                  }
                                  return AnimatedPositioned(
                                    key: ValueKey('nr-${skill.id}'),
                                    duration: const Duration(milliseconds: 200),
                                    curve: Curves.easeOut,
                                    left: left, top: top,
                                    width: cellW, height: cellH,
                                    child: DragTarget<Tag>(
                                      onWillAcceptWithDetails: (_) => true,
                                      onAcceptWithDetails: (details) async {
                                        await db.setSkillTag(skill.id, details.data.id);
                                      },
                                      builder: (ctx, candidates, _) {
                                        return LongPressDraggable<Skill>(
                                          data: skill,
                                          delay: const Duration(milliseconds: 400),
                                          onDragStarted: () => _onNoRoleSkillDragStarted(skill),
                                          onDragEnd: (d) => _onNoRoleSkillDragEnd(d, skill),
                                          feedback: Builder(builder: (ctx) {
                                            final w = (MediaQuery.of(ctx).size.width - 24 - 12) / 3;
                                            return Material(
                                              type: MaterialType.transparency,
                                              child: SizedBox(width: w, height: 135,
                                                child: Opacity(opacity: 0.88, child: SkillCard(skill: skill, tag: db.getSkillTag(skill.id)))),
                                            );
                                          }),
                                          childWhenDragging: const SizedBox.expand(),
                                          child: GestureDetector(
                                            behavior: HitTestBehavior.translucent,
                                            onTap: () => _openEditSkill(skill),
                                            child: const SizedBox.expand(),
                                          ),
                                        );
                                      },
                                    ),
                                  );
                                }),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
                  )
                else if (_skills.isNotEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 12),
                    child: Center(child: Text('Minden skill mappában van',
                        style: TextStyle(fontSize: 12, color: AppColors.textSecondary))),
                  ),

                if (_skills.isEmpty && _shifts.isEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 60),
                    child: Center(child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.account_tree_outlined, size: 40, color: AppColors.textSecondary.withOpacity(0.4)),
                        const SizedBox(height: 12),
                        const Text(
                          'Hozz létre skilleket és rendezd\nőket role mappákba, majd\nshift csoportokba',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: AppColors.textSecondary, fontSize: 13, height: 1.5),
                        ),
                      ],
                    )),
                  ),
                ], // end else (no search)
              ],
            ),   // closes ListView
            );   // closes Listener
          },
        ),

        // Auto-scroll zones for drag-n-drop
        Positioned(
          top: 0, left: 0, right: 0,
          child: AutoScrollZone(scrollController: _scrollController, scrollUp: true),
        ),
        Positioned(
          bottom: 0, left: 0, right: 0,
          child: AutoScrollZone(scrollController: _scrollController, scrollUp: false, height: 100),
        ),

        // Top fade — veil from body top, search row renders above it
        Positioned(
          top: -1, left: 0, right: 0,
          child: IgnorePointer(
            child: Container(
              height: 72,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xFFF5F5F5), Color(0x00F5F5F5)],
                ),
              ),
            ),
          ),
        ),

        // Bottom fade — veil above FAB area
        Positioned(
          bottom: 0, left: 0, right: 0,
          child: IgnorePointer(
            child: Container(
              height: 90,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.bottomCenter,
                  end: Alignment.topCenter,
                  colors: [Color(0xFFF5F5F5), Color(0x00F5F5F5)],
                ),
              ),
            ),
          ),
        ),

        // Floating search row
        Positioned(
          top: 13, left: 12, right: 12,
          child: _buildSearchRow(),
        ),

        // Backdrop for tag sheet — BEFORE sheet so sheet is on top
        if (_tagSheetOpen)
          Positioned.fill(
            child: GestureDetector(
              behavior: HitTestBehavior.translucent,
              onTap: _closeTagSheet,
              child: const SizedBox.expand(),
            ),
          ),

        // Tag filter bottom sheet
        AnimatedPositioned(
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeInOut,
          left: 0, right: 0,
          bottom: _tagSheetOpen ? 0 : -_tagSheetHeight,
          height: _tagSheetHeight,
          child: Container(
            decoration: const BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
              boxShadow: [BoxShadow(color: Color(0x22000000), blurRadius: 12, offset: Offset(0, -3))],
            ),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
              child: Row(
                children: AppDatabase.instance.tags.map((tag) {
                  final grad = getTagGradient(tag.colorSlot);
                  final isSelected = _activeTagIds.contains(tag.id);
                  final pill = Container(
                    padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(20),
                      gradient: LinearGradient(colors: grad, begin: Alignment.topLeft, end: Alignment.bottomRight),
                      border: isSelected
                          ? Border.all(color: AppColors.primary, width: 2.5)
                          : null,
                    ),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      const Icon(Icons.local_offer, size: 11, color: Colors.white),
                      const SizedBox(width: 4),
                      Text(tag.name,
                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white)),
                    ]),
                  );
                  return Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: Draggable<Tag>(
                      data: tag,
                      feedback: Material(color: Colors.transparent,
                          child: Opacity(opacity: 0.92, child: pill)),
                      childWhenDragging: Opacity(opacity: 0.25, child: pill),
                      child: GestureDetector(
                        onTap: () => setState(() {
                          if (isSelected) _activeTagIds.remove(tag.id);
                          else _activeTagIds.add(tag.id);
                        }),
                        onLongPress: () => _showEditTagDialog(context, tag, _reload),
                        child: pill,
                      ),
                    ),
                  );
                }).toList(),
              ),
            ),
          ),
        ),

        // Tap outside to close FAB
        if (_fabExpanded)
          GestureDetector(onTap: _toggleFab, child: Container(color: Colors.transparent)),

        // Split FAB Column
        AnimatedPositioned(
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeInOut,
          right: 16,
          bottom: _tagSheetOpen ? 16 + _tagSheetHeight : 16,
          child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                // Sub: Add Tag — IgnorePointer when FAB closed so tag button isn't blocked
              IgnorePointer(
                ignoring: !_fabExpanded,
                child: AnimatedBuilder(
                  animation: _fabAnim,
                  builder: (_, child) => Opacity(
                    opacity: _fabAnim.value,
                    child: Transform.translate(offset: Offset(0, (1 - _fabAnim.value) * 35), child: child),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: _FabSubButton(
                      label: 'Új tag',
                      icon: Icons.label_outlined,
                      color: getTagColorA(6),
                      onTap: () { _toggleFab(); _showAddTagDialog(context, _reload); },
                    ),
                  ),
                ),
              ),
              // Sub: Add Shift
              IgnorePointer(
                ignoring: !_fabExpanded,
                child: AnimatedBuilder(
                  animation: _fabAnim,
                  builder: (_, child) => Opacity(
                    opacity: _fabAnim.value,
                    child: Transform.translate(offset: Offset(0, (1 - _fabAnim.value) * 20), child: child),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: _FabSubButton(
                      label: 'Shift mappa', icon: Icons.folder_outlined,
                      color: getShiftColor(0),
                      onTap: () { _toggleFab(); _showAddShiftDialog(context, _reload); },
                    ),
                  ),
                ),
              ),
              // Sub: Add Skill
              IgnorePointer(
                ignoring: !_fabExpanded,
                child: AnimatedBuilder(
                  animation: _fabAnim,
                  builder: (_, child) => Opacity(
                    opacity: _fabAnim.value,
                    child: Transform.translate(offset: Offset(0, (1 - _fabAnim.value) * 5), child: child),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: _FabSubButton(
                      label: 'Új skill', icon: Icons.add_circle_outline,
                      color: getSkillColor(7),
                      onTap: _openAddSkill,
                    ),
                  ),
                ),
              ),
              // Main FAB (rotating gradient)
              _SplitFabMain(expanded: _fabExpanded, onTap: _toggleFab),
            ],
          ),
        ),

        // Tag filter button
        AnimatedPositioned(
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeInOut,
          right: 16,
          bottom: 78.0
              + (_tagSheetOpen ? _tagSheetHeight : 0.0)
              + (_fabExpanded ? 144.0 : 0.0),
          child: _TagFilterButton(
            isActive: _tagSheetOpen || _activeTagIds.isNotEmpty,
            onTap: () => setState(() => _tagSheetOpen = !_tagSheetOpen),
          ),
        ),
      ],
    );
  }
}

// ─── FAB sub-button ───────────────────────────────────────────────────────────
class _FabSubButton extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const _FabSubButton({required this.label, required this.icon, required this.color, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(8),
              boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 4, offset: Offset(0, 2))],
            ),
            child: Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text)),
          ),
          const SizedBox(width: 8),
          Container(
            width: 40, height: 40,
            decoration: BoxDecoration(
              shape: BoxShape.circle, color: color,
              boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 6, offset: Offset(0, 2))],
            ),
            child: Icon(icon, size: 18, color: Colors.white),
          ),
        ],
      ),
    );
  }
}

// ─── Main FAB (rotating gradient + X/+ toggle) ────────────────────────────────
class _SplitFabMain extends StatefulWidget {
  final bool expanded;
  final VoidCallback onTap;
  const _SplitFabMain({required this.expanded, required this.onTap});

  @override
  State<_SplitFabMain> createState() => _SplitFabMainState();
}

class _SplitFabMainState extends State<_SplitFabMain> with SingleTickerProviderStateMixin {
  late AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat();
  }

  @override
  void dispose() { _ctrl.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: widget.onTap,
      child: Container(
        width: 54, height: 54,
        decoration: const BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: [BoxShadow(color: Color(0x33000000), blurRadius: 8, offset: Offset(0, 3))],
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          alignment: Alignment.center,
          children: [
            AnimatedBuilder(
              animation: _ctrl,
              builder: (_, child) => Transform.rotate(
                angle: _ctrl.value * 2 * pi,
                child: Transform.scale(scale: 1.5,
                    child: Container(decoration: const BoxDecoration(
                      gradient: LinearGradient(
                        colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                        begin: Alignment.topLeft, end: Alignment.bottomRight,
                      ),
                    ))),
              ),
            ),
            AnimatedRotation(
              turns: widget.expanded ? 0.125 : 0,
              duration: const Duration(milliseconds: 250),
              child: Icon(widget.expanded ? Icons.close : Icons.add, size: 28, color: Colors.white),
            ),
          ],
        ),
      ),
    );
  }
}

// ─── Tag filter button (animated gradient when active, same as _SplitFabMain) ──
class _TagFilterButton extends StatefulWidget {
  final bool isActive;
  final VoidCallback onTap;
  const _TagFilterButton({required this.isActive, required this.onTap});

  @override
  State<_TagFilterButton> createState() => _TagFilterButtonState();
}

class _TagFilterButtonState extends State<_TagFilterButton>
    with SingleTickerProviderStateMixin {
  late AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))
      ..repeat();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: widget.onTap,
      child: Container(
        width: 40, height: 40,
        decoration: const BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: [BoxShadow(color: Color(0x33000000), blurRadius: 6, offset: Offset(0, 2))],
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          alignment: Alignment.center,
          children: [
            // Animated gradient background (always rendered, opacity controlled)
            AnimatedBuilder(
              animation: _ctrl,
              builder: (_, __) => Opacity(
                opacity: widget.isActive ? 1.0 : 0.0,
                child: Transform.rotate(
                  angle: _ctrl.value * 2 * 3.141592653589793,
                  child: Transform.scale(
                    scale: 1.5,
                    child: Container(
                      decoration: const BoxDecoration(
                        gradient: LinearGradient(
                          colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
            // Static white background (shown when inactive)
            if (!widget.isActive)
              Container(color: Colors.white),
            // Icon
            Icon(
              Icons.local_offer,
              size: 18,
              color: widget.isActive ? Colors.white : AppColors.textSecondary,
            ),
          ],
        ),
      ),
    );
  }
}
