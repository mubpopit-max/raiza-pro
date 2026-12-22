// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';

class ProfileSettingsScreen extends StatefulWidget {
  const ProfileSettingsScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<ProfileSettingsScreen> createState() => _ProfileSettingsScreenState();
}

class _ProfileSettingsScreenState extends State<ProfileSettingsScreen> {
  final _displayName = TextEditingController();
  final _bio = TextEditingController();
  String _visibility = 'PUBLIC';
  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _displayName.dispose();
    _bio.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final profile = await widget.api.getProfile();
      if (!mounted) return;
      setState(() {
        _displayName.text = (profile['displayName'] ?? '').toString();
        _bio.text = (profile['bio'] ?? '').toString();
        _visibility = (profile['visibility'] ?? 'PUBLIC').toString();
        _loading = false;
      });
    } catch (error) {
      if (mounted) setState(() { _error = error.toString(); _loading = false; });
    }
  }

  Future<void> _save() async {
    setState(() { _saving = true; _error = null; });
    try {
      await widget.api.updateProfile(displayName: _displayName.text.trim(), bio: _bio.text.trim(), visibility: _visibility);
      if (mounted) { ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(widget.isArabic ? 'تم حفظ الملف الشخصي.' : 'Profile saved.'))); }
    } catch (error) {
      if (mounted) { setState(() => _error = error.toString()); }
    } finally {
      if (mounted) { setState(() => _saving = false); }
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'تعديل الملف الشخصي' : 'Edit profile')),
      body: _loading ? const Center(child: CircularProgressIndicator()) : ListView(padding: const EdgeInsets.all(20), children: [
        TextField(controller: _displayName, maxLength: 80, decoration: InputDecoration(labelText: ar ? 'الاسم المعروض' : 'Display name')),
        TextField(controller: _bio, maxLength: 300, maxLines: 4, decoration: InputDecoration(labelText: ar ? 'نبذة تعريفية' : 'Bio')),
        DropdownButtonFormField<String>(
          value: _visibility,
          decoration: InputDecoration(labelText: ar ? 'خصوصية الحساب' : 'Profile visibility'),
          items: [
            DropdownMenuItem(value: 'PUBLIC', child: Text(ar ? 'عام' : 'Public')),
            DropdownMenuItem(value: 'FOLLOWERS', child: Text(ar ? 'للمتابعين المقبولين' : 'Accepted followers')),
            DropdownMenuItem(value: 'PRIVATE', child: Text(ar ? 'خاص' : 'Private')),
          ],
          onChanged: _saving ? null : (value) { if (value != null) setState(() => _visibility = value); },
        ),
        const SizedBox(height: 8),
        ListTile(
          leading: const Icon(Icons.block, color: RaizaColors.cyan),
          title: Text(ar ? 'الحسابات المحظورة' : 'Blocked accounts'),
          subtitle: Text(ar ? 'عرض الحسابات التي حظرتها وإلغاء الحظر' : 'Review and unblock accounts'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => BlockedAccountsScreen(api: widget.api, isArabic: ar),
          )),
        ),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: Colors.redAccent))),
        const SizedBox(height: 20),
        FilledButton(onPressed: _saving ? null : _save, child: _saving ? const CircularProgressIndicator() : Text(ar ? 'حفظ التغييرات' : 'Save changes')),
      ]),
    );
  }
}

class SessionsScreen extends StatefulWidget {
  const SessionsScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<SessionsScreen> createState() => _SessionsScreenState();
}

class _SessionsScreenState extends State<SessionsScreen> {
  late Future<Map<String, dynamic>> _sessions;

  @override
  void initState() {
    super.initState();
    _sessions = widget.api.getSessions();
  }

  Future<void> _reload() async {
    setState(() => _sessions = widget.api.getSessions());
    await _sessions;
  }

  Future<void> _revoke(String id) async {
    try {
      await widget.api.revokeSession(id);
      await _reload();
    } catch (error) {
      if (mounted) { ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString()))); }
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'الجلسات النشطة' : 'Active sessions')),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _sessions,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
          final items = snapshot.data?['items'] as List<dynamic>? ?? snapshot.data as List<dynamic>? ?? [];
          if (items.isEmpty) return Center(child: Text(ar ? 'لا توجد جلسات نشطة.' : 'No active sessions.'));
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.builder(
              itemCount: items.length,
              itemBuilder: (context, index) {
                final session = Map<String, dynamic>.from(items[index] as Map);
                return ListTile(
                  leading: const Icon(Icons.devices, color: RaizaColors.cyan),
                  title: Text((session['deviceName'] ?? session['userAgent'] ?? (ar ? 'جهاز' : 'Device')).toString(), maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text('${session['ipAddress'] ?? ''} · ${session['createdAt'] ?? ''}', maxLines: 2),
                  trailing: IconButton(icon: const Icon(Icons.logout, color: Colors.redAccent), onPressed: () => _revoke(session['id'].toString())),
                );
              },
            ),
          );
        },
      ),
    );
  }
}

