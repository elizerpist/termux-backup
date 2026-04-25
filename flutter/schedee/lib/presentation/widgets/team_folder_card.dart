import 'package:flutter/material.dart';
import '../../core/models/team.dart';
import '../../core/models/worker.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/theme/app_colors.dart';

// Team folder card — matches roster TeamFolderCard design
// Compact card showing team gradient + name + member count
// Tap = cycle through member avatar pages
class TeamFolderCard extends StatefulWidget {
  final Team team;
  final List<Worker> members;
  final VoidCallback? onExpandPress; // folder icon → expand bigbox
  final bool noShadow;

  const TeamFolderCard({
    super.key,
    required this.team,
    required this.members,
    this.onExpandPress,
    this.noShadow = false,
  });

  @override
  State<TeamFolderCard> createState() => _TeamFolderCardState();
}

class _TeamFolderCardState extends State<TeamFolderCard> {
  int _page = 0;

  int get _memberPages => (widget.members.length / 2).ceil();
  int get _totalPages => widget.members.isNotEmpty ? 1 + _memberPages : 1;

  void _advance() => setState(() => _page = (_page + 1) % _totalPages);

  @override
  Widget build(BuildContext context) {
    final gradient = getTeamGradient(widget.team.colorSlot);
    return GestureDetector(
      onTap: _advance,
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(10),
          boxShadow: widget.noShadow
              ? null
              : const [
                  BoxShadow(
                    color: Color(0x14000000),
                    offset: Offset(0, 1),
                    blurRadius: 3,
                  ),
                ],
        ),
        child: Stack(
          children: [
            // Folder expand button — top left
            Positioned(
              top: 5,
              left: 5,
              child: GestureDetector(
                onTap: widget.onExpandPress,
                child: const Icon(
                  Icons.folder_outlined,
                  size: 16,
                  color: Color(0xFFBBBBBB),
                ),
              ),
            ),
            // Drag handle — top right
            Positioned(
              top: 6,
              right: 6,
              child: Column(
                children: [
                  Container(width: 14, height: 2, decoration: BoxDecoration(color: const Color(0xFFD0D0D0), borderRadius: BorderRadius.circular(1))),
                  const SizedBox(height: 2),
                  Container(width: 14, height: 2, decoration: BoxDecoration(color: const Color(0xFFD0D0D0), borderRadius: BorderRadius.circular(1))),
                  const SizedBox(height: 2),
                  Container(width: 14, height: 2, decoration: BoxDecoration(color: const Color(0xFFD0D0D0), borderRadius: BorderRadius.circular(1))),
                ],
              ),
            ),
            // Content
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 10, 10, 8),
              child: Column(
                children: [
                  // Top area: gradient square or member avatars
                  Expanded(child: _buildTop(gradient)),
                  const SizedBox(height: 4),
                  Text(
                    widget.team.name,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.text,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(
                    '${widget.members.length} fő',
                    style: const TextStyle(
                      fontSize: 10,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  if (_totalPages > 1) ...[
                    const SizedBox(height: 3),
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: 3,
                      children: List.generate(_totalPages, (i) =>
                        Container(
                          width: 4, height: 4,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: i == _page
                                ? const Color(0xFF2ECDC4)
                                : const Color(0xFFCCCCCC),
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTop(List<Color> gradient) {
    if (_page == 0 || widget.members.isEmpty) {
      return Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(8),
          gradient: LinearGradient(
            colors: gradient,
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
        ),
        child: const Center(
          child: Icon(Icons.people, size: 26, color: Colors.white),
        ),
      );
    }
    // Member avatar pages (2 per page)
    final pageMembers = widget.members.skip((_page - 1) * 2).take(2).toList();
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: pageMembers.map((w) => _MemberAvatar(worker: w)).toList(),
    );
  }
}

class _MemberAvatar extends StatelessWidget {
  final Worker worker;
  const _MemberAvatar({required this.worker});

  @override
  Widget build(BuildContext context) {
    if (worker.photoDataUrl != null) {
      return CircleAvatar(
        radius: 20,
        backgroundImage: NetworkImage(worker.photoDataUrl!),
      );
    }
    final gradient = getWorkerGradient(worker.colorSlot);
    final icon = getIconData(worker.iconSlot);
    return Container(
      width: 40,
      height: 40,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: LinearGradient(
          colors: gradient,
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: Center(child: Icon(icon, size: 18, color: Colors.white)),
    );
  }
}
