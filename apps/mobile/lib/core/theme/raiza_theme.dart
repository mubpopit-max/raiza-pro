// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';

/// RAIZA PRO dark navy, electric blue, purple and cyan visual system.
abstract final class RaizaColors {
  static const navy = Color(0xFF0A0615);
  static const surface = Color(0xFF160D27);
  static const surfaceRaised = Color(0xFF24133D);
  static const electricBlue = Color(0xFF477BFF);
  static const purple = Color(0xFF792BDB);
  static const cyan = Color(0xFF28D7E8);
  static const gold = Color(0xFFFFC94A);
  static const goldSoft = Color(0xFFFFE3A0);
  static const textPrimary = Color(0xFFFFFBFF);
  static const textSecondary = Color(0xFFB9ACC9);
  static const border = Color(0xFF493064);
}

abstract final class RaizaTheme {
  static ThemeData dark() {
    const scheme = ColorScheme(
      brightness: Brightness.dark,
      primary: RaizaColors.electricBlue,
      onPrimary: RaizaColors.navy,
      secondary: RaizaColors.purple,
      onSecondary: Colors.white,
      error: Color(0xFFFF647C),
      onError: Colors.white,
      surface: RaizaColors.surface,
      onSurface: RaizaColors.textPrimary,
      primaryContainer: RaizaColors.surfaceRaised,
      onPrimaryContainer: RaizaColors.goldSoft,
      secondaryContainer: Color(0xFF321650),
      onSecondaryContainer: Colors.white,
      tertiary: RaizaColors.cyan,
      onTertiary: RaizaColors.navy,
      surfaceContainerHighest: RaizaColors.surfaceRaised,
      onSurfaceVariant: RaizaColors.textSecondary,
      outline: RaizaColors.border,
      outlineVariant: Color(0xFF352447),
      shadow: Colors.black,
      scrim: Colors.black,
      inverseSurface: RaizaColors.goldSoft,
      onInverseSurface: RaizaColors.navy,
      inversePrimary: RaizaColors.purple,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: RaizaColors.navy,
      colorScheme: scheme,
      primaryColor: RaizaColors.electricBlue,
      cardColor: RaizaColors.surface,
      dividerColor: RaizaColors.border,
      appBarTheme: const AppBarTheme(
        backgroundColor: RaizaColors.navy,
        foregroundColor: RaizaColors.textPrimary,
        centerTitle: false,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        titleTextStyle: TextStyle(
          color: RaizaColors.textPrimary,
          fontSize: 19,
          fontWeight: FontWeight.w900,
          letterSpacing: 0.5,
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: RaizaColors.surface,
        indicatorColor: RaizaColors.electricBlue.withValues(alpha: 0.28),
        elevation: 12,
        labelTextStyle: const WidgetStatePropertyAll(
          TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
        ),
        iconTheme: WidgetStateProperty.resolveWith((states) =>
          IconThemeData(color: states.contains(WidgetState.selected)
            ? RaizaColors.cyan : RaizaColors.textSecondary)),
      ),
      listTileTheme: const ListTileThemeData(
        iconColor: RaizaColors.cyan,
        textColor: RaizaColors.textPrimary,
        contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 3),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(16)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: RaizaColors.surfaceRaised,
        labelStyle: const TextStyle(color: RaizaColors.textSecondary),
        hintStyle: const TextStyle(color: RaizaColors.textSecondary),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(15),
          borderSide: const BorderSide(color: RaizaColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(15),
          borderSide: const BorderSide(color: RaizaColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(15),
          borderSide: const BorderSide(color: RaizaColors.electricBlue, width: 1.5),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: RaizaColors.electricBlue,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 48),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(15)),
          textStyle: const TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: RaizaColors.cyan,
          side: const BorderSide(color: RaizaColors.border),
          minimumSize: const Size(0, 46),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(15)),
        ),
      ),
      textTheme: const TextTheme(
        titleLarge: TextStyle(color: RaizaColors.textPrimary, fontWeight: FontWeight.w800),
        titleMedium: TextStyle(color: RaizaColors.textPrimary, fontWeight: FontWeight.w700),
        bodyMedium: TextStyle(color: RaizaColors.textPrimary),
        bodySmall: TextStyle(color: RaizaColors.textSecondary),
      ),
    );
  }
}
