import 'package:flutter_test/flutter_test.dart';
import 'package:raiza_pro/app.dart';

void main() {
  testWidgets('starts in Arabic and can switch to English', (tester) async {
    await tester.pumpWidget(const RaizaProApp());

    expect(find.text('أبعد من التواصل'), findsOneWidget);

    await tester.tap(find.text('EN'));
    await tester.pumpAndSettle();

    expect(find.text('Beyond Connection'), findsOneWidget);
  });
}
