import 'package:flutter_test/flutter_test.dart';
import 'package:raiza_pro/app.dart';
import 'package:raiza_pro/core/network/raiza_api_client.dart';

class _TestApiClient extends RaizaApiClient {
  _TestApiClient() : super(baseUrl: '');

  @override
  Future<bool> hasSession() async => false;

  @override
  void close() {}
}

void main() {
  testWidgets('starts in Arabic and can switch to English', (tester) async {
    await tester.pumpWidget(RaizaProApp(apiClient: _TestApiClient()));
    await tester.pumpAndSettle();

    expect(find.text('تتصفح الآن كزائر'), findsOneWidget);

    await tester.tap(find.text('EN'));
    await tester.pumpAndSettle();

    expect(find.text('Browsing as a guest'), findsOneWidget);
  });
}
