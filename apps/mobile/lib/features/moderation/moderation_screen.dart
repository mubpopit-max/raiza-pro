// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';

class ModerationScreen extends StatefulWidget {
  const ModerationScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<ModerationScreen> createState() => _ModerationScreenState();
}

class _ModerationScreenState extends State<ModerationScreen> {
  late Future<Map<String, dynamic>> _flags;
  String? _busyId;

  @override
  void initState() {
    super.initState();
    _flags = widget.api.getAutomatedModerationFlags();
  }

  Future<void> _reload() async {
    setState(() => _flags = widget.api.getAutomatedModerationFlags());
    await _flags;
  }

  Future<void> _decide(String id, String action) async {
    setState(() => _busyId = id);
    try {
      await widget.api.decideAutomatedModerationFlag(id, action);
      await _reload();
    } catch (error) {
      if (mounted) { ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString()))); }
    } finally {
      if (mounted) { setState(() => _busyId = null); }
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'مراجعة الإشارات الآلية' : 'Automated safety review'), actions: [IconButton(onPressed: _reload, icon: const Icon(Icons.refresh))]),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _flags,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
          final flags = snapshot.data?['items'] as List<dynamic>? ?? [];
          if (flags.isEmpty) return Center(child: Text(ar ? 'لا توجد إشارات مفتوحة.' : 'No open automated flags.'));
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.builder(
              padding: const EdgeInsets.all(12),
              itemCount: flags.length,
              itemBuilder: (context, index) {
                final flag = Map<String, dynamic>.from(flags[index] as Map);
                final author = Map<String, dynamic>.from(flag['author'] as Map? ?? {});
                final signals = (flag['signals'] as List<dynamic>? ?? []).join(', ');
                final id = flag['id'].toString();
                return Card(
                  color: RaizaColors.surface,
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text('${flag['targetType']} · @${author['username'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800))),
                        Text('${flag['score']}/100', style: const TextStyle(color: RaizaColors.cyan, fontWeight: FontWeight.w900)),
                      ]),
                      const SizedBox(height: 8),
                      Text(signals),
                      const SizedBox(height: 12),
                      Row(children: [
                        Expanded(child: OutlinedButton(
                          onPressed: _busyId == id ? null : () => _decide(id, 'CLEAR'),
                          child: Text(ar ? 'إزالة الإشارة' : 'Clear flag'),
                        )),
                        const SizedBox(width: 8),
                        Expanded(child: FilledButton(
                          onPressed: _busyId == id ? null : () => _decide(id, 'HIDE'),
                          child: _busyId == id ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(ar ? 'إخفاء المحتوى' : 'Hide content'),
                        )),
                      ]),
                    ]),
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
