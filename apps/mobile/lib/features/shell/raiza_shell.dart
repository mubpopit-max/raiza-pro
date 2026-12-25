// ignore_for_file: deprecated_member_use

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:mime/mime.dart';
import 'package:video_player/video_player.dart';

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';
import '../creator_studio/creator_studio_screen.dart';
import '../wallet/wallet_screen.dart';
import '../messaging/messages_screen.dart';
import '../marketplace/marketplace_screen.dart';
import '../age_assurance/age_assessment_screen.dart';
import '../admin_analytics/admin_analytics_screen.dart';
import '../admin_access/admin_account_screen.dart';
import '../moderation/moderation_screen.dart';
import '../profile/profile_settings_screen.dart';

class RaizaShell extends StatefulWidget {
  const RaizaShell({
    this.apiClient,
    required this.locale,
    required this.onLocaleChanged,
    super.key,
  });

  final RaizaApiClient? apiClient;
  final Locale locale;
  final ValueChanged<Locale> onLocaleChanged;

  @override
  State<RaizaShell> createState() => _RaizaShellState();
}

class _RaizaShellState extends State<RaizaShell> {
  late final RaizaApiClient _api = widget.apiClient ?? RaizaApiClient();
  int _selectedIndex = 0;
  bool _checkingSession = true;
  bool _signedIn = false;
  bool _guestMode = true;
  bool _adminAvailable = false;

  bool get _isArabic => widget.locale.languageCode == 'ar';

  @override
  void initState() {
    super.initState();
    _restoreSession();
  }

  @override
  void dispose() {
    _api.close();
    super.dispose();
  }

  Future<void> _restoreSession() async {
    var valid = false;
    if (await _api.hasSession()) {
      try {
        await _api.getProfile();
        valid = true;
        try { await _api.getAdminAccessMe(); _adminAvailable = true; } on RaizaApiException { _adminAvailable = false; }
      } on RaizaApiException {
        await _api.clearTokens();
      }
    }
    if (mounted) {
      setState(() {
        _signedIn = valid;
        _guestMode = !valid;
        _checkingSession = false;
      });
    }
  }

  void _onLogin() {
    if (mounted) { setState(() { _signedIn = true; _guestMode = false; }); }
    _refreshAdminAccess();
  }

  Future<void> _refreshAdminAccess() async {
    var allowed = false;
    try { await _api.getAdminAccessMe(); allowed = true; } on RaizaApiException { allowed = false; }
    if (mounted) setState(() => _adminAvailable = allowed);
  }

  void _openLogin() {
    if (mounted) setState(() => _guestMode = false);
  }

  void _continueAsGuest() {
    if (mounted) setState(() => _guestMode = true);
  }

  Future<void> _logout() async {
    try {
      await _api.logout();
    } finally {
      if (mounted) {
        setState(() {
          _signedIn = false;
          _guestMode = true;
          _selectedIndex = 0;
        });
      }
    }
  }

  List<String> get _labels => _isArabic
      ? const ['الرئيسية', 'استكشف', 'المجتمعات', 'إنشاء', 'حسابي']
      : const ['Home', 'Discover', 'Communities', 'Create', 'Profile'];

  @override
  Widget build(BuildContext context) {
    if (_checkingSession) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (!_signedIn && _guestMode) {
      return Directionality(
        textDirection: _isArabic ? TextDirection.rtl : TextDirection.ltr,
        child: Scaffold(
          appBar: AppBar(
            title: const Text('RAIZA PRO', style: TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1.1)),
            actions: [TextButton(onPressed: () => widget.onLocaleChanged(_isArabic ? const Locale('en') : const Locale('ar')), child: Text(_isArabic ? 'EN' : 'عربي'))],
          ),
          body: Column(children: [
            Padding(padding: const EdgeInsets.fromLTRB(16, 10, 16, 4), child: Row(children: [
              Expanded(child: Text(_isArabic ? 'تتصفح الآن كزائر' : 'Browsing as a guest', style: const TextStyle(color: RaizaColors.cyan, fontWeight: FontWeight.w700))),
              FilledButton(onPressed: _openLogin, child: Text(_isArabic ? 'دخول / إنشاء حساب' : 'Sign in / Join')),
            ])),
            Expanded(child: _FeedPage(api: _api, isArabic: _isArabic, guest: true)),
          ]),
        ),
      );
    }
    if (!_signedIn) {
      return _LoginPanel(
        api: _api,
        isArabic: _isArabic,
        onLogin: _onLogin,
        onLocaleChanged: widget.onLocaleChanged,
        onContinueAsGuest: _continueAsGuest,
      );
    }

    final labels = _labels;
    final pages = <Widget>[
      _FeedPage(api: _api, isArabic: _isArabic),
      _DiscoveryPage(api: _api, isArabic: _isArabic),
      _CommunitiesPage(api: _api, isArabic: _isArabic),
      _CreatePostPage(api: _api, isArabic: _isArabic),
      _ProfilePage(api: _api, isArabic: _isArabic, onLogout: _logout),
    ];

    return Directionality(
      textDirection: _isArabic ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        appBar: AppBar(
          title: const Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.workspace_premium_rounded, color: RaizaColors.gold, size: 25),
              SizedBox(width: 8),
              Text('RAIZA PRO', style: TextStyle(fontWeight: FontWeight.w900, letterSpacing: 0.7)),
            ],
          ),
          actions: [
            IconButton(
              tooltip: _isArabic ? 'المحفظة' : 'Wallet',
              icon: const Icon(Icons.account_balance_wallet_outlined, color: RaizaColors.gold),
              onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                builder: (_) => WalletScreen(api: _api, isArabic: _isArabic),
              )),
            ),
            IconButton(
              tooltip: _isArabic ? 'الرسائل' : 'Messages',
              icon: const Icon(Icons.forum_outlined, color: RaizaColors.gold),
              onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                builder: (_) => MessagesScreen(api: _api, isArabic: _isArabic),
              )),
            ),
            if (_adminAvailable)
              IconButton(
                tooltip: _isArabic ? 'الحساب الإداري' : 'Admin account',
                icon: const Icon(Icons.admin_panel_settings_rounded, color: RaizaColors.cyan),
                onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                  builder: (_) => AdminAccountScreen(api: _api, isArabic: _isArabic),
                )),
              ),
            TextButton(
              onPressed: () => widget.onLocaleChanged(_isArabic ? const Locale('en') : const Locale('ar')),
              child: Text(_isArabic ? 'EN' : 'عربي'),
            ),
            const SizedBox(width: 8),
          ],
        ),
        body: SafeArea(child: IndexedStack(index: _selectedIndex, children: pages)),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _selectedIndex,
          onDestinationSelected: (index) => setState(() => _selectedIndex = index),
          destinations: [
            NavigationDestination(icon: const Icon(Icons.home_outlined), selectedIcon: const Icon(Icons.home_rounded), label: labels[0]),
            NavigationDestination(icon: const Icon(Icons.explore_outlined), selectedIcon: const Icon(Icons.explore_rounded), label: labels[1]),
            NavigationDestination(icon: const Icon(Icons.groups_outlined), selectedIcon: const Icon(Icons.groups_rounded), label: labels[2]),
            NavigationDestination(icon: const Icon(Icons.add_circle_outline_rounded), selectedIcon: const Icon(Icons.add_circle_rounded), label: labels[3]),
            NavigationDestination(icon: const Icon(Icons.person_outline_rounded), selectedIcon: const Icon(Icons.person_rounded), label: labels[4]),
          ],
        ),
      ),
    );
  }
}

class _LoginPanel extends StatefulWidget {
  const _LoginPanel({required this.api, required this.isArabic, required this.onLogin, required this.onLocaleChanged, required this.onContinueAsGuest});
  final RaizaApiClient api;
  final bool isArabic;
  final VoidCallback onLogin;
  final ValueChanged<Locale> onLocaleChanged;
  final VoidCallback onContinueAsGuest;

  @override
  State<_LoginPanel> createState() => _LoginPanelState();
}

class _LoginPanelState extends State<_LoginPanel> {
  final _identifier = TextEditingController();
  final _password = TextEditingController();
  final _email = TextEditingController();
  final _username = TextEditingController();
  final _displayName = TextEditingController();
  final _verificationToken = TextEditingController();
  bool _busy = false;
  bool _registerMode = false;
  bool _verifyMode = false;
  bool _resetMode = false;
  String? _error;
  String? _notice;

