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
      appBar: AppBar(
        title: Text(ar ? 'مراجعة المحتوى' : 'Content moderation'),
        actions: [
          IconButton(tooltip: ar ? 'بلاغات المستخدمين' : 'User reports', onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => _ReportedItemsPage(api: widget.api, isArabic: ar))), icon: const Icon(Icons.flag_outlined)),
          IconButton(onPressed: _reload, icon: const Icon(Icons.refresh)),
        ],
      ),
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


class _ReportedItemsPage extends StatefulWidget {
  const _ReportedItemsPage({required this.api, required this.isArabic});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<_ReportedItemsPage> createState() => _ReportedItemsPageState();
}

class _ReportedItemsPageState extends State<_ReportedItemsPage> {
  late Future<Map<String, dynamic>> _reports;
  String? _busyId;

  @override
  void initState() {
    super.initState();
    _reports = widget.api.getModerationReports();
  }

  Future<void> _reload() async {
    setState(() => _reports = widget.api.getModerationReports());
    await _reports;
  }

  List<(String, String)> _actions(String type) {
    final common = <(String, String)>[('DISMISS_REPORT', widget.isArabic ? 'رفض البلاغ' : 'Dismiss report')];
    switch (type) {
      case 'POST':
        return [('HIDE_POST', widget.isArabic ? 'إخفاء المنشور' : 'Hide post'), ('REMOVE_POST', widget.isArabic ? 'إزالة المنشور' : 'Remove post'), ('RESTORE_POST', widget.isArabic ? 'استعادة المنشور' : 'Restore post'), ...common];
      case 'COMMENT':
        return [('HIDE_COMMENT', widget.isArabic ? 'إخفاء التعليق' : 'Hide comment'), ('REMOVE_COMMENT', widget.isArabic ? 'إزالة التعليق' : 'Remove comment'), ...common];
      case 'USER':
        return [('SUSPEND_USER', widget.isArabic ? 'تعليق الحساب' : 'Suspend account'), ...common];
      default:
        return common;
    }
  }

  Future<void> _review(Map<String, dynamic> report) async {
    final id = report['id'].toString();
    final type = report['targetType'].toString();
    final action = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            Padding(padding: const EdgeInsets.all(16), child: Text(widget.isArabic ? 'الإجراء على البلاغ' : 'Choose moderation action', style: Theme.of(context).textTheme.titleMedium)),
            for (final item in _actions(type))
              ListTile(title: Text(item.$2), onTap: () => Navigator.pop(context, item.$1)),
          ],
        ),
      ),
    );
    if (action == null || !mounted) return;
    setState(() => _busyId = id);
    try {
      if (report['reviewerId'] == null) {
        await widget.api.claimModerationReport(id);
      }
      await widget.api.decideModerationReport(id, action);
      await _reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'بلاغات المستخدمين' : 'User reports'), actions: [IconButton(onPressed: _reload, icon: const Icon(Icons.refresh))]),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _reports,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snapshot.hasError) return Center(child: Padding(padding: const EdgeInsets.all(20), child: Text(snapshot.error.toString(), textAlign: TextAlign.center)));
          final items = snapshot.data?['items'] as List<dynamic>? ?? [];
          if (items.isEmpty) return Center(child: Text(ar ? 'لا توجد بلاغات مفتوحة.' : 'No open user reports.'));
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.separated(
              padding: const EdgeInsets.all(12),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (context, index) {
                final report = Map<String, dynamic>.from(items[index] as Map);
                final reporter = Map<String, dynamic>.from(report['reporter'] as Map? ?? {});
                final id = report['id'].toString();
                return Card(
                  color: RaizaColors.surface,
                  child: ListTile(
                    title: Text('${report['targetType']} · ${report['reason']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    subtitle: Text('${ar ? 'المبلّغ' : 'Reporter'}: @${reporter['username'] ?? '—'}\\nID: ${report['targetId']}\\n${report['details'] ?? ''}'),
                    isThreeLine: true,
                    trailing: _busyId == id ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2)) : IconButton(icon: const Icon(Icons.gavel_outlined, color: RaizaColors.cyan), tooltip: ar ? 'مراجعة' : 'Review', onPressed: () => _review(report)),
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
