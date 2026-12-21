// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';

/// Centralized brand tokens. Values are implementation tokens for the first
/// scaffold; exact visual values must follow the owner's approved reference.
abstract final class RaizaColors {
  static const navy = Color(0xFF080B18);
  static const surface = Color(0xFF11172A);
  static const electricBlue = Color(0xFF2864F0);
  static const purple = Color(0xFF7847E8);
  static const cyan = Color(0xFF35D5E8);
  static const textPrimary = Color(0xFFF5F7FF);
  static const textSecondary = Color(0xFFA8B1C7);
}

abstract final class RaizaTheme {
  static ThemeData dark() {
    final scheme = ColorScheme.fromSeed(
      seedColor: RaizaColors.electricBlue,
      brightness: Brightness.dark,
      surface: RaizaColors.surface,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: RaizaColors.navy,
      colorScheme: scheme.copyWith(
        primary: RaizaColors.electricBlue,
        secondary: RaizaColors.purple,
        tertiary: RaizaColors.cyan,
        surface: RaizaColors.surface,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: RaizaColors.navy,
        foregroundColor: RaizaColors.textPrimary,
        centerTitle: false,
        elevation: 0,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: RaizaColors.surface,
        indicatorColor: RaizaColors.electricBlue.withValues(alpha: 0.22),
        labelTextStyle: const WidgetStatePropertyAll(
          TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
        ),
      ),
      textTheme: const TextTheme(
        bodyMedium: TextStyle(color: RaizaColors.textPrimary),
        bodySmall: TextStyle(color: RaizaColors.textSecondary),
      ),
    );
  }
}