  @override
  void dispose() {
    _identifier.dispose();
    _password.dispose();
    _email.dispose();
    _username.dispose();
    _displayName.dispose();
    _verificationToken.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_resetMode) {
      await _resetPassword();
      return;
    }
    if (_verifyMode) {
      return;
    }
    if (_registerMode) {
      await _register();
      return;
    }
    if (_identifier.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = widget.isArabic ? 'أدخل بيانات الدخول.' : 'Enter your sign-in details.');
      return;
    }
    setState(() { _busy = true; _error = null; _notice = null; });
    try {
      await widget.api.login(identifier: _identifier.text.trim(), password: _password.text);
      widget.onLogin();
    } on RaizaApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) { setState(() => _busy = false); }
    }
  }

  Future<void> _requestPasswordReset() async {
    final emailController = TextEditingController(text: _email.text.trim());
    final email = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(widget.isArabic ? 'استعادة كلمة المرور' : 'Password recovery'),
        content: TextField(
          controller: emailController,
          keyboardType: TextInputType.emailAddress,
          decoration: InputDecoration(labelText: widget.isArabic ? 'البريد الإلكتروني' : 'Email'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: Text(widget.isArabic ? 'إلغاء' : 'Cancel')),
          FilledButton(onPressed: () => Navigator.pop(dialogContext, emailController.text.trim()), child: Text(widget.isArabic ? 'إرسال الرمز' : 'Send reset token')),
        ],
      ),
    );
    emailController.dispose();
    if (email == null || email.isEmpty || !mounted) return;
    setState(() { _busy = true; _error = null; _notice = null; });
    try {
      final result = await widget.api.requestPasswordReset(email);
      _email.text = email;
      setState(() {
        _resetMode = true;
        _registerMode = false;
        _verifyMode = false;
        _notice = (result['message'] ?? (widget.isArabic ? 'إذا كان الحساب موجوداً فستصل تعليمات الاستعادة.' : 'If the account exists, recovery instructions will be sent.')).toString();
      });
    } on RaizaApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resetPassword() async {
    if (_verificationToken.text.trim().isEmpty || _password.text.length < 8) {
      setState(() => _error = widget.isArabic ? 'أدخل رمز الاستعادة وكلمة مرور من 8 أحرف على الأقل.' : 'Enter the reset token and a password of at least 8 characters.');
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      final result = await widget.api.resetPassword(token: _verificationToken.text.trim(), newPassword: _password.text);
      setState(() {
        _resetMode = false;
        _verificationToken.clear();
        _password.clear();
        _notice = (result['message'] ?? (widget.isArabic ? 'تم تغيير كلمة المرور. سجل الدخول الآن.' : 'Password changed. Sign in now.')).toString();
      });
    } on RaizaApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _register() async {
    if (_username.text.trim().isEmpty || _email.text.trim().isEmpty ||
        _displayName.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = widget.isArabic ? 'أكمل جميع بيانات التسجيل.' : 'Complete all registration fields.');
      return;
    }
    setState(() { _busy = true; _error = null; _notice = null; });
    try {
      final result = await widget.api.register(
        username: _username.text.trim(),
        email: _email.text.trim(),
        displayName: _displayName.text.trim(),
        password: _password.text,
      );
      setState(() {
        _verifyMode = true;
        _registerMode = false;
        _notice = widget.isArabic
            ? 'أُنشئ حسابك. افتح رسالة RAIZA PRO في بريدك واضغط رابط التحقق لتفعيل الحساب.'
            : 'Your account is created. Open the RAIZA PRO email and tap the verification link to activate it.';
      });
    } on RaizaApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) { setState(() => _busy = false); }
    }
  }

  Future<void> _verifyEmail() async {
    if (_verificationToken.text.trim().isEmpty) {
      setState(() => _error = widget.isArabic ? 'أدخل رمز التحقق.' : 'Enter the verification token.');
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      final result = await widget.api.verifyEmail(_verificationToken.text.trim());
      setState(() {
        _verifyMode = false;
        _notice = (result['message'] ?? (widget.isArabic ? 'تم التحقق. يمكنك تسجيل الدخول.' : 'Verified. You can sign in.')).toString();
      });
    } on RaizaApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) { setState(() => _busy = false); }
    }
  }

  Future<void> _resendVerification() async {
    if (_email.text.trim().isEmpty) {
      setState(() => _error = widget.isArabic ? 'أدخل بريدك الإلكتروني أولاً.' : 'Enter your email first.');
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      final result = await widget.api.resendVerification(_email.text.trim());
      setState(() => _notice = (result['message'] ?? '').toString());
    } on RaizaApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) { setState(() => _busy = false); }
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Directionality(
      textDirection: ar ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('RAIZA PRO'),
          actions: [TextButton(onPressed: () => widget.onLocaleChanged(ar ? const Locale('en') : const Locale('ar')), child: Text(ar ? 'EN' : 'عربي'))],
        ),
        body: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Icon(Icons.bolt_rounded, size: 64, color: RaizaColors.cyan),
                  const SizedBox(height: 16),
                  Text(ar ? 'أبعد من التواصل' : 'Beyond Connection', textAlign: TextAlign.center, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                  const SizedBox(height: 28),
                  if (_resetMode) ...[
                    TextField(controller: _verificationToken, decoration: InputDecoration(labelText: ar ? 'رمز استعادة كلمة المرور' : 'Password reset token', border: const OutlineInputBorder())),
                  ] else if (_registerMode) ...[
                    TextField(controller: _displayName, decoration: InputDecoration(labelText: ar ? 'الاسم الظاهر' : 'Display name', border: const OutlineInputBorder())),
                    const SizedBox(height: 12),
                    TextField(controller: _username, decoration: InputDecoration(labelText: ar ? 'اسم المستخدم' : 'Username', border: const OutlineInputBorder())),
                    const SizedBox(height: 12),
                    TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: InputDecoration(labelText: ar ? 'البريد الإلكتروني' : 'Email', border: const OutlineInputBorder())),
                  ] else if (_verifyMode) ...[
                    TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: InputDecoration(labelText: ar ? 'البريد الإلكتروني' : 'Email', border: const OutlineInputBorder())),
                    const SizedBox(height: 12),
                    Text(ar ? 'اضغط رابط التحقق الذي وصلك في البريد. لا تحتاج إلى إدخال أي رمز.' : 'Tap the verification link in your email. You do not need to enter a code.'),
                  ] else
                    TextField(controller: _identifier, textInputAction: TextInputAction.next, decoration: InputDecoration(labelText: ar ? 'البريد الإلكتروني أو اسم المستخدم' : 'Email or username', border: const OutlineInputBorder())),
                  const SizedBox(height: 14),
                  if (!_verifyMode)
                    TextField(controller: _password, obscureText: true, onSubmitted: (_) => _submit(), decoration: InputDecoration(labelText: _resetMode ? (ar ? 'كلمة المرور الجديدة' : 'New password') : (ar ? 'كلمة المرور' : 'Password'), border: const OutlineInputBorder())),
                  if (_notice != null) ...[
                    const SizedBox(height: 12),
                    Text(_notice!, style: const TextStyle(color: RaizaColors.cyan)),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(_error!, style: const TextStyle(color: Colors.redAccent)),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: _busy ? null : (_verifyMode
                        ? () => setState(() { _verifyMode = false; _notice = null; _error = null; })
                        : _submit),
                    child: _busy
                        ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                        : Text(_resetMode ? (ar ? 'تغيير كلمة المرور' : 'Reset password') : _verifyMode ? (ar ? 'العودة لتسجيل الدخول' : 'Back to sign in') : _registerMode ? (ar ? 'إنشاء الحساب' : 'Create account') : (ar ? 'تسجيل الدخول' : 'Sign in')),
                  ),
                  if (_verifyMode) TextButton(onPressed: _busy ? null : _resendVerification, child: Text(ar ? 'إعادة إرسال رابط التحقق' : 'Resend verification email')),
                  if (!_registerMode && !_verifyMode && !_resetMode)
                    TextButton(
                      onPressed: _busy ? null : _requestPasswordReset,
                      child: Text(ar ? 'نسيت كلمة المرور؟' : 'Forgot password?'),
                    ),
                  if (_resetMode)
                    TextButton(
                      onPressed: _busy ? null : () => setState(() { _resetMode = false; _verificationToken.clear(); _password.clear(); }),
                      child: Text(ar ? 'العودة لتسجيل الدخول' : 'Back to sign in'),
                    ),
                  TextButton(onPressed: _busy ? null : widget.onContinueAsGuest, child: Text(ar ? 'متابعة كزائر' : 'Continue as guest')),
                  TextButton(
                    onPressed: _busy ? null : () => setState(() {
                      _registerMode = !_registerMode;
                      _verifyMode = false;
                      _resetMode = false;
                      _error = null;
                      _notice = null;
                    }),
                    child: Text(_registerMode ? (ar ? 'لديك حساب؟ تسجيل الدخول' : 'Already have an account? Sign in') : (ar ? 'إنشاء حساب جديد' : 'Create a new account')),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    widget.api.isConfigured
                      ? (ar ? 'يتطلب إنشاء الحساب إعداد خدمة البريد الإلكتروني على الخادم لإرسال رابط التحقق.' : 'Account creation requires the server email delivery service to be configured.')
                      : (ar ? 'لم يُحدد عنوان الخادم بعد. اضبط RAIZA_API_BASE_URL قبل تشغيل التطبيق.' : 'The API server URL is not configured. Set RAIZA_API_BASE_URL before running the app.'),
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _FeedPage extends StatefulWidget {
  const _FeedPage({required this.api, required this.isArabic, this.guest = false});
  final RaizaApiClient api;
  final bool isArabic;
  final bool guest;
  @override
  State<_FeedPage> createState() => _FeedPageState();
}

class _FeedPageState extends State<_FeedPage> {
  late Future<Map<String, dynamic>> _feed;
  final Set<String> _viewedPostIds = {};
  @override
  void initState() { super.initState(); _feed = widget.guest ? widget.api.getGuestFeed() : widget.api.getFeed(); }
  Future<void> _reload() async { setState(() => _feed = widget.guest ? widget.api.getGuestFeed() : widget.api.getFeed()); await _feed; }
  Future<void> _reportPost(String postId) async {
    final ar = widget.isArabic;
    const reasons = <String, String>{
      'SPAM': 'Spam',
      'HARASSMENT': 'Harassment',
      'HATE_SPEECH': 'Hate speech',
      'VIOLENCE': 'Violence',
      'SEXUAL_CONTENT': 'Sexual content',
      'CHILD_SAFETY': 'Child safety',
      'MISINFORMATION': 'Misinformation',
      'OTHER': 'Other',
    };
    final reason = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(ar ? 'الإبلاغ عن المنشور' : 'Report post'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: reasons.entries.map((entry) => ListTile(
            dense: true,
            title: Text(ar ? ({
              'SPAM': 'رسائل مزعجة أو احتيال',
              'HARASSMENT': 'مضايقة أو تنمر',
              'HATE_SPEECH': 'خطاب كراهية',
              'VIOLENCE': 'عنف',
              'SEXUAL_CONTENT': 'محتوى جنسي',
              'CHILD_SAFETY': 'سلامة الأطفال',
              'MISINFORMATION': 'معلومات مضللة',
              'OTHER': 'سبب آخر',
            }[entry.key] ?? entry.value) : entry.value),
            onTap: () => Navigator.pop(dialogContext, entry.key),
          )).toList(),
        ),
        actions: [TextButton(onPressed: () => Navigator.pop(dialogContext), child: Text(ar ? 'إلغاء' : 'Cancel'))],
      ),
    );
    if (reason == null || !mounted) return;
    try {
      await widget.api.reportContent(targetType: 'POST', targetId: postId, reason: reason);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ar ? 'تم إرسال البلاغ للمراجعة.' : 'Report submitted for review.')));
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return FutureBuilder<Map<String, dynamic>>(
      future: _feed,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
        if (snapshot.hasError) { return _ErrorPanel(message: snapshot.error.toString(), onRetry: _reload, isArabic: ar); }
        final items = (snapshot.data?['items'] as List<dynamic>? ?? []);
        if (items.isEmpty) return RefreshIndicator(onRefresh: _reload, child: ListView(children: [const SizedBox(height: 100), const Icon(Icons.dynamic_feed_outlined, size: 52, color: RaizaColors.cyan), const SizedBox(height: 16), Center(child: Text(widget.guest ? (ar ? 'لا توجد منشورات عامة متاحة حالياً.' : 'No public posts are available yet.') : (ar ? 'لا توجد منشورات بعد. ابدأ بنشر أول محتوى.' : 'No posts yet. Create the first post.')))]));
        return RefreshIndicator(
          onRefresh: _reload,
          child: ListView.separated(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 24),
            itemCount: items.length + 1,
            separatorBuilder: (_, __) => const SizedBox(height: 13),
            itemBuilder: (context, index) {
              if (index == 0) {
                return Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(22),
                    gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft,
                      colors: [Color(0xff202f70), Color(0xff241344), Color(0xff101020)]),
                    border: Border.all(color: RaizaColors.electricBlue.withValues(alpha: .42)),
                  ),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Container(width: 42, height: 42, decoration: BoxDecoration(borderRadius: BorderRadius.circular(14),
                        gradient: const LinearGradient(colors: [RaizaColors.electricBlue, RaizaColors.purple])),
                        child: const Icon(Icons.bolt_rounded, color: Colors.white, size: 25)),
                      const SizedBox(width: 11),
                      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(ar ? 'مساحة رايزا' : 'RAIZA SPACE', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
                        Text(ar ? 'الأفكار تبدأ هنا' : 'Ideas begin here', style: const TextStyle(color: Colors.white70, fontSize: 12)),
                      ])),
                      const Icon(Icons.auto_awesome_rounded, color: RaizaColors.cyan),
                    ]),
                    const SizedBox(height: 17),
                    Text(ar ? 'ابقَ قريباً من مجتمعك.' : 'Stay close to your community.',
                      style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w900)),
                    const SizedBox(height: 6),
                    Text(ar ? 'اكتشف ما يشاركه الناس وتفاعل مع المحتوى.' : 'Discover what people share and join the conversation.',
                      style: const TextStyle(color: Colors.white70, fontSize: 12)),
                    const SizedBox(height: 14),
                    Row(children: [
                      const Icon(Icons.public_rounded, color: RaizaColors.cyan, size: 16),
                      const SizedBox(width: 6),
                      Text(ar ? 'الموجز العام' : 'PUBLIC FEED', style: const TextStyle(color: RaizaColors.cyan, fontWeight: FontWeight.w800, fontSize: 11)),
                      const Spacer(),
                      Text('${items.length} ${ar ? 'منشور' : 'posts'}', style: const TextStyle(color: Colors.white70, fontSize: 11)),
                    ]),
                  ]),
                );
              }
              final post = Map<String, dynamic>.from(items[index - 1] as Map);
              final postId = post['id'].toString();
              if (!widget.guest && _viewedPostIds.add(postId)) { unawaited(widget.api.recordPostView(postId)); }
              final author = Map<String, dynamic>.from((post['author'] as Map?) ?? {});
              final counts = Map<String, dynamic>.from((post['_count'] as Map?) ?? {});
              final media = post['mediaAsset'] as Map?;
              return Card(
                color: RaizaColors.surface,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 10),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Container(width: 42, height: 42, padding: const EdgeInsets.all(2), decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(colors: [RaizaColors.electricBlue, RaizaColors.purple, RaizaColors.cyan])),
                        child: CircleAvatar(backgroundColor: RaizaColors.surfaceRaised, child: Text(((author['displayName'] ?? author['username'] ?? 'R').toString().substring(0, 1)).toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w900, color: Colors.white)))),
                      const SizedBox(width: 10), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text((author['displayName'] ?? author['username'] ?? 'RAIZA PRO').toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
                        if ((author['username'] ?? '').toString().isNotEmpty) Text('@${author['username']}', style: Theme.of(context).textTheme.bodySmall),
                      ])),
                      IconButton(onPressed: () => _reportPost(postId), icon: const Icon(Icons.more_horiz_rounded, color: RaizaColors.textSecondary)),
                    ]),
                    if ((author['username'] ?? '').toString().isNotEmpty) Text('@${author['username']}', style: Theme.of(context).textTheme.bodySmall),
                    const SizedBox(height: 12),
                    if ((post['content'] ?? '').toString().isNotEmpty) Text(post['content'].toString()),
                    if (media != null) Padding(padding: const EdgeInsets.only(top: 12), child: _PostMedia(api: widget.api, asset: Map<String, dynamic>.from(media), isArabic: ar)),
                    const Divider(height: 24),
                    Row(children: [
                      const Icon(Icons.favorite_border, size: 18, color: RaizaColors.cyan),
                      const SizedBox(width: 6),
                      Text('${counts['reactions'] ?? 0}'),
                      const SizedBox(width: 18),
                      if (!widget.guest) TextButton.icon(
                        onPressed: () => showModalBottomSheet<void>(
                          context: context,
                          isScrollControlled: true,
                          builder: (_) => _CommentsSheet(api: widget.api, postId: post['id'].toString(), isArabic: ar),
                        ),
                        icon: const Icon(Icons.mode_comment_outlined),
                        label: Text('${counts['comments'] ?? 0}'),
                      ),
                      const Spacer(),
                      if (!widget.guest) TextButton.icon(
                        onPressed: () async { try { await widget.api.toggleLike(post['id'].toString()); await _reload(); } catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString()))); } },
                        icon: const Icon(Icons.favorite_border),
                        label: Text(ar ? 'إعجاب' : 'Like'),
                      ),
                      if (!widget.guest) IconButton(
                        tooltip: ar ? 'الإبلاغ' : 'Report',
                        onPressed: () => _reportPost(postId),
                        icon: const Icon(Icons.flag_outlined, color: RaizaColors.cyan),
                      ),
                    ]),
                  ]),
                ),
              );
            },
          ),
        );
      },
    );
  }
}

