// ignore_for_file: deprecated_member_use

import 'package:flutter/material.dart';
import 'package:socket_io_client/socket_io_client.dart' as socket_io;

import '../../core/network/raiza_api_client.dart';
import '../../core/theme/raiza_theme.dart';

class MessagesScreen extends StatefulWidget {
  const MessagesScreen({required this.api, required this.isArabic, super.key});
  final RaizaApiClient api;
  final bool isArabic;

  @override
  State<MessagesScreen> createState() => _MessagesScreenState();
}

class _MessagesScreenState extends State<MessagesScreen> {
  late Future<Map<String, dynamic>> _conversations;
  String? _myUserId;

  @override
  void initState() {
    super.initState();
    _conversations = widget.api.listConversations();
    widget.api.getProfile().then((profile) {
      if (mounted) { setState(() => _myUserId = profile['id']?.toString()); }
    });
  }

  Future<void> _reload() async {
    setState(() => _conversations = widget.api.listConversations());
    await _conversations;
  }

  Future<void> _newConversation() async {
    final username = TextEditingController();
    final ar = widget.isArabic;
    final accepted = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(ar ? 'محادثة جديدة' : 'New conversation'),
        content: TextField(controller: username, decoration: InputDecoration(labelText: ar ? 'اسم المستخدم' : 'Username')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(ar ? 'إلغاء' : 'Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(ar ? 'بدء' : 'Start')),
        ],
      ),
    );
    if (accepted == true && username.text.trim().isNotEmpty) {
      try {
        final result = await widget.api.createDirectConversation(username.text.trim());
        await _reload();
        if (mounted) {
          await Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => ChatScreen(api: widget.api, conversationId: result['id'].toString(), isArabic: ar),
          ));
        }
      } catch (error) {
        if (mounted) { ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString()))); }
      }
    }
    username.dispose();
  }

  Future<void> _newGroup() async {
    final title = TextEditingController();
    final members = TextEditingController();
    final ar = widget.isArabic;
    final accepted = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(ar ? 'مجموعة جديدة' : 'New group'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: title, decoration: InputDecoration(labelText: ar ? 'اسم المجموعة' : 'Group name')),
          TextField(controller: members, decoration: InputDecoration(labelText: ar ? 'أسماء المستخدمين مفصولة بفواصل' : 'Usernames separated by commas')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(ar ? 'إلغاء' : 'Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(ar ? 'إنشاء' : 'Create')),
        ],
      ),
    );
    if (accepted == true && title.text.trim().isNotEmpty) {
      final usernames = members.text.split(',').map((value) => value.trim()).where((value) => value.isNotEmpty).toSet().toList();
      try {
        final result = await widget.api.createGroupConversation(title: title.text.trim(), memberUsernames: usernames);
        await _reload();
        if (mounted) {
          await Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => ChatScreen(api: widget.api, conversationId: result['id'].toString(), isArabic: ar),
          ));
        }
      } catch (error) {
        if (mounted) { ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString()))); }
      }
    }
    title.dispose();
    members.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(
        title: Text(ar ? 'الرسائل' : 'Messages'),
        actions: [
          IconButton(onPressed: _newGroup, icon: const Icon(Icons.group_add_outlined)),
          IconButton(onPressed: _newConversation, icon: const Icon(Icons.edit_square)),
        ],
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _conversations,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
          final items = snapshot.data?['items'] as List<dynamic>? ?? [];
          if (items.isEmpty) return Center(child: Text(ar ? 'لا توجد محادثات. ابدأ محادثة جديدة.' : 'No conversations yet. Start a new one.'));
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.builder(
              itemCount: items.length,
              itemBuilder: (context, index) {
                final conversation = Map<String, dynamic>.from(items[index] as Map);
                final members = conversation['members'] as List<dynamic>? ?? [];
                final other = members.cast<Map>().where((member) => member['user']?['id']?.toString() != _myUserId).toList();
                final user = other.isEmpty ? <String, dynamic>{} : Map<String, dynamic>.from(other.first['user'] as Map);
                final messages = conversation['messages'] as List<dynamic>? ?? [];
                final latest = messages.isEmpty ? null : Map<String, dynamic>.from(messages.first as Map);
                return Container(
                  margin: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                  decoration: BoxDecoration(color: RaizaColors.surface, borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: RaizaColors.border)),
                  child: ListTile(
                    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
                    leading: Container(width: 46, height: 46, padding: const EdgeInsets.all(2),
                      decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(colors: [RaizaColors.electricBlue, RaizaColors.purple, RaizaColors.cyan])),
                      child: const CircleAvatar(backgroundColor: RaizaColors.surfaceRaised, child: Icon(Icons.person_outline_rounded, color: Colors.white))),
                    title: Text((user['displayName'] ?? user['username'] ?? conversation['title'] ?? (ar ? 'محادثة' : 'Conversation')).toString(),
                      style: const TextStyle(fontWeight: FontWeight.w800)),
                    subtitle: Text((latest?['content'] ?? (ar ? 'ابدأ الحديث' : 'Start chatting')).toString(), maxLines: 1, overflow: TextOverflow.ellipsis),
                    trailing: const Icon(Icons.chevron_right_rounded, color: RaizaColors.cyan),
                    onTap: () => Navigator.of(context).push(MaterialPageRoute(
                      builder: (_) => ChatScreen(api: widget.api, conversationId: conversation['id'].toString(), isArabic: ar),
                    )),
                  ),
                );
              },
            ),
          );
        },
      ),
      floatingActionButton: FloatingActionButton(onPressed: _newConversation, child: const Icon(Icons.add_comment_outlined)),
    );
  }
}

