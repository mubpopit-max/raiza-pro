// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';

import '../../core/theme/raiza_theme.dart';

class RaizaShell extends StatefulWidget {
  const RaizaShell({
    required this.locale,
    required this.onLocaleChanged,
    super.key,
  });

  final Locale locale;
  final ValueChanged<Locale> onLocaleChanged;

  @override
  State<RaizaShell> createState() => _RaizaShellState();
}

class _RaizaShellState extends State<RaizaShell> {
  int _selectedIndex = 0;

  bool get _isArabic => widget.locale.languageCode == 'ar';

  List<String> get _labels => _isArabic
      ? const ['الرئيسية', 'استكشف', 'إنشاء', 'الرسائل', 'حسابي']
      : const ['Home', 'Discover', 'Create', 'Messages', 'Profile'];

  @override
  Widget build(BuildContext context) {
    final labels = _labels;
    final titles = _isArabic
        ? const ['رايزا برو', 'اكتشف', 'أنشئ محتواك', 'الرسائل', 'ملفك الشخصي']
        : const ['RAIZA PRO', 'Discover', 'Create', 'Messages', 'Your profile'];

    return Directionality(
      textDirection: _isArabic ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        appBar: AppBar(
          title: const Text(
            'RAIZA PRO',
            style: TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1.1),
          ),
          actions: [
            TextButton(
              onPressed: () => widget.onLocaleChanged(
                _isArabic ? const Locale('en') : const Locale('ar'),
              ),
              child: Text(_isArabic ? 'EN' : 'عربي'),
            ),
            const SizedBox(width: 8),
          ],
        ),
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  DecoratedBox(
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: const LinearGradient(
                        colors: [RaizaColors.electricBlue, RaizaColors.purple],
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: RaizaColors.electricBlue.withValues(alpha: 0.24),
                          blurRadius: 36,
                          spreadRadius: 2,
                        ),
                      ],
                    ),
                    child: const SizedBox(
                      width: 88,
                      height: 88,
                      child: Icon(
                        Icons.play_arrow_rounded,
                        size: 54,
                        color: Colors.white,
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),
                  Text(
                    titles[_selectedIndex],
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    _isArabic
                        ? 'أبعد من التواصل'
                        : 'Beyond Connection',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          color: RaizaColors.cyan,
                          letterSpacing: 0.4,
                        ),
                  ),
                  const SizedBox(height: 18),
                  Text(
                    _isArabic
                        ? 'هذه نواة التطبيق البرمجية. ستُبنى وظائف الفيديو والحسابات والتواصل على مراحل، مع الالتزام بالهوية البصرية المعتمدة.'
                        : 'This is the application foundation. Video, accounts, and social features will be implemented in stages while preserving the approved visual identity.',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          color: RaizaColors.textSecondary,
                          height: 1.6,
                        ),
                  ),
                ],
              ),
            ),
          ),
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _selectedIndex,
          onDestinationSelected: (index) {
            setState(() => _selectedIndex = index);
          },
          destinations: [
            NavigationDestination(
              icon: const Icon(Icons.home_outlined),
              selectedIcon: const Icon(Icons.home_rounded),
              label: labels[0],
            ),
            NavigationDestination(
              icon: const Icon(Icons.explore_outlined),
              selectedIcon: const Icon(Icons.explore_rounded),
              label: labels[1],
            ),
            NavigationDestination(
              icon: const Icon(Icons.add_circle_outline_rounded),
              selectedIcon: const Icon(Icons.add_circle_rounded),
              label: labels[2],
            ),
            NavigationDestination(
              icon: const Icon(Icons.chat_bubble_outline_rounded),
              selectedIcon: const Icon(Icons.chat_bubble_rounded),
              label: labels[3],
            ),
            NavigationDestination(
              icon: const Icon(Icons.person_outline_rounded),
              selectedIcon: const Icon(Icons.person_rounded),
              label: labels[4],
            ),
          ],
        ),
      ),
    );
  }
}
