import 'package:flutter/material.dart';

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';
import '../admin_analytics/admin_analytics_screen.dart';

class AdminAccountScreen extends StatefulWidget {
  const AdminAccountScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<AdminAccountScreen> createState() => _AdminAccountScreenState();
}

class _AdminAccountScreenState extends State<AdminAccountScreen> {
  late Future<Map<String, dynamic>> _access;
  late Future<Map<String, dynamic>> _staff;
  bool _owner = false;
  static const _permissionLabels = <String, List<String>>{
    'dashboard.read': ['لوحة المؤشرات', 'Dashboard'],
    'users.manage': ['إدارة المستخدمين', 'Users'],
    'memberships.manage': ['العضويات', 'Memberships'],
    'content.manage': ['المحتوى والوسائط', 'Content & media'],
    'moderation.manage': ['الإشراف والسلامة', 'Moderation'],
    'wallets.read': ['عرض المحافظ', 'View wallets'],
    'wallets.manage': ['إدارة المحافظ', 'Manage wallets'],
    'creators.manage': ['المبدعون والأرباح', 'Creators & earnings'],
    'marketplace.manage': ['السوق والطلبات', 'Marketplace'],
    'communities.manage': ['المجتمعات', 'Communities'],
    'settings.manage': ['إعدادات المنصة', 'Platform settings'],
    'reports.read': ['التقارير', 'Reports'],
    'audit.read': ['سجل التدقيق', 'Audit log'],
    'staff.manage': ['إدارة الموظفين', 'Staff management'],
  };