class _CommentsSheet extends StatefulWidget {
  const _CommentsSheet({required this.api, required this.postId, required this.isArabic});
  final RaizaApiClient api;
  final String postId;
  final bool isArabic;

  @override
  State<_CommentsSheet> createState() => _CommentsSheetState();
}

class _CommentsSheetState extends State<_CommentsSheet> {
  final _controller = TextEditingController();
  late Future<Map<String, dynamic>> _comments;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _comments = widget.api.getComments(widget.postId);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() => _comments = widget.api.getComments(widget.postId));
    await _comments;
  }

  Future<void> _reportComment(String commentId) async {
    final ar = widget.isArabic;
    final reason = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(ar ? 'الإبلاغ عن التعليق' : 'Report comment'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final item in const <(String, String)>[
            ('SPAM', 'Spam'), ('HARASSMENT', 'Harassment'),
            ('HATE_SPEECH', 'Hate speech'), ('VIOLENCE', 'Violence'),
            ('SEXUAL_CONTENT', 'Sexual content'), ('CHILD_SAFETY', 'Child safety'),
            ('MISINFORMATION', 'Misinformation'), ('OTHER', 'Other'),
          ])
            ListTile(
              dense: true,
              title: Text(ar ? ({
                'SPAM': 'رسائل مزعجة أو احتيال',
                'HARASSMENT': 'مضايقة أو تنمر',
                'HATE_SPEECH': 'خطاب كراهية',
                'VIOLENCE': 'عنف',
                'SEXUAL_CONTENT': 'محتوى جنسي',
                'CHILD_SAFETY': 'سلامة الأطفال',
                'MISINFORMATION': 'معلومات مضللة',
                'OTHER': 'سبب آخر',
              }[item.$1] ?? item.$2) : item.$2),
              onTap: () => Navigator.pop(dialogContext, item.$1),
            ),
        ]),
        actions: [TextButton(onPressed: () => Navigator.pop(dialogContext), child: Text(ar ? 'إلغاء' : 'Cancel'))],
      ),
    );
    if (reason == null || !mounted) return;
    try {
      await widget.api.reportContent(targetType: 'COMMENT', targetId: commentId, reason: reason);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ar ? 'تم إرسال البلاغ للمراجعة.' : 'Report submitted for review.')));
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }

  Future<void> _send() async {
    final value = _controller.text.trim();
    if (value.isEmpty) return;
    setState(() => _sending = true);
    try {
      await widget.api.createComment(widget.postId, value);
      _controller.clear();
      await _reload();
    } catch (error) {
      if (mounted) { ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString()))); }
    } finally {
      if (mounted) { setState(() => _sending = false); }
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return SafeArea(
      child: FractionallySizedBox(
        heightFactor: 0.82,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: Text(ar ? 'التعليقات' : 'Comments', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
          ),
          Expanded(
            child: FutureBuilder<Map<String, dynamic>>(
              future: _comments,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
                if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
                final items = snapshot.data?['items'] as List<dynamic>? ?? [];
                if (items.isEmpty) return Center(child: Text(ar ? 'كن أول من يعلّق.' : 'Be the first to comment.'));
                return ListView.builder(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemCount: items.length,
                  itemBuilder: (context, index) {
                    final item = Map<String, dynamic>.from(items[index] as Map);
                    final author = Map<String, dynamic>.from(item['author'] as Map? ?? {});
                    final replies = item['replies'] as List<dynamic>? ?? [];
                    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text((author['displayName'] ?? author['username'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Text((item['content'] ?? '').toString()),
                        trailing: IconButton(
                          tooltip: ar ? 'الإبلاغ عن التعليق' : 'Report comment',
                          icon: const Icon(Icons.flag_outlined, color: RaizaColors.cyan),
                          onPressed: () => _reportComment(item['id'].toString()),
                        ),
                      ),
                      ...replies.map((raw) {
                        final reply = Map<String, dynamic>.from(raw as Map);
                        final replyAuthor = Map<String, dynamic>.from(reply['author'] as Map? ?? {});
                        return Padding(
                          padding: const EdgeInsetsDirectional.only(start: 28),
                          child: ListTile(
                            dense: true,
                            title: Text((replyAuthor['displayName'] ?? replyAuthor['username'] ?? '').toString()),
                            subtitle: Text((reply['content'] ?? '').toString()),
                          ),
                        );
                      }),
                      const Divider(height: 1),
                    ]);
                  },
                );
              },
            ),
          ),
          Padding(
            padding: EdgeInsets.fromLTRB(12, 8, 12, MediaQuery.viewInsetsOf(context).bottom + 8),
            child: Row(children: [
              Expanded(child: TextField(controller: _controller, maxLength: 1000, minLines: 1, maxLines: 3, decoration: InputDecoration(hintText: ar ? 'اكتب تعليقاً...' : 'Write a comment...', counterText: ''))),
              IconButton(onPressed: _sending ? null : _send, icon: _sending ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send, color: RaizaColors.cyan)),
            ]),
          ),
        ]),
      ),
    );
  }
}

class _PostMedia extends StatefulWidget {
  const _PostMedia({required this.api, required this.asset, required this.isArabic});

  final RaizaApiClient api;
  final Map<String, dynamic> asset;
  final bool isArabic;

  @override
  State<_PostMedia> createState() => _PostMediaState();
}

