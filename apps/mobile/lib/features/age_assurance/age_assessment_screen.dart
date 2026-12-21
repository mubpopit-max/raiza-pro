// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';

class AgeAssessmentScreen extends StatefulWidget {
  const AgeAssessmentScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<AgeAssessmentScreen> createState() => _AgeAssessmentScreenState();
}

class _AgeAssessmentScreenState extends State<AgeAssessmentScreen> {
  String _ageBand = 'AGE_13_TO_17';
  String? _status;
  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final result = await widget.api.getAgeAssessment();
      if (mounted) {
        setState(() {
        _ageBand = (result['ageBand'] ?? _ageBand).toString();
        _status = result['ageAssuranceStatus']?.toString();
          _loading = false;
        });
      }
    } catch (error) {
      if (mounted) { setState(() { _error = error.toString(); _loading = false; }); }
    }
  }

  Future<void> _save() async {
    setState(() { _saving = true; _error = null; });
    try {
      final result = await widget.api.updateAgeAssessment(_ageBand);
      if (mounted) {
        setState(() { _status = result['ageAssuranceStatus']?.toString(); });
      }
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
      appBar: AppBar(title: Text(ar ? 'تقييم الفئة العمرية' : 'Age assessment')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(padding: const EdgeInsets.all(20), children: [
              Text(ar ? 'اختر فئتك العمرية' : 'Select your age band', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
              const SizedBox(height: 16),
              ChoiceChip(
                label: Text(ar ? 'من 13 إلى 17 سنة' : '13 to 17 years'),
                selected: _ageBand == 'AGE_13_TO_17',
                onSelected: _saving ? null : (_) => setState(() => _ageBand = 'AGE_13_TO_17'),
              ),
              const SizedBox(height: 10),
              ChoiceChip(
                label: Text(ar ? '18 سنة أو أكثر' : '18 years or older'),
                selected: _ageBand == 'AGE_18_PLUS',
                onSelected: _saving ? null : (_) => setState(() => _ageBand = 'AGE_18_PLUS'),
              ),
              const SizedBox(height: 16),
              Text(
                ar ? 'هذا تصريح ذاتي فقط، وليس تحققاً مستقلاً من العمر. المحتوى المصنف للبالغين يبقى محجوباً حتى ربط مزود تحقق معتمد وتأكيد الأهلية.' : 'This is a self-declaration, not independent age verification. Adult-rated content remains blocked until an approved verification provider confirms eligibility.',
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              if (_status != null) Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text('${ar ? 'حالة التحقق:' : 'Assurance status:'} $_status', style: const TextStyle(color: RaizaColors.cyan, fontWeight: FontWeight.w700)),
              ),
              if (_error != null) Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(_error!, style: const TextStyle(color: Colors.redAccent)),
              ),
              const SizedBox(height: 22),
              FilledButton(onPressed: _saving ? null : _save, child: _saving ? const CircularProgressIndicator() : Text(ar ? 'حفظ التصريح' : 'Save declaration')),
            ]),
    );
  }
}