class PasswordChangeScreen extends StatefulWidget {
  const PasswordChangeScreen({required this.api, required this.isArabic, required this.onSessionRevoked, super.key});
  final RaizaApiClient api;
  final bool isArabic;
  final VoidCallback onSessionRevoked;

  @override
  State<PasswordChangeScreen> createState() => _PasswordChangeScreenState();
}

class _PasswordChangeScreenState extends State<PasswordChangeScreen> {
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_next.text.length < 12 || _next.text != _confirm.text) {
      setState(() => _error = widget.isArabic ? 'تأكد من تطابق كلمة المرور الجديدة وأنها 12 محرفاً على الأقل.' : 'Confirm the new password; it must be at least 12 characters.');
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      await widget.api.changePassword(currentPassword: _current.text, newPassword: _next.text);
      await widget.api.clearTokens();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(widget.isArabic ? 'تم تغيير كلمة المرور. سجّل الدخول مجدداً.' : 'Password changed. Please sign in again.')));
        widget.onSessionRevoked();
      }
    } catch (error) {
      if (mounted) { setState(() => _error = error.toString()); }
    } finally {
      if (mounted) { setState(() => _busy = false); }
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'تغيير كلمة المرور' : 'Change password')),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        TextField(controller: _current, obscureText: true, decoration: InputDecoration(labelText: ar ? 'كلمة المرور الحالية' : 'Current password')),
        TextField(controller: _next, obscureText: true, decoration: InputDecoration(labelText: ar ? 'كلمة المرور الجديدة' : 'New password')),
        TextField(controller: _confirm, obscureText: true, decoration: InputDecoration(labelText: ar ? 'تأكيد كلمة المرور الجديدة' : 'Confirm new password')),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: Colors.redAccent))),
        const SizedBox(height: 20),
        FilledButton(onPressed: _busy ? null : _save, child: _busy ? const CircularProgressIndicator() : Text(ar ? 'تحديث كلمة المرور' : 'Update password')),
      ]),
    );
  }
}


class BlockedAccountsScreen extends StatefulWidget {
  const BlockedAccountsScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<BlockedAccountsScreen> createState() => _BlockedAccountsScreenState();
}

class _BlockedAccountsScreenState extends State<BlockedAccountsScreen> {
  late Future<Map<String, dynamic>> _blocked;
  final Set<String> _busy = {};

  @override
  void initState() {
    super.initState();
    _blocked = widget.api.getBlockedUsers();
  }

  Future<void> _reload() async {
    setState(() => _blocked = widget.api.getBlockedUsers());
    await _blocked;
  }

  Future<void> _unblock(String id) async {
    setState(() => _busy.add(id));
    try {
      await widget.api.unblockUser(id);
      await _reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => _busy.remove(id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'الحسابات المحظورة' : 'Blocked accounts')),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _blocked,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
          final rows = snapshot.data?['items'] as List<dynamic>? ?? [];
          if (rows.isEmpty) return Center(child: Text(ar ? 'لا توجد حسابات محظورة.' : 'No blocked accounts.'));
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.separated(
              itemCount: rows.length,
              separatorBuilder: (_, __) => const Divider(height: 1),
              itemBuilder: (context, index) {
                final row = Map<String, dynamic>.from(rows[index] as Map);
                final user = Map<String, dynamic>.from(row['user'] as Map? ?? {});
                final id = user['id']?.toString() ?? '';
                return ListTile(
                  leading: CircleAvatar(child: Text((user['displayName'] ?? user['username'] ?? '?').toString().characters.first.toUpperCase())),
                  title: Text((user['displayName'] ?? user['username'] ?? '').toString()),
                  subtitle: Text('@${user['username'] ?? ''}'),
                  trailing: TextButton(
                    onPressed: id.isEmpty || _busy.contains(id) ? null : () => _unblock(id),
                    child: _busy.contains(id) ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(ar ? 'إلغاء الحظر' : 'Unblock'),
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