class _PostMediaState extends State<_PostMedia> {
  String? _url;
  String? _error;
  VideoPlayerController? _video;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final response = await widget.api.getMediaPlayback(widget.asset['id'].toString());
      final isVideo = widget.asset['kind'] == 'VIDEO';
      final url = (isVideo ? response['manifestUrl'] : response['previewUrl']) as String;
      if (isVideo) {
        final headers = Map<String, String>.from(response['headers'] as Map? ?? {});
        final controller = VideoPlayerController.networkUrl(Uri.parse(url), httpHeaders: headers);
        await controller.initialize();
        if (!mounted) {
          await controller.dispose();
          return;
        }
        setState(() {
          _video = controller;
          _url = url;
          _loading = false;
        });
      } else if (mounted) {
        setState(() {
          _url = url;
          _loading = false;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = error.toString();
          _loading = false;
        });
      }
    }
  }

  @override
  void dispose() {
    _video?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const SizedBox(height: 180, child: Center(child: CircularProgressIndicator()));
    if (_error != null || _url == null) {
      return Text(widget.isArabic ? 'تعذر تحميل الوسائط.' : 'Could not load media.',
          style: Theme.of(context).textTheme.bodySmall);
    }
    if (_video != null) {
      final controller = _video!;
      return Column(children: [
        AspectRatio(aspectRatio: controller.value.aspectRatio, child: VideoPlayer(controller)),
        Align(
          alignment: AlignmentDirectional.centerEnd,
          child: IconButton(
            onPressed: () async {
              if (controller.value.isPlaying) {
                await controller.pause();
              } else {
                await controller.play();
              }
              if (mounted) setState(() {});
            },
            icon: Icon(controller.value.isPlaying ? Icons.pause_circle : Icons.play_circle),
            iconSize: 38,
            color: RaizaColors.cyan,
          ),
        ),
      ]);
    }
    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Image.network(
        _url!,
        fit: BoxFit.contain,
        loadingBuilder: (context, child, progress) => progress == null
            ? child
            : const SizedBox(height: 180, child: Center(child: CircularProgressIndicator())),
        errorBuilder: (context, error, stack) => Text(widget.isArabic ? 'تعذر عرض الصورة.' : 'Image unavailable.'),
      ),
    );
  }
}

class _DiscoveryPage extends StatefulWidget {
  const _DiscoveryPage({required this.api, required this.isArabic});
  final RaizaApiClient api;
  final bool isArabic;
  @override
  State<_DiscoveryPage> createState() => _DiscoveryPageState();
}

class _DiscoveryPageState extends State<_DiscoveryPage> {
  final _query = TextEditingController();
  Map<String, dynamic>? _results;
  bool _busy = false;
  String? _error;
  Future<void> _search() async {
    if (_query.text.trim().length < 2) return;
    setState(() { _busy = true; _error = null; });
    try { _results = await widget.api.search(_query.text.trim()); }
    catch (e) { _error = e.toString(); }
    finally { if (mounted) { setState(() => _busy = false); } }
  }
  @override
  void dispose() { _query.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    final results = _results;
    return ListView(padding: const EdgeInsets.fromLTRB(16, 18, 16, 28), children: [
      Text(ar ? 'اكتشف رايزا' : 'Discover RAIZA', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w900)),
      const SizedBox(height: 5),
      Text(ar ? 'اعثر على أشخاص وأفكار ومجتمعات جديدة.' : 'Find people, ideas and communities.', style: Theme.of(context).textTheme.bodySmall),
      const SizedBox(height: 18),
      Container(padding: const EdgeInsets.all(5), decoration: BoxDecoration(color: RaizaColors.surface, borderRadius: BorderRadius.circular(17), border: Border.all(color: RaizaColors.border)),
        child: TextField(controller: _query, textInputAction: TextInputAction.search, onSubmitted: (_) => _search(), decoration: InputDecoration(filled: false, border: InputBorder.none, hintText: ar ? 'ابحث عن أشخاص ومنشورات ومجتمعات' : 'Search people, posts and communities', prefixIcon: const Icon(Icons.search_rounded), suffixIcon: IconButton(onPressed: _busy ? null : _search, icon: const Icon(Icons.arrow_forward_rounded, color: RaizaColors.cyan))))),
      if (_busy) const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator())),
      if (_error != null) Text(_error!, style: const TextStyle(color: Colors.redAccent)),
      if (results != null) ...[
        _ResultSection(title: ar ? 'الحسابات' : 'People', values: results['users'] as List<dynamic>? ?? [], label: (v) => '@${v['username']}', api: widget.api, isArabic: ar, reportUsers: true),
        _ResultSection(title: ar ? 'المنشورات' : 'Posts', values: results['posts'] as List<dynamic>? ?? [], label: (v) => (v['content'] ?? '').toString()),
        _ResultSection(title: ar ? 'المجتمعات' : 'Communities', values: results['communities'] as List<dynamic>? ?? [], label: (v) => (v['description'] ?? '').toString()),
      ],
    ]);
  }
}

class _ResultSection extends StatelessWidget {
  const _ResultSection({required this.title, required this.values, required this.label, this.api, this.isArabic = false, this.reportUsers = false});
  final String title;
  final List<dynamic> values;
  final String Function(Map<String, dynamic>) label;
  final RaizaApiClient? api;
  final bool isArabic;
  final bool reportUsers;

  Future<void> _followUser(BuildContext context, String userId) async {
    if (api == null) return;
    try {
      final result = await api!.followUser(userId);
      final pending = result['status'] == 'PENDING';
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isArabic
          ? (pending ? 'أُرسل طلب المتابعة.' : 'أصبحت تتابع هذا الحساب.')
          : (pending ? 'Follow request sent.' : 'You are now following this account.'))));
      }
    } catch (error) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }

  Future<void> _blockUser(BuildContext context, String userId) async {
    if (api == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(isArabic ? 'حظر الحساب؟' : 'Block account?'),
        content: Text(isArabic
          ? 'سيُمنع هذا الحساب من الوصول إلى ملفك، وستُزال علاقة المتابعة المتبادلة.'
          : 'This account will no longer be able to access your profile, and both follow relationships will be removed.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: Text(isArabic ? 'إلغاء' : 'Cancel')),
          FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: Text(isArabic ? 'حظر' : 'Block')),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;
    try {
      await api!.blockUser(userId);
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isArabic ? 'تم حظر الحساب.' : 'Account blocked.')));
    } catch (error) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }

  Future<void> _reportUser(BuildContext context, String userId) async {
    final reason = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(isArabic ? 'الإبلاغ عن الحساب' : 'Report account'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final item in const <(String, String)>[
            ('SPAM', 'Spam'), ('HARASSMENT', 'Harassment'),
            ('HATE_SPEECH', 'Hate speech'), ('VIOLENCE', 'Violence'),
            ('SEXUAL_CONTENT', 'Sexual content'), ('CHILD_SAFETY', 'Child safety'),
            ('MISINFORMATION', 'Misinformation'), ('OTHER', 'Other'),
          ])
            ListTile(
              dense: true,
              title: Text(isArabic ? ({
                'SPAM': 'رسائل مزعجة أو احتيال', 'HARASSMENT': 'مضايقة أو تنمر',
                'HATE_SPEECH': 'خطاب كراهية', 'VIOLENCE': 'عنف',
                'SEXUAL_CONTENT': 'محتوى جنسي', 'CHILD_SAFETY': 'سلامة الأطفال',
                'MISINFORMATION': 'معلومات مضللة', 'OTHER': 'سبب آخر',
              }[item.$1] ?? item.$2) : item.$2),
              onTap: () => Navigator.pop(dialogContext, item.$1),
            ),
        ]),
        actions: [TextButton(onPressed: () => Navigator.pop(dialogContext), child: Text(isArabic ? 'إلغاء' : 'Cancel'))],
      ),
    );
    if (reason == null || api == null || !context.mounted) return;
    try {
      await api!.reportContent(targetType: 'USER', targetId: userId, reason: reason);
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isArabic ? 'تم إرسال البلاغ للمراجعة.' : 'Report submitted for review.')));
    } catch (error) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    const SizedBox(height: 18),
    Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: RaizaColors.cyan)),
    if (values.isEmpty) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text('—', style: Theme.of(context).textTheme.bodySmall)),
    ...values.map((raw) {
      final v = Map<String, dynamic>.from(raw as Map);
      return ListTile(
        contentPadding: EdgeInsets.zero,
        title: Text((v['displayName'] ?? v['name'] ?? v['content'] ?? '').toString(), maxLines: 2, overflow: TextOverflow.ellipsis),
        onTap: reportUsers && v['id'] is String && api != null
          ? () => Navigator.of(context).push(MaterialPageRoute(
              builder: (_) => _PublicProfilePage(api: api!, userId: v['id'] as String, isArabic: isArabic),
            ))
          : null,
        subtitle: Text(label(v), maxLines: 2, overflow: TextOverflow.ellipsis),
        trailing: reportUsers && v['id'] is String
          ? Wrap(
              spacing: 0,
              children: [
                IconButton(
                  tooltip: isArabic ? 'متابعة الحساب' : 'Follow account',
                  icon: const Icon(Icons.person_add_alt_1_outlined, color: RaizaColors.cyan),
                  onPressed: () => _followUser(context, v['id'] as String),
                ),
                IconButton(
                  tooltip: isArabic ? 'الإبلاغ عن الحساب' : 'Report account',
                  icon: const Icon(Icons.flag_outlined, color: RaizaColors.cyan),
                  onPressed: () => _reportUser(context, v['id'] as String),
                ),
                IconButton(
                  tooltip: isArabic ? 'حظر الحساب' : 'Block account',
                  icon: const Icon(Icons.block, color: RaizaColors.cyan),
                  onPressed: () => _blockUser(context, v['id'] as String),
                ),
              ],
            )
          : null,
      );
    }),
  ]);
}

class _CommunitiesPage extends StatefulWidget {
  const _CommunitiesPage({required this.api, required this.isArabic});
  final RaizaApiClient api;
  final bool isArabic;
  @override
  State<_CommunitiesPage> createState() => _CommunitiesPageState();
}

