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