class ChatScreen extends StatefulWidget {
  const ChatScreen({required this.api, required this.conversationId, required this.isArabic, super.key});
  final RaizaApiClient api;
  final String conversationId;
  final bool isArabic;

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final _composer = TextEditingController();
  late Future<Map<String, dynamic>> _messages;
  bool _sending = false;
  String? _myUserId;
  socket_io.Socket? _socket;

  @override
  void initState() {
    super.initState();
    _messages = widget.api.getMessages(widget.conversationId);
    widget.api.markConversationRead(widget.conversationId);
    widget.api.getProfile().then((profile) { if (mounted) setState(() => _myUserId = profile['id']?.toString()); });
    _connectRealtime();
  }

  Future<void> _connectRealtime() async {
    try {
      final socket = await widget.api.connectMessagingSocket();
      if (!mounted) { socket.dispose(); return; }
      _socket = socket;
      socket.onConnect((_) {
        socket.emit('conversation:join', {'conversationId': widget.conversationId});
      });
      socket.on('message:new', (_) { if (mounted) { _reload(); } });
      socket.connect();
    } catch (_) {
      // REST messaging remains available if realtime transport is not configured.
    }
  }

  @override
  void dispose() {
    _socket?.disconnect();
    _socket?.dispose();
    _composer.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() => _messages = widget.api.getMessages(widget.conversationId));
    await _messages;
    await widget.api.markConversationRead(widget.conversationId);
  }

  Future<void> _messageActions(Map<String, dynamic> message) async {
    if (_myUserId == null || message['senderId']?.toString() != _myUserId) return;
    final ar = widget.isArabic;
    final action = await showModalBottomSheet<String>(
      context: context,
      builder: (context) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
        ListTile(leading: const Icon(Icons.edit_outlined), title: Text(ar ? 'تعديل الرسالة' : 'Edit message'),
          onTap: () => Navigator.pop(context, 'edit')),
        ListTile(leading: const Icon(Icons.delete_outline, color: Colors.red), title: Text(ar ? 'حذف الرسالة' : 'Delete message'),
          onTap: () => Navigator.pop(context, 'delete')),
      ])),
    );
    if (!mounted || action == null) return;
    if (action == 'edit') {
      final editor = TextEditingController(text: message['content']?.toString() ?? '');
      final accepted = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
        title: Text(ar ? 'تعديل الرسالة' : 'Edit message'),
        content: TextField(controller: editor, autofocus: true, maxLength: 4000, minLines: 1, maxLines: 5),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(ar ? 'إلغاء' : 'Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(ar ? 'حفظ' : 'Save')),
        ],
      ));
      if (accepted == true && editor.text.trim().isNotEmpty) {
        try {
          await widget.api.editMessage(widget.conversationId, message['id'].toString(), editor.text.trim());
          await _reload();
        } catch (error) {
          if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
        }
      }
      editor.dispose();
    } else if (action == 'delete') {
      final accepted = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
        title: Text(ar ? 'حذف الرسالة؟' : 'Delete message?'),
        content: Text(ar ? 'لن تظهر الرسالة بعد حذفها.' : 'This message will no longer be visible.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(ar ? 'إلغاء' : 'Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(ar ? 'حذف' : 'Delete')),
        ],
      ));
      if (accepted == true) {
        try {
          await widget.api.deleteMessage(widget.conversationId, message['id'].toString());
          await _reload();
        } catch (error) {
          if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
        }
      }
    }
  }


  Future<void> _toggleReaction(String messageId, String emoji) async {
    try {
      await widget.api.toggleMessageReaction(widget.conversationId, messageId, emoji);
      await _reload();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
      }
    }
  }

  Future<void> _send() async {
    final content = _composer.text.trim();
    if (content.isEmpty) return;
    setState(() => _sending = true);
    try {
      await widget.api.sendMessage(widget.conversationId, content);
      _composer.clear();
      await _reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) { setState(() => _sending = false); }
    }
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.isArabic;
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'محادثة' : 'Conversation')),
      body: Column(children: [
        Expanded(
          child: FutureBuilder<Map<String, dynamic>>(
            future: _messages,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
              if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
              final items = snapshot.data?['items'] as List<dynamic>? ?? [];
              if (items.isEmpty) return Center(child: Text(ar ? 'ابدأ المحادثة برسالة.' : 'Start the conversation.'));
              return RefreshIndicator(
                onRefresh: _reload,
                child: ListView.builder(
                  reverse: true,
                  padding: const EdgeInsets.all(12),
                  itemCount: items.length,
                  itemBuilder: (context, index) {
                    final message = Map<String, dynamic>.from(items[index] as Map);
                    final sender = Map<String, dynamic>.from(message['sender'] as Map? ?? {});
                    return Align(
                      alignment: AlignmentDirectional.centerStart,
                      child: GestureDetector(
                        onLongPress: () => _messageActions(message),
                        child: Container(
                        margin: const EdgeInsets.symmetric(vertical: 5),
                        padding: const EdgeInsets.all(12),
                        constraints: const BoxConstraints(maxWidth: 320),
                        decoration: BoxDecoration(color: RaizaColors.surface, borderRadius: BorderRadius.circular(14)),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text((sender['displayName'] ?? sender['username'] ?? '').toString(), style: const TextStyle(color: RaizaColors.cyan, fontSize: 12)),
                          const SizedBox(height: 4),
                          Text((message['content'] ?? '').toString()),
                          if ((message['reactions'] as List<dynamic>? ?? []).isNotEmpty || _myUserId != null)
                            Wrap(
                              spacing: 5,
                              runSpacing: 4,
                              children: [
                                for (final reaction in (message['reactions'] as List<dynamic>? ?? []))
                                  ActionChip(
                                    visualDensity: VisualDensity.compact,
                                    label: Text('${reaction['emoji']} ${reaction['count']}'),
                                    backgroundColor: reaction['reactedByMe'] == true ? RaizaColors.cyan.withOpacity(0.18) : null,
                                    onPressed: () => _toggleReaction(message['id'].toString(), reaction['emoji'].toString()),
                                  ),
                                PopupMenuButton<String>(
                                  tooltip: ar ? 'إضافة تفاعل' : 'Add reaction',
                                  padding: EdgeInsets.zero,
                                  onSelected: (emoji) => _toggleReaction(message['id'].toString(), emoji),
                                  itemBuilder: (_) => ['👍', '❤️', '😂', '😮', '😢', '🔥', '👏']
                                      .map((emoji) => PopupMenuItem(value: emoji, child: Text(emoji)))
                                      .toList(),
                                  child: const Padding(
                                    padding: EdgeInsets.all(6),
                                    child: Icon(Icons.add_reaction_outlined, size: 18, color: RaizaColors.cyan),
                                  ),
                                ),
                              ],
                            ),
                          if (_myUserId != null && message['senderId']?.toString() == _myUserId && (message['recipientCount'] as num? ?? 0) > 0)
                            Text(
                              ar
                                ? 'قُرئت بواسطة ${message['readByCount'] ?? 0} من ${message['recipientCount']}'
                                : 'Read by ${message['readByCount'] ?? 0} of ${message['recipientCount']}',
                              style: const TextStyle(fontSize: 10, color: RaizaColors.cyan),
                            ),
                          if (message['editedAt'] != null) Text(ar ? 'تم التعديل' : 'Edited', style: const TextStyle(fontSize: 10, color: RaizaColors.cyan)),
                        ]),
                      ),
                      ),
                    );
                  },
                ),
              );
            },
          ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
            child: Row(children: [
              Expanded(child: TextField(controller: _composer, maxLength: 4000, minLines: 1, maxLines: 4, decoration: InputDecoration(hintText: ar ? 'اكتب رسالة...' : 'Write a message...', counterText: ''))),
              IconButton(onPressed: _sending ? null : _send, icon: _sending ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send, color: RaizaColors.cyan)),
            ]),
          ),
        ),
      ]),
    );
  }
}