class _CommunitiesPageState extends State<_CommunitiesPage> {
  late Future<Map<String, dynamic>> _communities;
  @override
  void initState() { super.initState(); _communities = widget.api.listCommunities(); }
  Future<void> _reload() async { setState(() => _communities = widget.api.listCommunities()); await _communities; }
  Future<void> _create() async {
    final name = TextEditingController();
    final slug = TextEditingController();
    final ar = widget.isArabic;
    final accepted = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
      title: Text(ar ? 'إنشاء مجتمع' : 'Create community'),
      content: Column(mainAxisSize: MainAxisSize.min, children: [
        TextField(controller: name, decoration: InputDecoration(labelText: ar ? 'اسم المجتمع' : 'Community name')),
        TextField(controller: slug, decoration: InputDecoration(labelText: ar ? 'المعرّف اللاتيني (مثال: tech-talk)' : 'Slug (e.g. tech-talk)')),
      ]),
      actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: Text(ar ? 'إلغاء' : 'Cancel')), FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(ar ? 'إنشاء' : 'Create'))],
    ));
    if (accepted == true && name.text.trim().isNotEmpty && slug.text.trim().isNotEmpty) {
      try { await widget.api.createCommunity(name: name.text.trim(), slug: slug.text.trim()); await _reload(); }
      catch (e) { if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString()))); }
    }
    name.dispose(); slug.dispose();
  }
  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return FutureBuilder<Map<String, dynamic>>(
      future: _communities,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
        if (snapshot.hasError) return _ErrorPanel(message: snapshot.error.toString(), onRetry: _reload, isArabic: ar);
        final items = snapshot.data?['items'] as List<dynamic>? ?? [];
        return RefreshIndicator(onRefresh: _reload, child: ListView(padding: const EdgeInsets.fromLTRB(14, 14, 14, 28), children: [
          Container(padding: const EdgeInsets.all(18), decoration: BoxDecoration(borderRadius: BorderRadius.circular(22), gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: [Color(0xff243d83), Color(0xff21123e), Color(0xff111020)]), border: Border.all(color: RaizaColors.electricBlue.withValues(alpha: .4))), child: Row(children: [
            Container(width: 46, height: 46, decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), gradient: const LinearGradient(colors: [RaizaColors.electricBlue, RaizaColors.purple])), child: const Icon(Icons.groups_rounded, color: Colors.white, size: 27)),
            const SizedBox(width: 12), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(ar ? 'مجتمعات رايزا' : 'RAIZA COMMUNITIES', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
              Text(ar ? 'اجتمع حول اهتماماتك وابدأ الحوار' : 'Connect around interests and start conversations', style: const TextStyle(color: Colors.white70, fontSize: 11)),
            ])),
          ])),
          const SizedBox(height: 14),
          Align(alignment: AlignmentDirectional.centerEnd, child: FilledButton.icon(onPressed: _create, icon: const Icon(Icons.add), label: Text(ar ? 'إنشاء مجتمع' : 'Create community'))),
          if (items.isEmpty) Padding(padding: const EdgeInsets.only(top: 70), child: Center(child: Text(ar ? 'لا توجد مجتمعات بعد.' : 'No communities yet.'))),
          ...items.map((raw) {
            final item = Map<String, dynamic>.from(raw as Map);
            final count = (item['_count'] as Map?)?['members'] ?? 0;
            return Container(margin: const EdgeInsets.only(top: 10), decoration: BoxDecoration(color: RaizaColors.surface, borderRadius: BorderRadius.circular(18), border: Border.all(color: RaizaColors.border)), child: ListTile(
              contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              leading: Container(width: 46, height: 46, decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), color: RaizaColors.purple.withValues(alpha: .22)), child: const Icon(Icons.forum_rounded, color: RaizaColors.cyan)),
              title: Text((item['name'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
              subtitle: Text('${item['description'] ?? ''}\n$count ${ar ? 'عضو' : 'members'}'),
              isThreeLine: true,
              onTap: () async {
                try {
                  final details = await widget.api.getCommunityDetails(item['id'].toString());
                  if (!context.mounted) return;
                  await Navigator.of(context).push(MaterialPageRoute(
                    builder: (_) => _CommunityDiscussionPage(api: widget.api, community: details, isArabic: ar),
                  ));
                } catch (error) {
                  if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
                }
              },
              trailing: IconButton(icon: const Icon(Icons.group_add_outlined, color: RaizaColors.cyan), onPressed: () async {
                try { final result = await widget.api.joinCommunity(item['id'].toString()); if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(result['status'] == 'PENDING' ? (ar ? 'أُرسل طلب الانضمام.' : 'Join request sent.') : (ar ? 'تم الانضمام.' : 'Joined.')))); await _reload(); }
                catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString()))); }
              }),
            ));
          }),
        ]));
      },
    );
  }
}

class _CommunityDiscussionPage extends StatefulWidget {
  const _CommunityDiscussionPage({required this.api, required this.community, required this.isArabic});
  final RaizaApiClient api;
  final Map<String, dynamic> community;
  final bool isArabic;

  @override
  State<_CommunityDiscussionPage> createState() => _CommunityDiscussionPageState();
}

class _CommunityDiscussionPageState extends State<_CommunityDiscussionPage> {
  final _composer = TextEditingController();
  late Future<Map<String, dynamic>> _posts;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _posts = widget.api.getCommunityPosts(widget.community['id'].toString());
  }

  @override
  void dispose() {
    _composer.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() => _posts = widget.api.getCommunityPosts(widget.community['id'].toString()));
    await _posts;
  }

  Future<void> _publish() async {
    final content = _composer.text.trim();
    if (content.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      await widget.api.createCommunityPost(widget.community['id'].toString(), content);
      _composer.clear();
      await _reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Directionality(
      textDirection: ar ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        appBar: AppBar(
          title: Text((widget.community['name'] ?? '').toString()),
          actions: [
            if (['OWNER', 'ADMIN'].contains((widget.community['membership'] as Map?)?['role']))
              IconButton(
                tooltip: ar ? 'إدارة المجتمع' : 'Manage community',
                icon: const Icon(Icons.manage_accounts_outlined),
                onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                  builder: (_) => _CommunityManagementPage(api: widget.api, community: widget.community, isArabic: ar),
                )),
              ),
          ],
        ),
        body: Column(children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              Expanded(child: TextField(
                controller: _composer,
                minLines: 1,
                maxLines: 4,
                maxLength: 4000,
                decoration: InputDecoration(
                  hintText: ar ? 'شارك فكرة مع أعضاء المجتمع...' : 'Share an idea with the community...',
                  border: const OutlineInputBorder(),
                ),
              )),
              const SizedBox(width: 8),
              IconButton.filled(
                onPressed: _sending ? null : _publish,
                icon: _sending ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send_rounded),
              ),
            ]),
          ),
          Expanded(
            child: FutureBuilder<Map<String, dynamic>>(
              future: _posts,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
                if (snapshot.hasError) return _ErrorPanel(message: snapshot.error.toString(), onRetry: _reload, isArabic: ar);
                final items = snapshot.data?['items'] as List<dynamic>? ?? [];
                if (items.isEmpty) {
                  return RefreshIndicator(
                  onRefresh: _reload,
                  child: ListView(children: [
                    const SizedBox(height: 90),
                    const Icon(Icons.forum_outlined, size: 48, color: RaizaColors.cyan),
                    const SizedBox(height: 12),
                    Center(child: Text(ar ? 'لا توجد نقاشات بعد. ابدأ الحوار.' : 'No discussions yet. Start the conversation.')),
                  ]),
                );
                }
                return RefreshIndicator(
                  onRefresh: _reload,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(12),
                    itemCount: items.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (context, index) {
                      final post = Map<String, dynamic>.from(items[index] as Map);
                      final author = Map<String, dynamic>.from(post['author'] as Map? ?? {});
                      return Card(
                        color: RaizaColors.surface,
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text((author['displayName'] ?? author['username'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
                            if ((author['username'] ?? '').toString().isNotEmpty)
                              Text('@${author['username']}', style: Theme.of(context).textTheme.bodySmall),
                            const SizedBox(height: 10),
                            Text((post['content'] ?? '').toString()),
                            const SizedBox(height: 8),
                            Text((post['createdAt'] ?? '').toString(), style: Theme.of(context).textTheme.bodySmall),
                            Align(
                              alignment: AlignmentDirectional.centerEnd,
                              child: TextButton.icon(
                                onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                                  builder: (_) => _CommunityCommentsPage(
                                    api: widget.api,
                                    communityId: widget.community['id'].toString(),
                                    post: post,
                                    isArabic: ar,
                                  ),
                                )),
                                icon: const Icon(Icons.mode_comment_outlined, size: 18),
                                label: Text(ar ? 'التعليقات والردود' : 'Comments & replies'),
                              ),
                            ),
                          ]),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
        ]),
      ),
    );
  }
}

class _CommunityCommentsPage extends StatefulWidget {
  const _CommunityCommentsPage({required this.api, required this.communityId, required this.post, required this.isArabic});
  final RaizaApiClient api;
  final String communityId;
  final Map<String, dynamic> post;
  final bool isArabic;

  @override
  State<_CommunityCommentsPage> createState() => _CommunityCommentsPageState();
}

