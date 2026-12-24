import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:socket_io_client/socket_io_client.dart' as socket_io;

/// Configure with --dart-define=RAIZA_API_BASE_URL=https://host/v1
class RaizaApiClient {
  RaizaApiClient({
    String? baseUrl,
    http.Client? client,
    FlutterSecureStorage? secureStorage,
  })  : _baseUrl = (baseUrl ?? const String.fromEnvironment('RAIZA_API_BASE_URL')).replaceAll(RegExp(r'/+$'), ''),
        _client = client ?? http.Client(),
        _storage = secureStorage ?? const FlutterSecureStorage();

  final String _baseUrl;
  final http.Client _client;
  final FlutterSecureStorage _storage;
  static const _accessKey = 'raiza_access_token';
  static const _refreshKey = 'raiza_refresh_token';

  bool get isConfigured => _baseUrl.isNotEmpty;

  Future<void> saveTokens(Map<String, dynamic> response) async {
    final access = response['accessToken'];
    final refresh = response['refreshToken'];
    if (access is! String || refresh is! String) {
      throw const RaizaApiException('Invalid authentication response');
    }
    await _storage.write(key: _accessKey, value: access);
    await _storage.write(key: _refreshKey, value: refresh);
  }

  Future<bool> hasSession() async => (await _storage.read(key: _refreshKey))?.isNotEmpty ?? false;

  Future<void> clearTokens() async {
    await _storage.delete(key: _accessKey);
    await _storage.delete(key: _refreshKey);
  }

  Future<Map<String, dynamic>> login({required String identifier, required String password}) async {
    final result = await _request('POST', '/auth/login', body: {
      'identifier': identifier,
      'password': password,
    }, authenticated: false);
    await saveTokens(result);
    return result;
  }

  Future<Map<String, dynamic>> register({
    required String username,
    required String email,
    required String password,
    required String displayName,
  }) {
    return _request('POST', '/auth/register', body: {
      'username': username,
      'email': email,
      'password': password,
      'displayName': displayName,
    }, authenticated: false);
  }

  Future<Map<String, dynamic>> getProfile() => _request('GET', '/me');

  Future<Map<String, dynamic>> requestPasswordReset(String email) =>
      _request('POST', '/auth/request-password-reset', body: {'email': email}, authenticated: false);

  Future<Map<String, dynamic>> resetPassword({required String token, required String newPassword}) =>
      _request('POST', '/auth/reset-password', body: {'token': token, 'newPassword': newPassword}, authenticated: false);

  Future<Map<String, dynamic>> verifyEmail(String token) => _request('POST', '/auth/verify-email', body: {'token': token}, authenticated: false);

  Future<Map<String, dynamic>> resendVerification(String email) => _request('POST', '/auth/resend-verification', body: {'email': email}, authenticated: false);

  Future<Map<String, dynamic>> logout() async {
    final refresh = await _storage.read(key: _refreshKey);
    try {
      if (refresh != null) await _request('POST', '/auth/logout', body: {'refreshToken': refresh}, authenticated: false);
    } finally {
      await clearTokens();
    }
    return {'success': true};
  }

  Future<Map<String, dynamic>> createPost(String content, {String visibility = 'PUBLIC', String ageRating = 'ALL_AGES'}) =>
      _request('POST', '/posts', body: {'content': content, 'visibility': visibility, 'ageRating': ageRating});

  Future<String> uploadMediaAsset({
    required XFile file,
    required String kind,
    required String mimeType,
  }) async {
    final size = await file.length();
    final upload = await _request('POST', '/media/uploads', body: {
      'kind': kind,
      'mimeType': mimeType,
      'sizeBytes': size,
    });
    final asset = Map<String, dynamic>.from(upload['asset'] as Map);
    final uploadUrl = upload['uploadUrl'] as String;
    final requiredHeaders = Map<String, dynamic>.from(upload['requiredHeaders'] as Map? ?? {});
    final request = http.StreamedRequest('PUT', Uri.parse(uploadUrl))
      ..contentLength = size;
    requiredHeaders.forEach((key, value) {
      request.headers[key] = value.toString();
    });
    await request.sink.addStream(file.openRead());
    await request.sink.close();
    final uploaded = await _client.send(request).timeout(const Duration(minutes: 5));
    if (uploaded.statusCode < 200 || uploaded.statusCode >= 300) {
      throw RaizaApiException('Media upload failed (${uploaded.statusCode})', statusCode: uploaded.statusCode);
    }
    await _request('POST', '/media/${asset['id']}/complete');
    final stopwatch = Stopwatch()..start();
    while (true) {
      final status = await _request('GET', '/media/${asset['id']}/status');
      if (status['status'] == 'READY') break;
      if (status['status'] == 'REJECTED' || (status['processingJob'] as Map?)?['status'] == 'FAILED') {
        throw const RaizaApiException('Media processing failed');
      }
      if (stopwatch.elapsed > const Duration(minutes: 5)) {
        throw const RaizaApiException('Media is still processing. Try again later.');
      }
      await Future.delayed(const Duration(seconds: 2));
    }
    return asset['id'].toString();
  }

