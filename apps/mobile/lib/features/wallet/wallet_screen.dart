// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';

class WalletScreen extends StatefulWidget {
  const WalletScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<WalletScreen> createState() => _WalletScreenState();
}

class _WalletScreenState extends State<WalletScreen> {
  late Future<Map<String, dynamic>> _balances;
  late Future<Map<String, dynamic>> _history;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    _balances = widget.api.getWallet();
    _history = widget.api.getWalletHistory();
  }

  Future<void> _refresh() async {
    setState(_reload);
    await Future.wait([_balances, _history]);
  }

  Future<void> _transfer() async {
    final recipient = TextEditingController();
    final amount = TextEditingController();
    final ar = widget.isArabic;
    final accepted = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(ar ? 'تحويل RZC' : 'Transfer RZC'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: recipient, decoration: InputDecoration(labelText: ar ? 'اسم المستلم' : 'Recipient username')),
          TextField(controller: amount, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: ar ? 'المبلغ بوحدات RZC' : 'Amount in RZC units')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(ar ? 'إلغاء' : 'Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(ar ? 'تحويل' : 'Transfer')),
        ],
      ),
    );
    if (accepted == true) {
      try {
        await widget.api.transferRzc(recipientUsername: recipient.text.trim(), amount: amount.text.trim());
        await _refresh();
        if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ar ? 'تم تنفيذ التحويل.' : 'Transfer completed.')));
      } catch (error) {
        if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
      }
    }
    recipient.dispose();
    amount.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'المحفظة' : 'Wallet')),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          FutureBuilder<Map<String, dynamic>>(
            future: _balances,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
              if (snapshot.hasError) return Text(snapshot.error.toString());
              final accounts = snapshot.data?['accounts'] as List<dynamic>? ?? [];
              return Column(children: [
                ...accounts.map((raw) {
                  final account = Map<String, dynamic>.from(raw as Map);
                  final isRzc = account['asset'] == 'RZC';
                  return Card(
                    color: RaizaColors.surface,
                    child: ListTile(
                      leading: Icon(isRzc ? Icons.bolt : Icons.account_balance_wallet_outlined, color: RaizaColors.cyan),
                      title: Text(isRzc ? 'RZC' : 'RAIZA CASH', style: const TextStyle(fontWeight: FontWeight.w800)),
                      subtitle: Text((account['unit'] ?? '').toString()),
                      trailing: Text((account['balance'] ?? '0').toString(), style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                    ),
                  );
                }),
                const SizedBox(height: 8),
                if (accounts.any((raw) => (raw as Map)['asset'] == 'RZC'))
                  FilledButton.icon(onPressed: _transfer, icon: const Icon(Icons.send), label: Text(ar ? 'إرسال RZC' : 'Send RZC')),
              ]);
            },
          ),
          const SizedBox(height: 22),
          Text(ar ? 'سجل العمليات' : 'Transaction history', style: const TextStyle(fontWeight: FontWeight.w800, color: RaizaColors.cyan)),
          FutureBuilder<Map<String, dynamic>>(
            future: _history,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) return const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator()));
              if (snapshot.hasError) return Text(snapshot.error.toString());
              final entries = snapshot.data?['items'] as List<dynamic>? ?? [];
              if (entries.isEmpty) return Padding(padding: const EdgeInsets.symmetric(vertical: 16), child: Text(ar ? 'لا توجد عمليات بعد.' : 'No transactions yet.'));
              return Column(children: entries.map((raw) {
                final entry = Map<String, dynamic>.from(raw as Map);
                final credit = entry['direction'] == 'CREDIT';
                return ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(credit ? Icons.call_received : Icons.call_made, color: credit ? RaizaColors.cyan : RaizaColors.purple),
                  title: Text('${credit ? '+' : '−'}${entry['amount']} ${entry['asset']}'),
                  subtitle: Text((entry['type'] ?? '').toString()),
                  trailing: Text((entry['createdAt'] ?? '').toString().split('T').first, style: Theme.of(context).textTheme.bodySmall),
                );
              }).toList());
            },
          ),
          const SizedBox(height: 18),
          Text(
            ar ? 'RZC رصيد خدمات داخل المنصة وليس نقداً قابلاً للاسترداد. RAIZA CASH رصيد أرباح منفصل؛ الإيداع والسحب والتسوية غير مفعّلة قبل ربط مزودي دفع معتمدين.' : 'RZC is an in-platform utility balance, not redeemable cash. RAIZA CASH is a separate creator earnings balance; deposits, withdrawals and settlement remain disabled until approved payment providers are connected.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ]),
      ),
    );
  }
}
