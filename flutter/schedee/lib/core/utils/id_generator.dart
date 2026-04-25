import 'dart:math';

String generateId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  final rand = Random.secure();
  return List.generate(20, (_) => chars[rand.nextInt(chars.length)]).join();
}
