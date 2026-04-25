import '../database/app_database.dart';
import '../models/tag.dart';

/// Central tag logic. All tag-related business rules live here.
/// UI components must never compute tag state themselves.
class TagManager {
  TagManager._();

  /// Returns true if the skill's tag should be considered active.
  ///
  /// Tags are always active — inside Roles, standalone, everywhere.
  static bool isTagActive(String skillId) {
    return true;
  }

  /// Returns the Tag assigned to the given skill, or null if none.
  static Tag? getSkillTag(String skillId) =>
      AppDatabase.instance.getSkillTag(skillId);

  /// Returns the tag ID assigned to the given skill, or null.
  static String? getSkillTagId(String skillId) =>
      AppDatabase.instance.getSkillTagId(skillId);

  /// Returns all skills that have the given tag assigned.
  static List<String> getActiveSkillIdsForTag(String tagId) {
    final db = AppDatabase.instance;
    return db.getTagSkills(tagId).map((s) => s.id).toList();
  }
}
