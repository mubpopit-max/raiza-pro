// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'core/network/raiza_api_client.dart';
import 'core/theme/raiza_theme.dart';
import 'features/shell/raiza_shell.dart';

class RaizaProApp extends StatefulWidget {
  const RaizaProApp({this.apiClient, super.key});

  final RaizaApiClient? apiClient;

  @override
  State<RaizaProApp> createState() => _RaizaProAppState();
}

class _RaizaProAppState extends State<RaizaProApp> {
  Locale _locale = const Locale('ar');

  void _setLocale(Locale locale) {
    setState(() => _locale = locale);
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'RAIZA PRO',
      debugShowCheckedModeBanner: false,
      theme: RaizaTheme.dark(),
      locale: _locale,
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: RaizaShell(
        apiClient: widget.apiClient,
        locale: _locale,
        onLocaleChanged: _setLocale,
      ),
    );
  }
}