class _CommunityCommentsPageState extends State<_CommunityCommentsPage> {
  final _composer = TextEditingController();
  late Future<Map<String, dynamic>> _comments;
  String? _replyTo;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _comments = _load();
  }

  Future<Map<String, dynamic>> _load() => widget.api.getCommunityComments(
    widget.communityId, widget.post['id'].toString(),
  );

  Future<void> _reload() async {
    setState(() => _comments = _load());
    await _comments;
  }

  Future<void> _send() async {
    final content = _composer.text.trim();
    if (content.isEmpty || _busy) return;
    setState(() => _busy = true);
    try {
      await widget.api.createCommunityComment(
        widget.communityId, widget.post['id'].toString(), content, parentId: _replyTo,
      );
      _composer.clear();
      setState(() => _replyTo = null);
      await _reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _composer.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Directionality(
      textDirection: ar ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        appBar: AppBar(title: Text(ar ? 'التعليقات والردود' : 'Comments & replies')),
        body: Column(children: [
          Expanded(
            child: FutureBuilder<Map<String, dynamic>>(
              future: _comments,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
                if (snapshot.hasError) return _ErrorPanel(message: snapshot.error.toString(), onRetry: _reload, isArabic: ar);
                final items = snapshot.data?['items'] as List<dynamic>? ?? [];
                if (items.isEmpty) return Center(child: Text(ar ? 'لا توجد تعليقات بعد.' : 'No comments yet.'));
                return RefreshIndicator(
                  onRefresh: _reload,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(12),
                    itemCount: items.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 6),
                    itemBuilder: (context, index) {
                      final item = Map<String, dynamic>.from(items[index] as Map);
                      final author = Map<String, dynamic>.from(item['author'] as Map? ?? {});
                      final isReply = item['parentId'] != null;
                      return Card(
                        margin: EdgeInsetsDirectional.only(start: isReply ? 28 : 0),
                        color: RaizaColors.surface,
                        child: ListTile(
                          title: Text((author['displayName'] ?? author['username'] ?? '').toString(),
                            style: const TextStyle(fontWeight: FontWeight.w700)),
                          subtitle: Text((item['content'] ?? '').toString()),
                          trailing: IconButton(
                            tooltip: ar ? 'رد' : 'Reply',
                            icon: const Icon(Icons.reply_rounded, color: RaizaColors.cyan),
                            onPressed: () {
                              setState(() => _replyTo = item['id'].toString());
                              FocusScope.of(context).requestFocus(FocusNode());
                            },
                          ),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
          if (_replyTo != null)
            Padding(
              padding: const EdgeInsetsDirectional.fromSTEB(12, 0, 12, 4),
              child: Row(children: [
                Expanded(child: Text(ar ? 'تكتب رداً على تعليق' : 'Replying to a comment')),
                IconButton(onPressed: () => setState(() => _replyTo = null), icon: const Icon(Icons.close)),
              ]),
            ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(children: [
                Expanded(child: TextField(
                  controller: _composer,
                  minLines: 1,
                  maxLines: 3,
                  maxLength: 1000,
                  decoration: InputDecoration(
                    hintText: ar ? 'اكتب تعليقاً...' : 'Write a comment...',
                    border: const OutlineInputBorder(),
                  ),
                )),
                const SizedBox(width: 8),
                IconButton.filled(
                  onPressed: _busy ? null : _send,
                  icon: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send_rounded),
                ),
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}

class _CreatePostPage extends StatefulWidget {
  const _CreatePostPage({required this.api, required this.isArabic});
  final RaizaApiClient api;
  final bool isArabic;
  @override
  State<_CreatePostPage> createState() => _CreatePostPageState();
}

class _CreatePostPageState extends State<_CreatePostPage> {
  final _content = TextEditingController();
  bool _busy = false;
  String? _message;
  XFile? _selectedFile;
  String? _selectedKind;
  String? _selectedMime;
  String _ageRating = 'ALL_AGES';
  final _picker = ImagePicker();
  @override
  void dispose() { _content.dispose(); super.dispose(); }
  Future<void> _pickMedia(bool video) async {
    final file = video
        ? await _picker.pickVideo(source: ImageSource.gallery)
        : await _picker.pickImage(source: ImageSource.gallery, imageQuality: 92);
    if (file == null || !mounted) return;
    final mime = lookupMimeType(file.name) ?? (video ? 'video/mp4' : 'image/jpeg');
    setState(() {
      _selectedFile = file;
      _selectedKind = video ? 'VIDEO' : 'IMAGE';
      _selectedMime = mime;
      _message = null;
    });
  }
  Future<void> _publish() async {
    if (_content.text.trim().isEmpty && _selectedFile == null) return;
    setState(() { _busy = true; _message = null; });
    try {
      if (_selectedFile != null && _selectedKind != null && _selectedMime != null) {
        await widget.api.uploadAndCreatePost(
          file: _selectedFile!,
          kind: _selectedKind!,
          mimeType: _selectedMime!,
          content: _content.text.trim(),
          ageRating: _ageRating,
        );
      } else {
        await widget.api.createPost(_content.text.trim(), ageRating: _ageRating);
      }
      _content.clear();
      setState(() {
        _selectedFile = null;
        _selectedKind = null;
        _selectedMime = null;
        _message = widget.isArabic ? 'نُشر المحتوى بنجاح.' : 'Post published.';
      });
    } catch (e) { setState(() => _message = e.toString()); }
    finally { if (mounted) { setState(() => _busy = false); } }
  }
  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return ListView(padding: const EdgeInsets.fromLTRB(16, 18, 16, 30), children: [
      Container(padding: const EdgeInsets.all(18), decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: [Color(0xff253b80), Color(0xff21113f), Color(0xff111020)]),
        border: Border.all(color: RaizaColors.electricBlue.withValues(alpha: .4))),
        child: Row(children: [
          Container(width: 48, height: 48, decoration: BoxDecoration(borderRadius: BorderRadius.circular(15), gradient: const LinearGradient(colors: [RaizaColors.electricBlue, RaizaColors.purple])),
            child: const Icon(Icons.edit_note_rounded, color: Colors.white, size: 29)),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(ar ? 'مساحة التعبير' : 'YOUR CREATION SPACE', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
            Text(ar ? 'شارك فكرة تستحق أن تُرى.' : 'Share something worth seeing.', style: const TextStyle(color: Colors.white70, fontSize: 12)),
          ])),
        ])),
      const SizedBox(height: 18),
      Text(ar ? 'أنشئ منشوراً' : 'Create a post', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900)),
      const SizedBox(height: 12),
      Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: RaizaColors.surface, borderRadius: BorderRadius.circular(19), border: Border.all(color: RaizaColors.border)),
        child: TextField(controller: _content, minLines: 6, maxLines: 12, maxLength: 2200, decoration: InputDecoration(filled: false, border: InputBorder.none, hintText: ar ? 'ما الذي تريد مشاركته؟' : 'What would you like to share?', hintMaxLines: 2)),
      ),
      const SizedBox(height: 12),
      DropdownButtonFormField<String>(
        value: _ageRating,
        decoration: InputDecoration(labelText: ar ? 'التصنيف العمري' : 'Age rating', border: const OutlineInputBorder()),
        items: [
          DropdownMenuItem(value: 'ALL_AGES', child: Text(ar ? 'مناسب للجميع' : 'All ages')),
          DropdownMenuItem(value: 'TEEN_13_PLUS', child: Text(ar ? '13 سنة فأكثر' : '13+')),
          DropdownMenuItem(value: 'ADULT_18_PLUS', child: Text(ar ? '18 سنة فأكثر (يتطلب تحققاً مستقلاً)' : '18+ (independent verification required)')),
        ],
        onChanged: _busy ? null : (value) { if (value != null) setState(() => _ageRating = value); },
      ),
      const SizedBox(height: 12),
      if (_selectedFile != null)
        ListTile(
          contentPadding: EdgeInsets.zero,
          leading: Icon(_selectedKind == 'VIDEO' ? Icons.videocam : Icons.image, color: RaizaColors.cyan),
          title: Text(_selectedFile!.name, maxLines: 1, overflow: TextOverflow.ellipsis),
          trailing: IconButton(onPressed: _busy ? null : () => setState(() { _selectedFile = null; _selectedKind = null; _selectedMime = null; }), icon: const Icon(Icons.close)),
        ),
      Wrap(spacing: 10, children: [
        OutlinedButton.icon(onPressed: _busy ? null : () => _pickMedia(false), icon: const Icon(Icons.image_outlined), label: Text(ar ? 'إضافة صورة' : 'Add image')),
        OutlinedButton.icon(onPressed: _busy ? null : () => _pickMedia(true), icon: const Icon(Icons.video_library_outlined), label: Text(ar ? 'إضافة فيديو' : 'Add video')),
      ]),
      const SizedBox(height: 12),
      FilledButton.icon(onPressed: _busy ? null : _publish, icon: const Icon(Icons.publish), label: Text(_busy ? (ar ? 'جارٍ النشر...' : 'Publishing...') : (ar ? 'نشر' : 'Publish'))),
      if (_message != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_message!)),
      Padding(padding: const EdgeInsets.only(top: 18), child: Text(ar ? 'رفع الصور والفيديوهات إلى التخزين والمعالجة متصلان. المحتوى المصنف 18+ يتطلب تحققاً مستقلاً من العمر.' : 'Image/video upload and processing are connected. Adult-rated posts require independent age verification.', style: Theme.of(context).textTheme.bodySmall)),
    ]);
  }
}

class _ProfilePage extends StatefulWidget {
  const _ProfilePage({required this.api, required this.isArabic, required this.onLogout});
  final RaizaApiClient api;
  final bool isArabic;
  final Future<void> Function() onLogout;
  @override
  State<_ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<_ProfilePage> {
  late Future<Map<String, dynamic>> _profile;
  @override
  void initState() { super.initState(); _profile = widget.api.getProfile(); }
  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _profile,
    builder: (context, snapshot) {
      final ar = widget.isArabic;
      if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
      if (snapshot.hasError) return _ErrorPanel(message: snapshot.error.toString(), onRetry: () async { setState(() => _profile = widget.api.getProfile()); }, isArabic: ar);
      final user = Map<String, dynamic>.from((snapshot.data?['user'] as Map?) ?? snapshot.data ?? {});
      final displayName = (user['displayName'] ?? user['username'] ?? 'RAIZA').toString();
      return ListView(padding: const EdgeInsets.fromLTRB(14, 14, 14, 28), children: [
        Container(
          padding: const EdgeInsets.fromLTRB(18, 22, 18, 18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(23),
            gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft,
              colors: [Color(0xff243d85), Color(0xff21113f), Color(0xff111020)]),
            border: Border.all(color: RaizaColors.electricBlue.withValues(alpha: .4)),
          ),
          child: Column(children: [
            Align(alignment: AlignmentDirectional.centerEnd,
              child: Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(color: RaizaColors.cyan.withValues(alpha: .12), borderRadius: BorderRadius.circular(30)),
                child: Text(ar ? 'ملفي الشخصي' : 'MY PROFILE', style: const TextStyle(color: RaizaColors.cyan, fontSize: 10, fontWeight: FontWeight.w900, letterSpacing: .8)))),
            const SizedBox(height: 7),
            Container(width: 88, height: 88, padding: const EdgeInsets.all(3),
              decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(colors: [RaizaColors.cyan, RaizaColors.electricBlue, RaizaColors.purple])),
              child: CircleAvatar(backgroundColor: RaizaColors.surfaceRaised,
                child: Text(displayName.substring(0, 1).toUpperCase(), style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w900, color: Colors.white)))),
            const SizedBox(height: 12),
            Text(displayName, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900)),
            Text('@${user['username'] ?? ''}', textAlign: TextAlign.center, style: const TextStyle(color: Colors.white70)),
            const SizedBox(height: 12),
            Container(padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
              decoration: BoxDecoration(color: Colors.white.withValues(alpha: .08), borderRadius: BorderRadius.circular(30)),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.verified_user_rounded, size: 14, color: RaizaColors.cyan),
                const SizedBox(width: 6),
                Text((user['status'] ?? (ar ? 'حساب نشط' : 'Active account')).toString(), style: const TextStyle(fontSize: 11, color: Colors.white)),
              ])),
          ]),
        ),
        const SizedBox(height: 17),
        Text(ar ? 'إدارة الحساب' : 'ACCOUNT', style: const TextStyle(color: RaizaColors.cyan, fontSize: 11, fontWeight: FontWeight.w900, letterSpacing: 1.1)),
        const SizedBox(height: 8),
        ListTile(leading: const Icon(Icons.verified_user_outlined), title: Text(ar ? 'حالة الحساب' : 'Account status'), subtitle: Text((user['status'] ?? (ar ? 'نشط' : 'Active')).toString())),
        if (user['role'] == 'ADMIN' || user['role'] == 'MODERATOR')
          ListTile(
            leading: const Icon(Icons.shield_outlined, color: RaizaColors.cyan),
            title: Text(ar ? 'مراجعة المحتوى' : 'Content moderation'),
            subtitle: Text(ar ? 'مراجعة إشارات البريد المزعج الآلية' : 'Review automated spam signals'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(MaterialPageRoute(
              builder: (_) => ModerationScreen(api: widget.api, isArabic: ar),
            )),
          ),
        if (user['role'] == 'ADMIN')
          ListTile(
            leading: const Icon(Icons.admin_panel_settings_outlined, color: RaizaColors.cyan),
            title: Text(ar ? 'تحليلات الإدارة' : 'Admin analytics'),
            subtitle: Text(ar ? 'مؤشرات المنصة والوسائط والإشراف' : 'Platform, media and moderation metrics'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(MaterialPageRoute(
              builder: (_) => AdminAnalyticsScreen(api: widget.api, isArabic: ar),
            )),
          ),
        ListTile(
          leading: const Icon(Icons.person_add_alt_1_outlined, color: RaizaColors.cyan),
          title: Text(ar ? 'طلبات المتابعة' : 'Follow requests'),
          subtitle: Text(ar ? 'قبول أو رفض طلبات الحساب الخاص' : 'Accept or reject private-account follow requests'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => _FollowRequestsPage(api: widget.api, isArabic: ar),
          )),
        ),
        ListTile(
          leading: const Icon(Icons.edit_outlined, color: RaizaColors.cyan),
          title: Text(ar ? 'تعديل الملف الشخصي' : 'Edit profile'),
          subtitle: Text(ar ? 'الاسم والنبذة والخصوصية' : 'Name, bio and privacy'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => ProfileSettingsScreen(api: widget.api, isArabic: ar),
          )),
        ),
        ListTile(
          leading: const Icon(Icons.lock_outline, color: RaizaColors.cyan),
          title: Text(ar ? 'تغيير كلمة المرور' : 'Change password'),
          subtitle: Text(ar ? 'تأمين الحساب وإبطال الجلسات الأخرى' : 'Secure your account and revoke other sessions'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => PasswordChangeScreen(api: widget.api, isArabic: ar, onSessionRevoked: () { unawaited(widget.onLogout()); }),
          )),
        ),
        ListTile(
          leading: const Icon(Icons.devices_outlined, color: RaizaColors.cyan),
          title: Text(ar ? 'الجلسات النشطة' : 'Active sessions'),
          subtitle: Text(ar ? 'مراجعة الأجهزة وإلغاء الجلسات' : 'Review devices and revoke sessions'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => SessionsScreen(api: widget.api, isArabic: ar),
          )),
        ),
        ListTile(
          leading: const Icon(Icons.verified_user_outlined, color: RaizaColors.cyan),
          title: Text(ar ? 'الفئة العمرية' : 'Age assessment'),
          subtitle: Text(ar ? 'إدارة تصريح العمر وحماية المحتوى' : 'Manage age declaration and content access'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => AgeAssessmentScreen(api: widget.api, isArabic: ar),
          )),
        ),
        ListTile(
          leading: const Icon(Icons.storefront_outlined, color: RaizaColors.cyan),
          title: Text(ar ? 'السوق الرقمي' : 'Marketplace'),
          subtitle: Text(ar ? 'المنتجات الرقمية والشراء بوحدات RZC' : 'Digital products and RZC purchases'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => MarketplaceScreen(api: widget.api, isArabic: ar),
          )),
        ),
        ListTile(
          leading: const Icon(Icons.forum_outlined, color: RaizaColors.cyan),
          title: Text(ar ? 'الرسائل' : 'Messages'),
          subtitle: Text(ar ? 'المحادثات والرسائل المباشرة' : 'Direct conversations and messages'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => MessagesScreen(api: widget.api, isArabic: ar),
          )),
        ),
        ListTile(
          leading: const Icon(Icons.account_balance_wallet_outlined, color: RaizaColors.cyan),
          title: Text(ar ? 'المحفظة' : 'Wallet'),
          subtitle: Text(ar ? 'أرصدة RZC وRAIZA CASH' : 'RZC and RAIZA CASH balances'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => WalletScreen(api: widget.api, isArabic: ar),
          )),
        ),
        ListTile(
          leading: const Icon(Icons.insights_outlined, color: RaizaColors.cyan),
          title: Text(ar ? 'استوديو المبدعين' : 'Creator Studio'),
          subtitle: Text(ar ? 'إحصاءات المحتوى والجمهور' : 'Content and audience analytics'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => CreatorStudioScreen(api: widget.api, isArabic: ar),
          )),
        ),
        const SizedBox(height: 20),
        OutlinedButton.icon(onPressed: widget.onLogout, icon: const Icon(Icons.logout), label: Text(ar ? 'تسجيل الخروج' : 'Sign out')),
      ]);
    },
  );
}