  bool get ar => widget.isArabic;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    _access = widget.api.getAdminAccessMe();
    _staff = _access.then((data) async {
      final owner = data['isOwner'] == true;
      if (mounted && _owner != owner) setState(() => _owner = owner);
      return owner ? widget.api.getAdminStaff() : <String, dynamic>{'items': <dynamic>[]};
    });
  }

  Future<void> _refresh() async {
    setState(_reload);
    await Future.wait([_access, _staff]);
  }

  Future<void> _addStaff() async {
    final email = TextEditingController();
    final selected = <String>{'dashboard.read'};
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, update) => AlertDialog(
          title: Text(ar ? 'إضافة موظف إداري' : 'Add admin staff'),
          content: SizedBox(
            width: 440,
            child: SingleChildScrollView(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                TextField(controller: email, keyboardType: TextInputType.emailAddress,
                  decoration: InputDecoration(labelText: ar ? 'بريد الموظف المسجل' : 'Registered employee email', border: const OutlineInputBorder())),
                const SizedBox(height: 12),
                Align(alignment: Alignment.centerLeft, child: Text(ar ? 'الصلاحيات الممنوحة' : 'Granted permissions', style: const TextStyle(fontWeight: FontWeight.bold))),
                ..._permissionLabels.entries.map((entry) => CheckboxListTile(
                  dense: true, contentPadding: EdgeInsets.zero,
                  value: selected.contains(entry.key),
                  title: Text(entry.value[ar ? 0 : 1]),
                  onChanged: (value) => update(() { value == true ? selected.add(entry.key) : selected.remove(entry.key); }),
                )),
              ]),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: Text(ar ? 'إلغاء' : 'Cancel')),
            FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: Text(ar ? 'منح الصلاحيات' : 'Grant access')),
          ],
        ),
      ),
    );
    if (result != true) { email.dispose(); return; }
    try {
      await widget.api.grantAdminStaff(email: email.text.trim(), permissions: selected.toList());
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ar ? 'تم منح الصلاحيات بنجاح' : 'Staff access granted')));
        await _refresh();
      }
    } on RaizaApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      email.dispose();
    }
  }

  Future<void> _editStaff(Map<String, dynamic> item) async {
    final id = item['id'].toString();
    final selected = Set<String>.from((item['permissions'] as List? ?? []).map((e) => e.toString()));
    bool active = item['active'] == true;
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, update) => AlertDialog(
          title: Text(ar ? 'تعديل صلاحيات الموظف' : 'Edit staff access'),
          content: SizedBox(
            width: 440,
            child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
              SwitchListTile(value: active, title: Text(ar ? 'تفعيل الحساب الإداري' : 'Enable admin access'),
                onChanged: (v) => update(() => active = v)),
              ..._permissionLabels.entries.map((entry) => CheckboxListTile(
                dense: true, contentPadding: EdgeInsets.zero, value: selected.contains(entry.key),
                title: Text(entry.value[ar ? 0 : 1]),
                onChanged: (v) => update(() { v == true ? selected.add(entry.key) : selected.remove(entry.key); }),
              )),
            ])),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: Text(ar ? 'إلغاء' : 'Cancel')),
            FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: Text(ar ? 'حفظ' : 'Save')),
          ],
        ),
      ),
    );
    if (result != true) return;
    try {
      await widget.api.updateAdminStaff(id, permissions: selected.toList(), active: active);
      if (mounted) { ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ar ? 'تم تحديث الصلاحيات' : 'Permissions updated'))); await _refresh(); }
    } on RaizaApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _revokeStaff(Map<String, dynamic> item) async {
    final yes = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: Text(ar ? 'إلغاء الصلاحيات الإدارية؟' : 'Revoke admin access?'),
      content: Text(ar ? 'سيعود هذا الحساب إلى حساب مستخدم عادي.' : 'This account will return to a regular user account.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(ar ? 'تراجع' : 'Cancel')),
        FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(ar ? 'إلغاء الصلاحيات' : 'Revoke')),
      ],
    ));
    if (yes != true) return;
    try {
      await widget.api.revokeAdminStaff(item['id'].toString());
      if (mounted) { ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ar ? 'أُلغيت الصلاحيات' : 'Access revoked'))); await _refresh(); }
    } on RaizaApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: ar ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        appBar: AppBar(title: Text(ar ? 'الحساب الإداري' : 'Admin account'),
          actions: [IconButton(onPressed: _refresh, icon: const Icon(Icons.refresh_rounded))]),
        body: RefreshIndicator(
          onRefresh: _refresh,
          child: ListView(padding: const EdgeInsets.all(14), children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: [Color(0xff32134f), Color(0xff170b2b), Color(0xff4b2b18)]),
                border: Border.all(color: RaizaColors.gold.withValues(alpha: .35)),
              ),
              child: Row(children: [
                const Icon(Icons.admin_panel_settings_rounded, size: 42, color: RaizaColors.gold),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(ar ? 'مركز إدارة RAIZA PRO' : 'RAIZA PRO Control Center', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17)),
                  const SizedBox(height: 4),
                  Text(ar ? 'إدارة المنصة والموظفين والصلاحيات' : 'Manage the platform, staff and permissions', style: const TextStyle(color: Colors.white70)),
                ])),
              ]),
            ),
            const SizedBox(height: 14),
            FutureBuilder<Map<String, dynamic>>(
              future: _access,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: Padding(padding: EdgeInsets.all(20), child: CircularProgressIndicator()));
                if (snapshot.hasError) return _errorCard(snapshot.error.toString());
                final data = snapshot.data ?? {};
                final owner = data['isOwner'] == true;
                final permissions = (data['permissions'] as List? ?? []).map((e) => e.toString()).toSet();
                return Card(color: RaizaColors.surface, child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    const Icon(Icons.verified_user_rounded, color: RaizaColors.gold),
                    const SizedBox(width: 8),
                    Expanded(child: Text(owner ? (ar ? 'الحساب الرئيسي — جميع الصلاحيات' : 'Primary owner — full access') : (ar ? 'حساب إداري للموظف' : 'Staff administrator'), style: const TextStyle(fontWeight: FontWeight.w800))),
                  ]),
                  const SizedBox(height: 10),
                  Text(ar ? 'صلاحيات حسابك' : 'Your permissions', style: const TextStyle(color: RaizaColors.cyan, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                  Wrap(spacing: 6, runSpacing: 6, children: permissions.map((p) => Chip(label: Text(_permissionLabels[p]?[ar ? 0 : 1] ?? p))).toList()),
                ])));
              },
            ),
            const SizedBox(height: 10),
            ListTile(
              tileColor: RaizaColors.surface, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              leading: const Icon(Icons.analytics_outlined, color: RaizaColors.cyan),
              title: Text(ar ? 'تحليلات المنصة' : 'Platform analytics'),
              subtitle: Text(ar ? 'مؤشرات المستخدمين والمحتوى والمحافظ' : 'Users, content and wallet metrics'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => AdminAnalyticsScreen(api: widget.api, isArabic: ar))),
            ),
            const SizedBox(height: 12),
            Row(children: [
              Expanded(child: Text(ar ? 'إدارة الموظفين' : 'Staff management', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900))),
              if (_owner) FilledButton.icon(onPressed: _addStaff, icon: const Icon(Icons.person_add_alt_1), label: Text(ar ? 'إضافة' : 'Add')),
            ]),
            const SizedBox(height: 8),
            FutureBuilder<Map<String, dynamic>>(
              future: _staff,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: Padding(padding: EdgeInsets.all(20), child: CircularProgressIndicator()));
                if (snapshot.hasError) return _errorCard(snapshot.error.toString());
                final items = (snapshot.data?['items'] as List? ?? []).cast<Map>();
                if (!_owner) return Card(color: RaizaColors.surface, child: Padding(padding: const EdgeInsets.all(16), child: Text(ar ? 'إدارة الموظفين متاحة للحساب الرئيسي فقط.' : 'Staff management is reserved for the primary owner.')));
                if (items.isEmpty) return Card(color: RaizaColors.surface, child: Padding(padding: const EdgeInsets.all(18), child: Text(ar ? 'لا توجد حسابات موظفين حتى الآن. يمكنك إضافة موظف لديه حساب مسجل ومفعّل.' : 'No staff accounts yet. Add a registered, active account.')));
                return Column(children: items.map((raw) {
                  final item = Map<String, dynamic>.from(raw);
                  final user = Map<String, dynamic>.from(item['user'] as Map? ?? {});
                  final active = item['active'] == true;
                  final permissions = (item['permissions'] as List? ?? []).length;
                  return Card(color: RaizaColors.surface, child: ListTile(
                    leading: CircleAvatar(backgroundColor: active ? RaizaColors.cyan.withValues(alpha: .15) : Colors.white10,
                      child: Icon(Icons.badge_outlined, color: active ? RaizaColors.cyan : Colors.white54)),
                    title: Text((user['displayName'] ?? user['username'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.bold)),
                    subtitle: Text('${user['email'] ?? ''}\n${active ? (ar ? 'مفعّل' : 'Active') : (ar ? 'معطّل' : 'Disabled')} • $permissions ${ar ? 'صلاحيات' : 'permissions'}'),
                    isThreeLine: true,
                    trailing: PopupMenuButton<String>(
                      onSelected: (value) => value == 'edit' ? _editStaff(item) : _revokeStaff(item),
                      itemBuilder: (_) => [
                        PopupMenuItem(value: 'edit', child: Text(ar ? 'تعديل الصلاحيات' : 'Edit permissions')),
                        PopupMenuItem(value: 'revoke', child: Text(ar ? 'إلغاء الوصول الإداري' : 'Revoke admin access')),
                      ],
                    ),
                  ));
                }).toList());
              },
            ),
            const SizedBox(height: 24),
            Text(ar ? 'تُسجّل عمليات منح الصلاحيات وتعديلها وإلغائها في سجل التدقيق على الخادم.' : 'Staff access grants, changes and revocations are recorded in the server audit log.',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(color: Colors.white60)),
          ]),
        ),
      ),
    );
  }

  Widget _errorCard(String message) => Card(color: RaizaColors.surface, child: Padding(
    padding: const EdgeInsets.all(14),
    child: Text(message, style: const TextStyle(color: Colors.redAccent)),
  ));
}
