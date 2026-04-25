import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';
import 'worker_manual_screen.dart';
import 'constraint_manual_screen.dart';
import 'solver_manual_screen.dart';

class ManualScreen extends StatelessWidget {
  const ManualScreen({super.key});

  static void show(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const ManualScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Kézikönyv'),
        backgroundColor: AppColors.background,
        foregroundColor: AppColors.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _ManualTile(
            icon: Icons.people_outline,
            color: const Color(0xFFFF9800),
            title: 'Munkavállalók',
            subtitle: 'Worker tulajdonságok, csapatok, kézi beosztás, drag-drop',
            onTap: () => WorkerManualScreen.show(context),
          ),
          _ManualTile(
            icon: Icons.auto_fix_high,
            color: const Color(0xFF2ECDC4),
            title: 'Constraint szabályok',
            subtitle: 'Minden szabály részletes leírása, scope-ok, anomáliák',
            onTap: () => ConstraintManualScreen.show(context),
          ),
          _ManualTile(
            icon: Icons.precision_manufacturing_outlined,
            color: const Color(0xFF6C63FF),
            title: 'Solver motor',
            subtitle: 'Heurisztika, acceptor, move típusok, forager beállítások',
            onTap: () => SolverManualScreen.show(context),
          ),
        ],
      ),
    );
  }
}

class _ManualTile extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _ManualTile({
    required this.icon,
    required this.color,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Container(
                  width: 48, height: 48,
                  decoration: BoxDecoration(
                    color: color.withOpacity(0.1),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(icon, color: color, size: 24),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.text)),
                      const SizedBox(height: 3),
                      Text(subtitle, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary, height: 1.4)),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right, color: AppColors.textSecondary),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
