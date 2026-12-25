// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';

class CreatorStudioScreen extends StatefulWidget {
  const CreatorStudioScreen({required this.api, required this.isArabic, super.key});

  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<CreatorStudioScreen> createState() => _CreatorStudioScreenState();
}

class _CreatorStudioScreenState extends State<CreatorStudioScreen> {
  late Future<Map<String, dynamic>> _overview;

  @override
  void initState() {
    super.initState();
    _overview = widget.api.getCreatorOverview();
  }

  Future<void> _reload() async {
    setState(() => _overview = widget.api.getCreatorOverview());
    await _overview;
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'استوديو المبدعين' : 'Creator Studio')),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _overview,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Text(snapshot.error.toString(), textAlign: TextAlign.center),
                const SizedBox(height: 12),
                OutlinedButton(onPressed: _reload, child: Text(ar ? 'إعادة المحاولة' : 'Retry')),
              ]),
            );
          }
          final data = snapshot.data ?? {};
          final audience = Map<String, dynamic>.from(data['audience'] as Map? ?? {});
          final content = Map<String, dynamic>.from(data['content'] as Map? ?? {});
          final creator = Map<String, dynamic>.from(data['creator'] as Map? ?? {});
          final posts = data['recentPosts'] as List<dynamic>? ?? [];
          final viewsByDay = data['viewsByDay'] as List<dynamic>? ?? [];
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(borderRadius: BorderRadius.circular(22),
                    gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft,
                      colors: [Color(0xff263f88), Color(0xff21123f), Color(0xff111020)]),
                    border: Border.all(color: RaizaColors.electricBlue.withValues(alpha: .42))),
                  child: Row(children: [
                    Container(width: 48, height: 48, decoration: BoxDecoration(borderRadius: BorderRadius.circular(15),
                      gradient: const LinearGradient(colors: [RaizaColors.electricBlue, RaizaColors.purple])),
                      child: const Icon(Icons.auto_awesome_rounded, color: Colors.white, size: 27)),
                    const SizedBox(width: 12),
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(ar ? 'استوديو المبدعين' : 'CREATOR STUDIO', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
                      Text((creator['displayName'] ?? creator['username'] ?? 'RAIZA PRO').toString(),
                        style: const TextStyle(color: Colors.white70, fontSize: 12)),
                    ])),
                  ]),
                ),
                const SizedBox(height: 18),
                GridView.count(
                  crossAxisCount: 2,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisSpacing: 10,
                  mainAxisSpacing: 10,
                  childAspectRatio: 1.8,
                  children: [
                    _MetricCard(label: ar ? 'المتابعون' : 'Followers', value: audience['followers']),
                    _MetricCard(label: ar ? 'المنشورات' : 'Published posts', value: content['publishedPosts']),
                    _MetricCard(label: ar ? 'الإعجابات' : 'Likes', value: content['totalLikes']),
                    _MetricCard(label: ar ? 'التعليقات' : 'Comments', value: content['totalComments']),
                  ],
                ),
                const SizedBox(height: 20),
                Text(ar ? 'المشاهدات خلال آخر 30 يوماً' : 'Views over the last 30 days', style: const TextStyle(fontWeight: FontWeight.w800, color: RaizaColors.cyan)),
                const SizedBox(height: 8),
                if (viewsByDay.isEmpty) Text(ar ? 'لا توجد مشاهدات مسجلة في هذه الفترة.' : 'No views recorded in this period.'),
                ...viewsByDay.map((raw) {
                  final item = Map<String, dynamic>.from(raw as Map);
                  final day = DateTime.tryParse(item['day'].toString());
                  final label = day == null ? item['day'].toString() : '${day.year}-${day.month.toString().padLeft(2, '0')}-${day.day.toString().padLeft(2, '0')}';
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 3),
                    child: Row(children: [Expanded(child: Text(label)), Text((item['views'] ?? 0).toString(), style: const TextStyle(fontWeight: FontWeight.w700))]),
                  );
                }),
                const SizedBox(height: 20),
                Text(ar ? 'أحدث منشوراتك' : 'Recent posts', style: const TextStyle(fontWeight: FontWeight.w800, color: RaizaColors.cyan)),
                const SizedBox(height: 8),
                if (posts.isEmpty) Text(ar ? 'لم تنشر محتوى بعد.' : 'No published content yet.'),
                ...posts.map((raw) {
                  final post = Map<String, dynamic>.from(raw as Map);
                  final counts = Map<String, dynamic>.from(post['_count'] as Map? ?? {});
                  return Card(
                    color: RaizaColors.surface,
                    child: ListTile(
                      title: Text((post['content'] ?? '').toString(), maxLines: 3, overflow: TextOverflow.ellipsis),
                      subtitle: Text('${counts['reactions'] ?? 0} ${ar ? 'إعجاب' : 'likes'} · ${counts['comments'] ?? 0} ${ar ? 'تعليق' : 'comments'} · ${counts['views'] ?? 0} ${ar ? 'مشاهدة' : 'views'}'),
                    ),
                  );
                }),
                const SizedBox(height: 12),
                Text(
                  ar ? 'المشاهدات والإيرادات غير معروضة حتى يبدأ تسجيلها وقياسها فعلياً.' : 'Views and revenue are hidden until they are actually measured and recorded.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _MetricCard extends StatelessWidget {
  const _MetricCard({required this.label, required this.value});
  final String label;
  final dynamic value;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: RaizaColors.surface,
          borderRadius: BorderRadius.circular(17),
          border: Border.all(color: RaizaColors.border),
          gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight,
            colors: [RaizaColors.surfaceRaised, RaizaColors.surface]),
        ),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text((value ?? 0).toString(), style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w900, color: RaizaColors.cyan)),
          const SizedBox(height: 4),
          Text(label, style: Theme.of(context).textTheme.bodySmall),
        ]),
      );
}