  Future<Map<String, dynamic>> uploadAndCreatePost({
    required XFile file,
    required String kind,
    required String mimeType,
    String content = '',
    String visibility = 'PUBLIC',
    String ageRating = 'ALL_AGES',
  }) async {
    final assetId = await uploadMediaAsset(file: file, kind: kind, mimeType: mimeType);
    return _request('POST', '/posts', body: {
      'content': content,
      'mediaAssetId': assetId,
      'visibility': visibility,
      'ageRating': ageRating,
    });
  }

  Future<socket_io.Socket> connectMessagingSocket() async {
    if (!isConfigured) throw const RaizaApiException('RAIZA_API_BASE_URL is not configured');
    final access = await _storage.read(key: _accessKey);
    if (access == null || access.isEmpty) throw const RaizaApiException('Sign in to use messaging');
    final origin = Uri.parse(_baseUrl).replace(path: '', query: null, fragment: null).toString();
    final socket = socket_io.io(
      '$origin/messaging',
      socket_io.OptionBuilder()
          .setTransports(['websocket'])
          .setAuth({'accessToken': access})
          .disableAutoConnect()
          .build(),
    );
    return socket;
  }

  Future<Map<String, dynamic>> listConversations({int limit = 30, String? cursor}) =>
      _request('GET', '/messaging/conversations', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> createGroupConversation({required String title, required List<String> memberUsernames}) =>
      _request('POST', '/messaging/groups', body: {'title': title, 'memberUsernames': memberUsernames});

  Future<Map<String, dynamic>> createDirectConversation(String username) =>
      _request('POST', '/messaging/direct', body: {'username': username});

  Future<Map<String, dynamic>> getMessages(String conversationId, {int limit = 30, String? cursor}) =>
      _request('GET', '/messaging/conversations/$conversationId/messages', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> sendMessage(String conversationId, String content) =>
      _request('POST', '/messaging/conversations/$conversationId/messages', body: {'content': content});

  Future<Map<String, dynamic>> editMessage(String conversationId, String messageId, String content) =>
      _request('PATCH', '/messaging/conversations/$conversationId/messages/$messageId', body: {'content': content});

  Future<Map<String, dynamic>> deleteMessage(String conversationId, String messageId) =>
      _request('DELETE', '/messaging/conversations/$conversationId/messages/$messageId');

  Future<Map<String, dynamic>> toggleMessageReaction(String conversationId, String messageId, String emoji) =>
      _request('POST', '/messaging/conversations/$conversationId/messages/$messageId/reactions', body: {'emoji': emoji});

  Future<Map<String, dynamic>> markConversationRead(String conversationId) =>
      _request('POST', '/messaging/conversations/$conversationId/read');

  Future<Map<String, dynamic>> getComments(String postId, {int limit = 20}) =>
      _request('GET', '/posts/$postId/comments', query: {'limit': '$limit'});

  Future<Map<String, dynamic>> createComment(String postId, String content) =>
      _request('POST', '/posts/$postId/comments', body: {'content': content});

  Future<Map<String, dynamic>> getMediaReadUrl(String assetId) => _request('GET', '/media/$assetId/read-url');

  Future<Map<String, dynamic>> getMediaPlayback(String assetId) async {
    final result = await _request('GET', '/media/$assetId/playback');
    if (result['manifestPath'] is String) {
      result['manifestUrl'] = '$_baseUrl${result['manifestPath']}';
      final access = await _storage.read(key: _accessKey);
      if (access != null) result['headers'] = {'Authorization': 'Bearer $access'};
    }
    return result;
  }

  Future<Map<String, dynamic>> recordPostView(String postId) => _request('POST', '/posts/$postId/view');

  Future<Map<String, dynamic>> toggleLike(String postId) => _request('POST', '/posts/$postId/like');

  Future<Map<String, dynamic>> reportContent({required String targetType, required String targetId, required String reason, String? details}) =>
      _request('POST', '/reports', body: {
        'targetType': targetType,
        'targetId': targetId,
        'reason': reason,
        if (details != null && details.trim().isNotEmpty) 'details': details.trim(),
      });

  Future<Map<String, dynamic>> joinCommunity(String communityId) => _request('POST', '/communities/$communityId/join');

  Future<Map<String, dynamic>> getCommunityPosts(String communityId, {int limit = 20, String? cursor}) =>
      _request('GET', '/communities/$communityId/posts', query: {
        'limit': '$limit',
        if (cursor != null) 'cursor': cursor,
      });

  Future<Map<String, dynamic>> createCommunityPost(String communityId, String content) =>
      _request('POST', '/communities/$communityId/posts', body: {'content': content});

  Future<Map<String, dynamic>> getCommunityComments(String communityId, String postId, {int limit = 50, String? cursor}) =>
      _request('GET', '/communities/$communityId/posts/$postId/comments', query: {
        'limit': '$limit',
        if (cursor != null) 'cursor': cursor,
      });

  Future<Map<String, dynamic>> createCommunityComment(String communityId, String postId, String content, {String? parentId}) =>
      _request('POST', '/communities/$communityId/posts/$postId/comments', body: {
        'content': content,
        if (parentId != null) 'parentId': parentId,
      });

  Future<Map<String, dynamic>> deleteCommunityComment(String communityId, String commentId) =>
      _request('DELETE', '/communities/$communityId/comments/$commentId');


  Future<Map<String, dynamic>> getGuestFeed({int limit = 20, String? cursor}) {
    return _request('GET', '/guest/posts/feed', query: {
      'limit': '$limit',
      if (cursor != null) 'cursor': cursor,
    }, authenticated: false);
  }

  Future<Map<String, dynamic>> getFeed({int limit = 20, String? cursor}) {
    return _request('GET', '/posts/feed', query: {
      'limit': '$limit',
      if (cursor != null) 'cursor': cursor,
    });
  }

  Future<Map<String, dynamic>> getModerationReports({String status = 'OPEN', int limit = 30, String? cursor}) =>
      _request('GET', '/moderation/reports', query: {'status': status, 'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> claimModerationReport(String reportId) =>
      _request('POST', '/moderation/reports/$reportId/claim');

  Future<Map<String, dynamic>> decideModerationReport(String reportId, String action, {String? note}) =>
      _request('POST', '/moderation/reports/$reportId/decision', body: {'action': action, if (note != null && note.trim().isNotEmpty) 'note': note.trim()});

  Future<Map<String, dynamic>> getAutomatedModerationFlags() => _request('GET', '/moderation/automated-flags');

  Future<Map<String, dynamic>> decideAutomatedModerationFlag(String flagId, String action, {String? note}) =>
      _request('POST', '/moderation/automated-flags/$flagId/decision', body: {'action': action, if (note != null) 'note': note});

  Future<Map<String, dynamic>> updateProfile({required String displayName, required String bio, required String visibility}) =>
      _request('PATCH', '/me', body: {'displayName': displayName, 'bio': bio, 'visibility': visibility});

  Future<Map<String, dynamic>> changePassword({required String currentPassword, required String newPassword}) =>
      _request('PATCH', '/me/password', body: {'currentPassword': currentPassword, 'newPassword': newPassword});

  Future<Map<String, dynamic>> getSessions() => _request('GET', '/me/sessions');

  Future<Map<String, dynamic>> revokeSession(String sessionId) => _request('DELETE', '/me/sessions/$sessionId');

  Future<Map<String, dynamic>> getAdminAnalyticsOverview() => _request('GET', '/admin/analytics/overview');

  Future<Map<String, dynamic>> getAdminAccessMe() => _request('GET', '/admin/access/me');
  Future<Map<String, dynamic>> getAdminStaff() => _request('GET', '/admin/access/staff');
  Future<Map<String, dynamic>> grantAdminStaff({required String email, required List<String> permissions}) =>
      _request('POST', '/admin/access/staff', body: {'email': email, 'permissions': permissions});
  Future<Map<String, dynamic>> updateAdminStaff(String id, {List<String>? permissions, bool? active}) =>
      _request('PATCH', '/admin/access/staff/$id', body: {if (permissions != null) 'permissions': permissions, if (active != null) 'active': active});
  Future<Map<String, dynamic>> revokeAdminStaff(String id) => _request('DELETE', '/admin/access/staff/$id');


  Future<Map<String, dynamic>> getAgeAssessment() => _request('GET', '/me/age-assessment');

  Future<Map<String, dynamic>> updateAgeAssessment(String ageBand) =>
      _request('PATCH', '/me/age-assessment', body: {'ageBand': ageBand, 'confirmSelfDeclaration': true});

  Future<Map<String, dynamic>> getCreatorOverview() => _request('GET', '/creator/studio/overview');

  Future<Map<String, dynamic>> listMarketplaceItems({String? query, int limit = 20, String? cursor}) =>
      _request('GET', '/marketplace/items', query: {if (query != null && query.trim().isNotEmpty) 'q': query.trim(), 'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> createMarketplaceItem({required String title, required String description, required String priceRzc, required String mediaAssetId}) =>
      _request('POST', '/marketplace/items', body: {'title': title, 'description': description, 'priceRzc': priceRzc, 'mediaAssetId': mediaAssetId});

  Future<Map<String, dynamic>> purchaseMarketplaceItem(String itemId) {
    final random = Random.secure();
    final key = List.generate(32, (_) => random.nextInt(16).toRadixString(16)).join();
    return _request('POST', '/marketplace/items/$itemId/purchase', body: {'idempotencyKey': key});
  }

  Future<Map<String, dynamic>> getMarketplaceOrders() => _request('GET', '/marketplace/orders');

  Future<Map<String, dynamic>> getMarketplaceDownload(String orderId) => _request('GET', '/marketplace/orders/$orderId/download');

  Future<Map<String, dynamic>> getMembershipPlans() => _request('GET', '/memberships/plans');

  Future<Map<String, dynamic>> getMyMembership() => _request('GET', '/memberships/me');

  Future<Map<String, dynamic>> getWallet() => _request('GET', '/wallet');

  Future<Map<String, dynamic>> getWalletHistory({int limit = 20, String? cursor}) =>
      _request('GET', '/wallet/transactions', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> transferRzc({required String recipientUsername, required String amount}) {
    final random = Random.secure();
    final key = List.generate(32, (_) => random.nextInt(16).toRadixString(16)).join();
    return _request('POST', '/wallet/transfers', body: {
      'recipientUsername': recipientUsername,
      'amount': amount,
      'idempotencyKey': key,
    });
  }

  Future<Map<String, dynamic>> getUserProfile(String userId) => _request('GET', '/users/$userId');
  Future<Map<String, dynamic>> getUserPosts(String userId, {int limit = 20, String? cursor}) =>
      _request('GET', '/users/$userId/posts', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});


  Future<Map<String, dynamic>> followUser(String userId) => _request('POST', '/users/$userId/follow');

  Future<Map<String, dynamic>> unfollowUser(String userId) => _request('DELETE', '/users/$userId/follow');

  Future<Map<String, dynamic>> getFollowStatus(String userId) => _request('GET', '/users/$userId/follow-status');

  Future<Map<String, dynamic>> getFollowers(String userId, {int limit = 20, String? cursor}) =>
      _request('GET', '/users/$userId/followers', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> getFollowing(String userId, {int limit = 20, String? cursor}) =>
      _request('GET', '/users/$userId/following', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> blockUser(String userId) => _request('POST', '/users/$userId/block');

  Future<Map<String, dynamic>> unblockUser(String userId) => _request('DELETE', '/users/$userId/block');

  Future<Map<String, dynamic>> getBlockedUsers({int limit = 20, String? cursor}) =>
      _request('GET', '/me/blocks', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> getFollowRequests({int limit = 20, String? cursor}) =>
      _request('GET', '/me/follow-requests', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> respondToFollowRequest(String followerId, {required bool accept}) =>
      accept
        ? _request('POST', '/me/follow-requests/$followerId/accept')
        : _request('DELETE', '/me/follow-requests/$followerId');

  Future<Map<String, dynamic>> search(String term, {int limit = 10}) {
    return _request('GET', '/discover/search', query: {'q': term, 'limit': '$limit'});
  }

  Future<Map<String, dynamic>> getCommunityDetails(String communityId) => _request('GET', '/communities/$communityId');

  Future<Map<String, dynamic>> getCommunityMembers(String communityId, {int limit = 30, String? cursor}) =>
      _request('GET', '/communities/$communityId/members', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> getCommunityJoinRequests(String communityId, {int limit = 30, String? cursor}) =>
      _request('GET', '/communities/$communityId/requests', query: {'limit': '$limit', if (cursor != null) 'cursor': cursor});

  Future<Map<String, dynamic>> approveCommunityJoinRequest(String communityId, String memberId) =>
      _request('POST', '/communities/$communityId/members/$memberId/approve');

  Future<Map<String, dynamic>> setCommunityMemberRole(String communityId, String memberId, String role) =>
      _request('POST', '/communities/$communityId/members/$memberId/role', body: {'role': role});

  Future<Map<String, dynamic>> removeCommunityMember(String communityId, String memberId) =>
      _request('DELETE', '/communities/$communityId/members/$memberId');

  Future<Map<String, dynamic>> listCommunities({int limit = 20, String? cursor}) {
    return _request('GET', '/communities', query: {
      'limit': '$limit',
      if (cursor != null) 'cursor': cursor,
    });
  }

  Future<Map<String, dynamic>> createCommunity({
    required String name,
    required String slug,
    String description = '',
    String visibility = 'PUBLIC',
  }) {
    return _request('POST', '/communities', body: {
      'name': name,
      'slug': slug,
      'description': description,
      'visibility': visibility,
    });
  }

  Future<Map<String, dynamic>> _request(
    String method,
    String path, {
    Map<String, String>? query,
    Map<String, dynamic>? body,
    bool authenticated = true,
    bool retryAfterRefresh = true,
  }) async {
    if (!isConfigured) throw const RaizaApiException('RAIZA_API_BASE_URL is not configured');
    final uri = Uri.parse('$_baseUrl$path').replace(queryParameters: query);
    final access = authenticated ? await _storage.read(key: _accessKey) : null;
    final headers = <String, String>{
      'Accept': 'application/json',
      if (body != null) 'Content-Type': 'application/json',
      if (access != null) 'Authorization': 'Bearer $access',
    };
    late http.Response response;
    try {
      final request = http.Request(method, uri)..headers.addAll(headers);
      if (body != null) request.body = jsonEncode(body);
      final streamed = await _client.send(request).timeout(const Duration(seconds: 20));
      response = await http.Response.fromStream(streamed).timeout(const Duration(seconds: 20));
    } on TimeoutException {
      throw const RaizaApiException('Connection timed out');
    } on http.ClientException {
      throw const RaizaApiException('Could not connect to RAIZA PRO');
    }

    if (response.statusCode == 401 && authenticated && retryAfterRefresh) {
      if (await _refreshTokens()) {
        return _request(method, path, query: query, body: body, authenticated: true, retryAfterRefresh: false);
      }
      await clearTokens();
    }
    final decoded = response.body.isEmpty ? <String, dynamic>{} : _decode(response.body);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = decoded['message'];
      throw RaizaApiException(message is String ? message : 'Request failed (${response.statusCode})',
          statusCode: response.statusCode);
    }
    return decoded;
  }

  Future<bool> _refreshTokens() async {
    final refresh = await _storage.read(key: _refreshKey);
    if (refresh == null || refresh.isEmpty) return false;
    try {
      final response = await _request('POST', '/auth/refresh',
          body: {'refreshToken': refresh}, authenticated: false, retryAfterRefresh: false);
      await saveTokens(response);
      return true;
    } on RaizaApiException {
      return false;
    }
  }

  Map<String, dynamic> _decode(String body) {
    final value = jsonDecode(body);
    if (value is Map<String, dynamic>) return value;
    throw const RaizaApiException('Unexpected server response');
  }

  void close() => _client.close();
}

class RaizaApiException implements Exception {
  const RaizaApiException(this.message, {this.statusCode});
  final String message;
  final int? statusCode;
  @override
  String toString() => message;
}