class _ErrorPanel extends StatelessWidget {
  const _ErrorPanel({required this.message, required this.onRetry, required this.isArabic});
  final String message;
  final Future<void> Function() onRetry;
  final bool isArabic;
  @override
  Widget build(BuildContext context) => Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [
    const Icon(Icons.cloud_off_outlined, size: 42, color: RaizaColors.cyan),
    const SizedBox(height: 12),
    Text(isArabic ? 'تعذر تحميل البيانات' : 'Could not load data', style: const TextStyle(fontWeight: FontWeight.w800)),
    const SizedBox(height: 8),
    Text(message, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
    const SizedBox(height: 16),
    OutlinedButton(onPressed: onRetry, child: Text(isArabic ? 'إعادة المحاولة' : 'Retry')),
  ])));
}


class _FollowRequestsPage extends StatefulWidget {
  const _FollowRequestsPage({required this.api, required this.isArabic});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<_FollowRequestsPage> createState() => _FollowRequestsPageState();
}

class _FollowRequestsPageState extends State<_FollowRequestsPage> {
  late Future<Map<String, dynamic>> _requests;
  final Set<String> _busy = {};

  @override
  void initState() {
    super.initState();
    _requests = widget.api.getFollowRequests();
  }

  Future<void> _reload() async {
    setState(() => _requests = widget.api.getFollowRequests());
    await _requests;
  }

  Future<void> _respond(String id, bool accept) async {
    setState(() => _busy.add(id));
    try {
      await widget.api.respondToFollowRequest(id, accept: accept);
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
      appBar: AppBar(title: Text(ar ? 'طلبات المتابعة' : 'Follow requests'), actions: [IconButton(onPressed: _reload, icon: const Icon(Icons.refresh))]),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _requests,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snapshot.hasError) return Center(child: Padding(padding: const EdgeInsets.all(20), child: Text(snapshot.error.toString())));
          final items = snapshot.data?['items'] as List<dynamic>? ?? [];
          if (items.isEmpty) return Center(child: Text(ar ? 'لا توجد طلبات متابعة معلّقة.' : 'No pending follow requests.'));
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.separated(
              padding: const EdgeInsets.all(12),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (context, index) {
                final item = Map<String, dynamic>.from(items[index] as Map);
                final user = Map<String, dynamic>.from(item['follower'] as Map? ?? {});
                final id = user['id'].toString();
                return Card(
                  color: RaizaColors.surface,
                  child: ListTile(
                    title: Text((user['displayName'] ?? user['username'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('@${user['username'] ?? ''}'),
                    trailing: _busy.contains(id)
                      ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2))
                      : Wrap(
                          spacing: 0,
                          children: [
                            IconButton(tooltip: ar ? 'قبول' : 'Accept', onPressed: () => _respond(id, true), icon: const Icon(Icons.check_circle_outline, color: RaizaColors.cyan)),
                            IconButton(tooltip: ar ? 'رفض' : 'Reject', onPressed: () => _respond(id, false), icon: const Icon(Icons.close_rounded)),
                          ],
                        ),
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


class _PublicProfilePage extends StatefulWidget {
  const _PublicProfilePage({required this.api, required this.userId, required this.isArabic});
  final RaizaApiClient api;
  final String userId;
  final bool isArabic;

  @override
  State<_PublicProfilePage> createState() => _PublicProfilePageState();
}

class _PublicProfilePageState extends State<_PublicProfilePage> {
  late Future<List<Map<String, dynamic>>> _data;
  bool _busy = false;
  bool _loadingMore = false;

  @override
  void initState() {
    super.initState();
    _data = _load();
  }

  Future<List<Map<String, dynamic>>> _load() async {
    final results = await Future.wait([
      widget.api.getUserProfile(widget.userId),
      widget.api.getFollowStatus(widget.userId),
      widget.api.getUserPosts(widget.userId),
    ]);
    return results;
  }

  Future<void> _reload() async {
    setState(() => _data = _load());
    await _data;
  }

  Future<void> _loadMore(String cursor) async {
    if (_loadingMore) return;
    setState(() => _loadingMore = true);
    try {
      final nextPage = await widget.api.getUserPosts(widget.userId, cursor: cursor);
      final current = await _data;
      final updated = List<Map<String, dynamic>>.from(current);
      final previousPosts = Map<String, dynamic>.from(updated[2]);
      final existingItems = List<dynamic>.from(previousPosts['items'] as List? ?? const []);
      final nextItems = List<dynamic>.from(nextPage['items'] as List? ?? const []);
      updated[2] = {
        ...previousPosts,
        ...nextPage,
        'items': [...existingItems, ...nextItems],
      };
      if (mounted) setState(() => _data = Future.value(updated));
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(error.toString())),
        );
      }
    } finally {
      if (mounted) setState(() => _loadingMore = false);
    }
  }

  Future<void> _toggleFollow(String status) async {
    setState(() => _busy = true);
    try {
      if (status == 'ACCEPTED' || status == 'PENDING') {
        await widget.api.unfollowUser(widget.userId);
      } else {
        await widget.api.followUser(widget.userId);
      }
      await _reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Directionality(
      textDirection: ar ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        appBar: AppBar(title: Text(ar ? 'الملف الشخصي' : 'Profile')),
        body: FutureBuilder<List<Map<String, dynamic>>>(
          future: _data,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
            if (snapshot.hasError) return Center(child: Padding(padding: const EdgeInsets.all(20), child: Text(snapshot.error.toString())));
            final user = snapshot.data![0];
            final follow = snapshot.data![1];
            final postPage = snapshot.data![2];
            final posts = postPage['items'] as List<dynamic>? ?? [];
            final status = (follow['status'] ?? 'NONE').toString();
            final counts = Map<String, dynamic>.from(user['_count'] as Map? ?? {});
            return ListView(
              padding: const EdgeInsets.all(20),
              children: [
                const CircleAvatar(radius: 42, backgroundColor: RaizaColors.surface, child: Icon(Icons.person, size: 42, color: RaizaColors.cyan)),
                const SizedBox(height: 14),
                Text((user['displayName'] ?? '').toString(), textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                Text('@${user['username'] ?? ''}', textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
                if ((user['bio'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Text(user['bio'].toString(), textAlign: TextAlign.center)),
                const SizedBox(height: 20),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    _ProfileCount(value: counts['posts'] ?? 0, label: ar ? 'منشور' : 'Posts'),
                    _ProfileCount(value: counts['followers'] ?? 0, label: ar ? 'متابعون' : 'Followers', onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => _ConnectionsPage(api: widget.api, userId: widget.userId, followers: true, isArabic: ar)))),
                    _ProfileCount(value: counts['following'] ?? 0, label: ar ? 'يتابع' : 'Following', onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => _ConnectionsPage(api: widget.api, userId: widget.userId, followers: false, isArabic: ar)))),
                  ],
                ),
                const SizedBox(height: 20),
                FilledButton.icon(
                    onPressed: _busy ? null : () => _toggleFollow(status),
                    icon: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Icon(status == 'ACCEPTED' ? Icons.person_remove_outlined : status == 'PENDING' ? Icons.hourglass_top_rounded : Icons.person_add_alt_1),
                    label: Text(status == 'ACCEPTED'
                      ? (ar ? 'إلغاء المتابعة' : 'Unfollow')
                      : status == 'PENDING'
                        ? (ar ? 'إلغاء طلب المتابعة' : 'Cancel request')
                        : (ar ? 'متابعة' : 'Follow')),
                  ),
                const SizedBox(height: 22),
                Text(ar ? 'المنشورات' : 'Posts', style: const TextStyle(fontWeight: FontWeight.w800, color: RaizaColors.cyan)),
                if (posts.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 22),
                    child: Center(child: Text(ar ? 'لا توجد منشورات متاحة.' : 'No posts available.')),
                  ),
                ...posts.map((raw) {
                  final post = Map<String, dynamic>.from(raw as Map);
                  final counts = Map<String, dynamic>.from(post['_count'] as Map? ?? {});
                  final media = post['mediaAsset'] as Map?;
                  return Card(
                    color: RaizaColors.surface,
                    margin: const EdgeInsets.only(top: 10),
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        if ((post['content'] ?? '').toString().isNotEmpty)
                          Text(post['content'].toString(), style: Theme.of(context).textTheme.bodyLarge),
                        if (media != null) Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: Row(children: [
                            const Icon(Icons.perm_media_outlined, color: RaizaColors.cyan, size: 18),
                            const SizedBox(width: 6),
                            Text(ar ? 'مرفق وسائط' : 'Media attachment', style: Theme.of(context).textTheme.bodySmall),
                          ]),
                        ),
                        const SizedBox(height: 10),
                        Row(children: [
                          const Icon(Icons.favorite_border, size: 16, color: RaizaColors.cyan),
                          const SizedBox(width: 4),
                          Text('${counts['reactions'] ?? 0}'),
                          const SizedBox(width: 14),
                          const Icon(Icons.mode_comment_outlined, size: 16, color: RaizaColors.cyan),
                          const SizedBox(width: 4),
                          Text('${counts['comments'] ?? 0}'),
                          const SizedBox(width: 14),
                          const Icon(Icons.visibility_outlined, size: 16, color: RaizaColors.cyan),
                          const SizedBox(width: 4),
                          Text('${counts['views'] ?? 0}'),
                          const Spacer(),
                          Text((post['createdAt'] ?? '').toString().split('T').first, style: Theme.of(context).textTheme.bodySmall),
                        ]),
                      ]),
                    ),
                  );
                }),
                if ((postPage['nextCursor'] ?? '').toString().isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 14),
                    child: Center(
                      child: OutlinedButton(
                        onPressed: _loadingMore
                            ? null
                            : () => _loadMore(postPage['nextCursor'].toString()),
                        child: _loadingMore
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : Text(ar ? 'تحميل المزيد' : 'Load more'),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ProfileCount extends StatelessWidget {
  const _ProfileCount({required this.value, required this.label, this.onTap});
  final Object value;
  final String label;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => InkWell(
    onTap: onTap,
    borderRadius: BorderRadius.circular(12),
    child: Padding(
      padding: const EdgeInsets.all(8),
      child: Column(children: [
        Text(value.toString(), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: RaizaColors.cyan)),
        Text(label, style: Theme.of(context).textTheme.bodySmall),
      ]),
    ),
  );
}

class _ConnectionsPage extends StatefulWidget {
  const _ConnectionsPage({required this.api, required this.userId, required this.followers, required this.isArabic});
  final RaizaApiClient api;
  final String userId;
  final bool followers;
  final bool isArabic;

  @override
  State<_ConnectionsPage> createState() => _ConnectionsPageState();
}

class _ConnectionsPageState extends State<_ConnectionsPage> {
  late Future<Map<String, dynamic>> _connections;

  @override
  void initState() {
    super.initState();
    _connections = _load();
  }

  Future<Map<String, dynamic>> _load() => widget.followers
    ? widget.api.getFollowers(widget.userId)
    : widget.api.getFollowing(widget.userId);

  Future<void> _reload() async {
    setState(() => _connections = _load());
    await _connections;
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(widget.followers ? (ar ? 'المتابعون' : 'Followers') : (ar ? 'يتابع' : 'Following'))),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _connections,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snapshot.hasError) return Center(child: Padding(padding: const EdgeInsets.all(20), child: Text(snapshot.error.toString())));
          final items = snapshot.data?['items'] as List<dynamic>? ?? [];
          if (items.isEmpty) return Center(child: Text(ar ? 'القائمة فارغة.' : 'This list is empty.'));
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.builder(
              itemCount: items.length,
              itemBuilder: (context, index) {
                final item = Map<String, dynamic>.from(items[index] as Map);
                final user = Map<String, dynamic>.from(item['user'] as Map? ?? {});
                return ListTile(
                  leading: const CircleAvatar(child: Icon(Icons.person_outline)),
                  title: Text((user['displayName'] ?? '').toString()),
                  subtitle: Text('@${user['username'] ?? ''}'),
                );
              },
            ),
          );
        },
      ),
    );
  }
}


