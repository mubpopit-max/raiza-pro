// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';

class AdminAnalyticsScreen extends StatefulWidget {
  const AdminAnalyticsScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<AdminAnalyticsScreen> createState() => _AdminAnalyticsScreenState();
}

class _AdminAnalyticsScreenState extends State<AdminAnalyticsScreen> {
  late Future<Map<String, dynamic>> _overview;

  @override
  void initState() {
    super.initState();
    _overview = widget.api.getAdminAnalyticsOverview();
  }

  Future<void> _reload() async {
    setState(() => _overview = widget.api.getAdminAnalyticsOverview());
    await _overview;
  }

  Widget _section(String title, Map<String, dynamic> values) {
    return Card(
      color: RaizaColors.surface,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: RaizaColors.cyan)),
          const SizedBox(height: 8),
          ...values.entries.map((entry) => Padding(
            padding: const EdgeInsets.symmetric(vertical: 3),
            child: Row(children: [
              Expanded(child: Text(entry.key)),
              Text(entry.value.toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
            ]),
          )),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'تحليلات الإدارة' : 'Admin analytics'), actions: [IconButton(onPressed: _reload, icon: const Icon(Icons.refresh))]),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _overview,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
          final data = snapshot.data ?? {};
          final users = Map<String, dynamic>.from(data['users'] as Map? ?? {});
          final content = Map<String, dynamic>.from(data['content'] as Map? ?? {});
          final moderation = Map<String, dynamic>.from(data['moderation'] as Map? ?? {});
          final media = Map<String, dynamic>.from(data['media'] as Map? ?? {});
          final marketplace = Map<String, dynamic>.from(data['marketplace'] as Map? ?? {});
          final wallet = Map<String, dynamic>.from(data['walletLedgerBalances'] as Map? ?? {});
          final age = Map<String, dynamic>.from(data['ageAssurance'] as Map? ?? {});
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView(padding: const EdgeInsets.all(12), children: [
              _section(ar ? 'المستخدمون' : 'Users', users),
              _section(ar ? 'المحتوى' : 'Content', content),
              _section(ar ? 'الإشراف' : 'Moderation', moderation),
              _section(ar ? 'الوسائط' : 'Media', media),
              _section(ar ? 'السوق' : 'Marketplace', marketplace),
              _section(ar ? 'أرصدة دفتر المحفظة' : 'Wallet ledger balances', {'RZC': wallet['RZC'] ?? '0', 'RAIZA CASH': wallet['RAIZA_CASH'] ?? '0'}),
              _section(ar ? 'التحقق العمري' : 'Age assurance', age),
              Padding(
                padding: const EdgeInsets.all(8),
                child: Text((wallet['note'] ?? '').toString(), style: Theme.of(context).textTheme.bodySmall),
              ),
            ]),
          );
        },
      ),
    );
  }
}
