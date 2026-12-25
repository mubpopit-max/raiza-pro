// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:mime/mime.dart';

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';

class MarketplaceScreen extends StatefulWidget {
  const MarketplaceScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<MarketplaceScreen> createState() => _MarketplaceScreenState();
}

class _MarketplaceScreenState extends State<MarketplaceScreen> {
  late Future<Map<String, dynamic>> _items;
  final _search = TextEditingController();
  String? _busyItem;

  @override
  void initState() {
    super.initState();
    _items = widget.api.listMarketplaceItems();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() => _items = widget.api.listMarketplaceItems(query: _search.text));
    await _items;
  }

  Future<void> _createListing() async {
    final created = await showDialog<bool>(
      context: context,
      builder: (_) => _CreateListingDialog(api: widget.api, isArabic: widget.isArabic),
    );
    if (created == true) await _reload();
  }

  Future<void> _purchase(Map<String, dynamic> item) async {
    final id = item['id'].toString();
    setState(() => _busyItem = id);
    try {
      await widget.api.purchaseMarketplaceItem(id);
      await _reload();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(widget.isArabic ? 'تم الشراء وإضافة المنتج إلى طلباتك.' : 'Purchase complete. The item is in your orders.')));
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => _busyItem = null);
    }
  }

  Future<void> _showOrders() async {
    final ar = widget.isArabic;
    try {
      final result = await widget.api.getMarketplaceOrders();
      final orders = result['items'] as List<dynamic>? ?? [];
      if (!mounted) return;
      await showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        builder: (context) => SafeArea(
          child: FractionallySizedBox(
            heightFactor: 0.75,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(ar ? 'طلباتي ومبيعاتي' : 'My orders and sales', style: Theme.of(context).textTheme.titleLarge),
                if (orders.isEmpty) Text(ar ? 'لا توجد طلبات بعد.' : 'No orders yet.'),
                ...orders.map((raw) {
                  final order = Map<String, dynamic>.from(raw as Map);
                  final item = Map<String, dynamic>.from(order['item'] as Map? ?? {});
                  return ListTile(
                    title: Text((item['title'] ?? '').toString()),
                    subtitle: Text('${order['priceRzc']} RZC · ${order['status']}'),
                    trailing: IconButton(
                      icon: const Icon(Icons.download_outlined, color: RaizaColors.cyan),
                      onPressed: order['status'] != 'PAID' || order['isBuyer'] != true ? null : () async {
                        try {
                          final download = await widget.api.getMarketplaceDownload(order['id'].toString());
                          await Clipboard.setData(ClipboardData(text: download['url'].toString()));
                          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ar ? 'نُسخ رابط التنزيل.' : 'Download link copied.')));
                        } catch (error) {
                          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
                        }
                      },
                    ),
                  );
                }),
              ],
            ),
          ),
        ),
      );
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(
        title: Text(ar ? 'السوق الرقمي' : 'Marketplace'),
        actions: [IconButton(onPressed: _showOrders, icon: const Icon(Icons.receipt_long_outlined))],
      ),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 14, 14, 8),
          child: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(20),
              gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft,
                colors: [Color(0xff253d82), Color(0xff21113e), Color(0xff111020)]),
              border: Border.all(color: RaizaColors.electricBlue.withValues(alpha: .4))),
            child: Row(children: [
              Container(width: 45, height: 45, decoration: BoxDecoration(borderRadius: BorderRadius.circular(14),
                gradient: const LinearGradient(colors: [RaizaColors.electricBlue, RaizaColors.purple])),
                child: const Icon(Icons.storefront_rounded, color: Colors.white, size: 25)),
              const SizedBox(width: 11),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(ar ? 'سوق رايزا' : 'RAIZA MARKET', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
                Text(ar ? 'اكتشف المنتجات الرقمية وتسوّق بأمان' : 'Discover digital products and shop safely', style: const TextStyle(color: Colors.white70, fontSize: 11)),
              ])),
              const Icon(Icons.shopping_bag_outlined, color: RaizaColors.cyan),
            ]),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 5, 14, 12),
          child: TextField(
            controller: _search,
            textInputAction: TextInputAction.search,
            onSubmitted: (_) => _reload(),
            decoration: InputDecoration(
              hintText: ar ? 'ابحث في المنتجات الرقمية' : 'Search digital products',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: IconButton(onPressed: _reload, icon: const Icon(Icons.arrow_forward)),
            ),
          ),
        ),
        Expanded(
          child: FutureBuilder<Map<String, dynamic>>(
            future: _items,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
              if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
              final items = snapshot.data?['items'] as List<dynamic>? ?? [];
              if (items.isEmpty) return Center(child: Text(ar ? 'لا توجد منتجات منشورة حالياً.' : 'No active listings yet.'));
              return RefreshIndicator(
                onRefresh: _reload,
                child: ListView.builder(
                  padding: const EdgeInsets.fromLTRB(14, 4, 14, 90),
                  itemCount: items.length,
                  itemBuilder: (context, index) {
                    final item = Map<String, dynamic>.from(items[index] as Map);
                    final seller = Map<String, dynamic>.from(item['seller'] as Map? ?? {});
                    final id = item['id'].toString();
                    return Card(
                      color: RaizaColors.surface,
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(item['title'].toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
                          const SizedBox(height: 6),
                          Text((item['description'] ?? '').toString()),
                          const SizedBox(height: 8),
                          Text('@${seller['username'] ?? ''}', style: Theme.of(context).textTheme.bodySmall),
                          const SizedBox(height: 10),
                          Row(children: [
                            Text('${item['priceRzc']} RZC', style: const TextStyle(color: RaizaColors.cyan, fontWeight: FontWeight.w800)),
                            const Spacer(),
                            FilledButton(
                              onPressed: _busyItem == id ? null : () => _purchase(item),
                              child: _busyItem == id ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(ar ? 'شراء' : 'Buy'),
                            ),
                          ]),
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
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _createListing,
        icon: const Icon(Icons.add),
        label: Text(ar ? 'إضافة منتج' : 'List item'),
      ),
    );
  }
}

class _CreateListingDialog extends StatefulWidget {
  const _CreateListingDialog({required this.api, required this.isArabic});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<_CreateListingDialog> createState() => _CreateListingDialogState();
}

class _CreateListingDialogState extends State<_CreateListingDialog> {
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _price = TextEditingController();
  final _picker = ImagePicker();
  XFile? _file;
  String? _kind;
  String? _mime;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _pick() async {
    final choice = await showModalBottomSheet<bool>(
      context: context,
      builder: (context) => SafeArea(child: Wrap(children: [
        ListTile(leading: const Icon(Icons.image_outlined), title: Text(widget.isArabic ? 'صورة أو ملف' : 'Image or file'), onTap: () => Navigator.pop(context, false)),
        ListTile(leading: const Icon(Icons.video_library_outlined), title: Text(widget.isArabic ? 'فيديو' : 'Video'), onTap: () => Navigator.pop(context, true)),
      ])),
    );
    if (choice == null) return;
    final file = choice
        ? await _picker.pickVideo(source: ImageSource.gallery)
        : await _picker.pickImage(source: ImageSource.gallery, imageQuality: 92);
    if (file == null || !mounted) return;
    setState(() {
      _file = file;
      _kind = choice ? 'VIDEO' : 'IMAGE';
      _mime = lookupMimeType(file.name) ?? (choice ? 'video/mp4' : 'image/jpeg');
    });
  }

  Future<void> _submit() async {
    if (_title.text.trim().isEmpty || _price.text.trim().isEmpty || _file == null || _kind == null || _mime == null) {
      setState(() => _error = widget.isArabic ? 'أكمل الاسم والسعر واختر ملف المنتج.' : 'Enter a title and price, then choose the digital file.');
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      final assetId = await widget.api.uploadMediaAsset(file: _file!, kind: _kind!, mimeType: _mime!);
      await widget.api.createMarketplaceItem(
        title: _title.text.trim(),
        description: _description.text.trim(),
        priceRzc: _price.text.trim(),
        mediaAssetId: assetId,
      );
      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return AlertDialog(
      title: Text(ar ? 'إضافة منتج رقمي' : 'Create digital listing'),
      content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
        TextField(controller: _title, decoration: InputDecoration(labelText: ar ? 'اسم المنتج' : 'Product title')),
        TextField(controller: _description, maxLines: 3, decoration: InputDecoration(labelText: ar ? 'الوصف' : 'Description')),
        TextField(controller: _price, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: ar ? 'السعر بوحدات RZC' : 'Price in RZC units')),
        const SizedBox(height: 12),
        OutlinedButton.icon(onPressed: _busy ? null : _pick, icon: const Icon(Icons.attach_file), label: Text(_file?.name ?? (ar ? 'اختيار الملف الرقمي' : 'Choose digital file'))),
        if (_error != null) Text(_error!, style: const TextStyle(color: Colors.redAccent)),
      ])),
      actions: [
        TextButton(onPressed: _busy ? null : () => Navigator.pop(context, false), child: Text(ar ? 'إلغاء' : 'Cancel')),
        FilledButton(onPressed: _busy ? null : _submit, child: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(ar ? 'نشر المنتج' : 'Publish listing')),
      ],
    );
  }
}