class _CommunityManagementPage extends StatefulWidget {
  const _CommunityManagementPage({required this.api, required this.community, required this.isArabic});
  final RaizaApiClient api;
  final Map<String, dynamic> community;
  final bool isArabic;

  @override
  State<_CommunityManagementPage> createState() => _CommunityManagementPageState();
}

class _CommunityManagementPageState extends State<_CommunityManagementPage> with SingleTickerProviderStateMixin {
  late final TabController _tabs = TabController(length: 2, vsync: this);
  late Future<Map<String, dynamic>> _members;
  late Future<Map<String, dynamic>> _requests;
  final Set<String> _busy = {};

  String get _communityId => widget.community['id'].toString();
  String get _actorRole => ((widget.community['membership'] as Map?)?['role'] ?? '').toString();

  @override
  void initState() {
    super.initState();
    _members = widget.api.getCommunityMembers(_communityId);
    _requests = widget.api.getCommunityJoinRequests(_communityId);
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() {
      _members = widget.api.getCommunityMembers(_communityId);
      _requests = widget.api.getCommunityJoinRequests(_communityId);
    });
    await Future.wait([_members, _requests]);
  }

  Future<void> _approve(String memberId) async {
    setState(() => _busy.add(memberId));
    try {
      await widget.api.approveCommunityJoinRequest(_communityId, memberId);
      await _reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => _busy.remove(memberId));
    }
  }

  Future<void> _manageMember(String memberId, String role) async {
    if (role == 'REMOVE') {
      final accepted = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(widget.isArabic ? 'إزالة العضو؟' : 'Remove member?'),
          content: Text(widget.isArabic ? 'سيُزال هذا الحساب من المجتمع.' : 'This account will be removed from the community.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context, false), child: Text(widget.isArabic ? 'إلغاء' : 'Cancel')),
            FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(widget.isArabic ? 'إزالة' : 'Remove')),
          ],
        ),
      );
      if (accepted != true) return;
    }
    setState(() => _busy.add(memberId));
    try {
      if (role == 'REMOVE') {
        await widget.api.removeCommunityMember(_communityId, memberId);
      } else {
        await widget.api.setCommunityMemberRole(_communityId, memberId, role);
      }
      await _reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => _busy.remove(memberId));
    }
  }

  Widget _buildRequests(bool ar) => FutureBuilder<Map<String, dynamic>>(
    future: _requests,
    builder: (context, snapshot) {
      if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
      if (snapshot.hasError) return Center(child: Padding(padding: const EdgeInsets.all(20), child: Text(snapshot.error.toString())));
      final items = snapshot.data?['items'] as List<dynamic>? ?? [];
      if (items.isEmpty) return Center(child: Text(ar ? 'لا توجد طلبات انضمام معلّقة.' : 'No pending join requests.'));
      return RefreshIndicator(
        onRefresh: _reload,
        child: ListView.builder(
          padding: const EdgeInsets.all(12),
          itemCount: items.length,
          itemBuilder: (context, index) {
            final row = Map<String, dynamic>.from(items[index] as Map);
            final user = Map<String, dynamic>.from(row['user'] as Map? ?? {});
            final id = user['id'].toString();
            return Card(
              color: RaizaColors.surface,
              child: ListTile(
                title: Text((user['displayName'] ?? user['username'] ?? '').toString()),
                subtitle: Text('@${user['username'] ?? ''}'),
                trailing: _busy.contains(id)
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2))
                  : IconButton(tooltip: ar ? 'قبول الطلب' : 'Approve request', icon: const Icon(Icons.check_circle_outline, color: RaizaColors.cyan), onPressed: () => _approve(id)),
              ),
            );
          },
        ),
      );
    },
  );

  Widget _buildMembers(bool ar) => FutureBuilder<Map<String, dynamic>>(
    future: _members,
    builder: (context, snapshot) {
      if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
      if (snapshot.hasError) return Center(child: Padding(padding: const EdgeInsets.all(20), child: Text(snapshot.error.toString())));
      final items = snapshot.data?['items'] as List<dynamic>? ?? [];
      if (items.isEmpty) return Center(child: Text(ar ? 'لا يوجد أعضاء.' : 'No members.'));
      return RefreshIndicator(
        onRefresh: _reload,
        child: ListView.builder(
          padding: const EdgeInsets.all(12),
          itemCount: items.length,
          itemBuilder: (context, index) {
            final row = Map<String, dynamic>.from(items[index] as Map);
            final user = Map<String, dynamic>.from(row['user'] as Map? ?? {});
            final id = user['id'].toString();
            final role = (row['role'] ?? 'MEMBER').toString();
            final isOwner = role == 'OWNER';
            return Card(
              color: RaizaColors.surface,
              child: ListTile(
                title: Text((user['displayName'] ?? user['username'] ?? '').toString()),
                subtitle: Text('@${user['username'] ?? ''} · $role'),
                trailing: isOwner || _busy.contains(id)
                  ? null
                  : PopupMenuButton<String>(
                      tooltip: ar ? 'إدارة العضو' : 'Manage member',
                      onSelected: (value) => _manageMember(id, value),
                      itemBuilder: (_) => [
                        PopupMenuItem(value: 'MEMBER', child: Text(ar ? 'تعيين عضواً' : 'Set as member')),
                        PopupMenuItem(value: 'MODERATOR', child: Text(ar ? 'تعيين مشرفاً' : 'Set as moderator')),
                        if (_actorRole == 'OWNER') PopupMenuItem(value: 'ADMIN', child: Text(ar ? 'تعيين مديراً' : 'Set as admin')),
                        PopupMenuItem(value: 'REMOVE', child: Text(ar ? 'إزالة من المجتمع' : 'Remove from community')),
                      ],
                    ),
              ),
            );
          },
        ),
      );
    },
  );

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Directionality(
      textDirection: ar ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        appBar: AppBar(
          title: Text(ar ? 'إدارة المجتمع' : 'Community management'),
          bottom: TabBar(
            controller: _tabs,
            tabs: [
              Tab(text: ar ? 'طلبات الانضمام' : 'Join requests'),
              Tab(text: ar ? 'الأعضاء' : 'Members'),
            ],
          ),
          actions: [IconButton(onPressed: _reload, icon: const Icon(Icons.refresh))],
        ),
        body: TabBarView(
          controller: _tabs,
          children: [_buildRequests(ar), _buildMembers(ar)],
        ),
      ),
    );
  }
}
