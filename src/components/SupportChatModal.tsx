import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Headphones,
  LogIn,
  MessageSquareText,
  RotateCcw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  APP_BRAND_NAME,
  SUPPORT_ROLE_LABELS,
  SUPPORT_STATUS_LABELS,
  SUPPORT_TOPIC_LABELS,
  toBengaliDigits,
  type Institution,
  type SupportChat,
  type SupportChatRole,
  type SupportChatTopic,
  type SupportMessage,
} from '../types';
import { checkActionCooldown, stripControlChars } from '../utils/security';
import { ModalBackButton } from './ModalBackButton';

interface Props {
  user: User | null;
  isAdmin: boolean;
  chats: SupportChat[];
  myInstitutions: Institution[];
  onClose: () => void;
  onRequireLogin: () => void;
  onNotify: (msg: string) => void;
}

const USER_QUICK_PROMPTS: { topic: SupportChatTopic; text: string }[] = [
  {
    topic: 'listing',
    text: 'আমার প্রতিষ্ঠান/শিক্ষক প্রোফাইল যুক্ত করতে সাহায্য চাই।',
  },
  {
    topic: 'edit',
    text: 'আমার প্রতিষ্ঠানের তথ্য এডিট রিকোয়েস্ট সম্পর্কে জানতে চাই।',
  },
  {
    topic: 'payment',
    text: 'বিকাশ/নগদ পেমেন্ট ও প্রো প্ল্যান চালু হতে কতক্ষণ লাগবে?',
  },
  {
    topic: 'question_gen',
    text: 'প্রশ্নপত্র তৈরি বা ডাউনলোড করতে সমস্যা হচ্ছে।',
  },
  {
    topic: 'technical',
    text: 'অ্যাপ ব্যবহারের সময় একটি টেকনিক্যাল সমস্যা পাচ্ছি।',
  },
];

const ADMIN_QUICK_REPLIES = [
  'আসসালামু আলাইকুম! আপনার বার্তা পেয়েছি, অনুগ্রহ করে সমস্যার বিস্তারিত জানান।',
  'আপনার আবেদনটি যাচাই করা হয়েছে এবং অনুমোদন দেওয়া হয়েছে। অ্যাপটি রিফ্রেশ করে দেখুন।',
  'আপনার পেমেন্ট যাচাই সম্পন্ন হয়েছে এবং প্রো প্ল্যান চালু করা হয়েছে।',
  'সমস্যাটি সমাধান করা হয়েছে। আরও কোনো সহায়তার প্রয়োজন হলে জানাবেন।',
];

function formatChatTime(raw: unknown): string {
  if (!raw) return 'এখনই';
  let date: Date | null = null;
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
    date = (raw as { toDate: () => Date }).toDate();
  } else if (raw instanceof Date) {
    date = raw;
  } else if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return 'এখনই';

  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const period = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 || 12;
  const timeStr = `${toBengaliDigits(h12)}:${toBengaliDigits(minutes)} ${period}`;

  if (isToday) return timeStr;
  const day = toBengaliDigits(date.getDate());
  const month = toBengaliDigits(date.getMonth() + 1);
  return `${day}/${month} ${timeStr}`;
}

export function SupportChatModal({
  user,
  isAdmin,
  chats,
  myInstitutions,
  onClose,
  onRequireLogin,
  onNotify,
}: Props) {
  const defaultInstName = myInstitutions[0]?.name || '';
  const myChat = useMemo(
    () => (user && !isAdmin ? chats.find((c) => c.id === user.uid) || null : null),
    [chats, isAdmin, user]
  );

  // Admin selection state
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [adminFilter, setAdminFilter] = useState<'all' | 'unread' | 'open' | 'resolved'>('all');
  const [adminSearch, setAdminSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // User profile setup state
  const [userRole, setUserRole] = useState<SupportChatRole>('teacher');
  const [institutionName, setInstitutionName] = useState(defaultInstName);
  const [topic, setTopic] = useState<SupportChatTopic>('general');
  const [editingMeta, setEditingMeta] = useState(false);

  // Active thread messages & composer
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastClearedUnreadRef = useRef<string>('');

  // Derive the active chat id
  const activeChatId = isAdmin ? selectedChatId : user?.uid || null;
  const activeChat = useMemo(
    () => (activeChatId ? chats.find((c) => c.id === activeChatId) || null : null),
    [activeChatId, chats]
  );

  // Sync user metadata form from existing thread
  useEffect(() => {
    if (isAdmin) return;
    if (myChat) {
      setUserRole(myChat.userRole);
      setInstitutionName(myChat.institutionName || '');
      setTopic(myChat.topic);
    } else if (defaultInstName && !institutionName) {
      setInstitutionName(defaultInstName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, myChat?.id, myChat?.userRole, myChat?.institutionName, myChat?.topic, defaultInstName]);

  // Sorted & filtered chats for Admin
  const sortedAdminChats = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return [...chats]
      .sort((a, b) => {
        const ta =
          a.lastMessageAt && typeof (a.lastMessageAt as { toMillis?: () => number }).toMillis === 'function'
            ? (a.lastMessageAt as { toMillis: () => number }).toMillis()
            : 0;
        const tb =
          b.lastMessageAt && typeof (b.lastMessageAt as { toMillis?: () => number }).toMillis === 'function'
            ? (b.lastMessageAt as { toMillis: () => number }).toMillis()
            : 0;
        return tb - ta;
      })
      .filter((c) => {
        if (adminFilter === 'unread' && (c.unreadByAdmin || 0) <= 0) return false;
        if (adminFilter === 'open' && c.status !== 'open') return false;
        if (adminFilter === 'resolved' && c.status !== 'resolved') return false;
        if (q) {
          const hay = `${c.userName} ${c.institutionName || ''} ${SUPPORT_ROLE_LABELS[c.userRole]} ${SUPPORT_TOPIC_LABELS[c.topic]} ${c.lastMessageText}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      });
  }, [adminFilter, adminSearch, chats]);

  const hasMyChat = Boolean(myChat);

  // Subscribe to messages for the active chat thread
  useEffect(() => {
    if (!user || !activeChatId) {
      setMessages([]);
      return;
    }
    // Non-admin user without a chat document yet skips the messages query cleanly
    if (!isAdmin && !hasMyChat) {
      setMessages([]);
      return;
    }

    setLoadingMessages(true);
    const msgsQuery = query(
      collection(db, 'supportChats', activeChatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(120)
    );

    const unsubscribe = onSnapshot(
      msgsQuery,
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportMessage, 'id'>),
          }))
        );
        setLoadingMessages(false);
      },
      (err) => {
        console.error('Support messages listener error:', err);
        setLoadingMessages(false);
        try {
          handleFirestoreError(err, OperationType.LIST, `supportChats/${activeChatId}/messages`);
        } catch {
          onNotify('বার্তাগুলো লোড করা যায়নি। পুনরায় চেষ্টা করুন।');
        }
      }
    );

    return () => unsubscribe();
  }, [activeChatId, hasMyChat, isAdmin, onNotify, user]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChatId]);

  // Clear unread counter once per new unread state when viewing the active thread
  useEffect(() => {
    if (!user || !activeChat) return;
    const unreadCount = isAdmin ? activeChat.unreadByAdmin : activeChat.unreadByUser;
    if (unreadCount <= 0) return;

    const clearKey = `${activeChat.id}:${isAdmin ? 'admin' : 'user'}:${unreadCount}`;
    if (lastClearedUnreadRef.current === clearKey) return;
    lastClearedUnreadRef.current = clearKey;

    const chatRef = doc(db, 'supportChats', activeChat.id);
    const payload = isAdmin
      ? { unreadByAdmin: 0, updatedAt: serverTimestamp() }
      : { unreadByUser: 0, updatedAt: serverTimestamp() };

    void updateDoc(chatRef, payload).catch((err) => {
      console.error('Clear unread error:', err);
    });
  }, [activeChat, isAdmin, user]);

  async function handleSaveMeta() {
    if (!user || isAdmin || !myChat) {
      setEditingMeta(false);
      return;
    }
    const cleanName = (user.displayName || 'শিক্ষক / প্রতিনিধি').trim().slice(0, 100);
    const cleanInst = institutionName.trim().slice(0, 160);
    try {
      await updateDoc(doc(db, 'supportChats', user.uid), {
        userName: cleanName,
        userRole,
        institutionName: cleanInst,
        topic,
        updatedAt: serverTimestamp(),
      });
      setEditingMeta(false);
      onNotify('আপনার পরিচয় ও বিষয় আপডেট হয়েছে।');
    } catch (err) {
      console.error('Meta update error:', err);
      onNotify('তথ্য আপডেট করা যায়নি।');
    }
  }

  async function sendMessage(rawText: string, overrideTopic?: SupportChatTopic) {
    if (!user) {
      onRequireLogin();
      return;
    }
    const cleanText = stripControlChars(rawText, 1500);
    if (!cleanText || sending) return;
    if (!isAdmin) {
      const gate = checkActionCooldown('support_chat_send', 2_500);
      if (!gate.allowed) {
        onNotify(`অনুগ্রহ করে ${toBengaliDigits(gate.waitSeconds)} সেকেন্ড অপেক্ষা করে বার্তা পাঠান।`);
        return;
      }
    }

    const targetChatId = isAdmin ? selectedChatId : user.uid;
    if (!targetChatId) return;

    const preview = cleanText.slice(0, 300);
    const senderName = (
      isAdmin ? `${APP_BRAND_NAME} এডমিন` : user.displayName || 'শিক্ষক / প্রতিনিধি'
    )
      .trim()
      .slice(0, 100);

    setSending(true);
    try {
      const batch = writeBatch(db);
      const chatRef = doc(db, 'supportChats', targetChatId);
      const msgRef = doc(collection(db, 'supportChats', targetChatId, 'messages'));

      if (isAdmin) {
        if (!activeChat) {
          setSending(false);
          return;
        }
        batch.update(chatRef, {
          lastMessageText: preview,
          lastSenderRole: 'admin',
          unreadByAdmin: 0,
          unreadByUser: increment(1),
          updatedAt: serverTimestamp(),
          lastMessageAt: serverTimestamp(),
        });
        batch.set(msgRef, {
          chatId: targetChatId,
          senderId: user.uid,
          senderName,
          senderRole: 'admin',
          text: cleanText,
          createdAt: serverTimestamp(),
        });
      } else {
        const chosenTopic = overrideTopic || topic;
        const cleanInst = institutionName.trim().slice(0, 160);
        if (!myChat) {
          batch.set(chatRef, {
            userId: user.uid,
            userName: senderName,
            userRole,
            institutionName: cleanInst,
            topic: chosenTopic,
            lastMessageText: preview,
            lastSenderRole: 'user',
            status: 'open',
            unreadByAdmin: 1,
            unreadByUser: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            lastMessageAt: serverTimestamp(),
          });
        } else {
          batch.update(chatRef, {
            userName: senderName,
            userRole,
            institutionName: cleanInst,
            topic: chosenTopic,
            lastMessageText: preview,
            lastSenderRole: 'user',
            status: 'open',
            unreadByAdmin: increment(1),
            unreadByUser: 0,
            updatedAt: serverTimestamp(),
            lastMessageAt: serverTimestamp(),
          });
        }
        batch.set(msgRef, {
          chatId: targetChatId,
          senderId: user.uid,
          senderName,
          senderRole: 'user',
          text: cleanText,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setDraftText('');
      if (overrideTopic) setTopic(overrideTopic);
    } catch (err) {
      console.error('Send message error:', err);
      onNotify('বার্তা পাঠানো যায়নি। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।');
    } finally {
      setSending(false);
    }
  }

  async function handleToggleStatus() {
    if (!isAdmin || !activeChat || togglingStatus) return;
    const nextStatus = activeChat.status === 'open' ? 'resolved' : 'open';
    setTogglingStatus(true);
    try {
      await updateDoc(doc(db, 'supportChats', activeChat.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      onNotify(
        nextStatus === 'resolved'
          ? 'কথোপকথনটি সমাধান হিসেবে চিহ্নিত হয়েছে।'
          : 'কথোপকথনটি পুনরায় খোলা হয়েছে।'
      );
    } catch (err) {
      console.error('Toggle status error:', err);
      onNotify('স্ট্যাটাস পরিবর্তন করা যায়নি।');
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleDeleteChat(chatId: string) {
    if (!isAdmin || deletingId) return;
    setDeletingId(chatId);
    try {
      const msgSnap = await getDocs(query(collection(db, 'supportChats', chatId, 'messages'), limit(300)));
      const batch = writeBatch(db);
      msgSnap.docs.forEach((d) => batch.delete(d.ref));
      batch.delete(doc(db, 'supportChats', chatId));
      await batch.commit();
      // If more than 300 messages existed, safety cleanup loop not needed for typical support threads
      if (selectedChatId === chatId) setSelectedChatId(null);
      setConfirmDeleteId(null);
      onNotify('চ্যাট হিস্ট্রি মুছে ফেলা হয়েছে।');
    } catch (err) {
      console.error('Delete chat error:', err);
      try {
        await deleteDoc(doc(db, 'supportChats', chatId));
        if (selectedChatId === chatId) setSelectedChatId(null);
        setConfirmDeleteId(null);
        onNotify('চ্যাট থ্রেড মুছে ফেলা হয়েছে।');
      } catch {
        onNotify('চ্যাট মুছতে সমস্যা হয়েছে।');
      }
    } finally {
      setDeletingId(null);
    }
  }

  const totalAdminUnread = useMemo(
    () => (isAdmin ? chats.reduce((sum, c) => sum + (c.unreadByAdmin || 0), 0) : 0),
    [chats, isAdmin]
  );

  const inputCls =
    'w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="লাইভ হেল্প চ্যাট"
    >
      <div
        className={`animate-sheet-up w-full max-w-full min-w-0 ${
          isAdmin ? 'md:max-w-3xl lg:max-w-4xl' : 'md:max-w-xl'
        } h-[92dvh] md:h-[85vh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border ${
          isAdmin ? 'border-amber-400/50 dark:border-amber-500/40' : 'border-slate-200 dark:border-[#223330]'
        } overflow-hidden shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div
          className={`w-full min-w-0 flex items-center justify-between gap-2 px-3.5 sm:px-5 py-3 border-b shrink-0 ${
            isAdmin
              ? 'bg-gradient-to-r from-[#241B10] via-[#1C1610] to-[#241B10] text-amber-50 border-amber-500/40'
              : 'bg-teal-800 text-white border-teal-900'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <ModalBackButton
              variant="onDark"
              label={isAdmin && selectedChatId ? 'তালিকায় ফিরুন' : 'পেছনে যান'}
              onClick={() => {
                if (isAdmin && selectedChatId) {
                  setSelectedChatId(null);
                  setConfirmDeleteId(null);
                } else {
                  onClose();
                }
              }}
            />
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isAdmin ? 'bg-amber-500 text-slate-950' : 'bg-white/15 text-white'
              }`}
            >
              {isAdmin ? <ShieldCheck className="w-5 h-5" /> : <Headphones className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold truncate">
                  {isAdmin ? 'সুপার এডমিন সাপোর্ট ইনবক্স' : 'লাইভ হেল্প চ্যাট'}
                </h2>
                {isAdmin && totalAdminUnread > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums shrink-0">
                    {toBengaliDigits(totalAdminUnread)} অপঠিত
                  </span>
                )}
              </div>
              <p className={`text-[11px] truncate ${isAdmin ? 'text-amber-200/80' : 'text-teal-100'}`}>
                {isAdmin
                  ? 'শিক্ষক, স্কুল, কলেজ, মাদ্রাসা ও কোচিং মালিকদের রিয়েল-টাইম সহায়তা'
                  : 'অ্যাপ বা সেবা সংক্রান্ত যেকোনো প্রশ্ন বা সমস্যায় সরাসরি এডমিনের সাথে চ্যাট করুন'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center hover:bg-white/15 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {!user ? (
          /* Login Gate */
          <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5 overflow-y-auto">
            <div className="w-16 h-16 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/60 flex items-center justify-center text-teal-700 dark:text-teal-300">
              <MessageSquareText className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-md">
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                হেল্প চ্যাট শুরু করতে লগিন করুন
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                ব্যক্তিগত শিক্ষক, স্কুল, কলেজ, মাদ্রাসা বা কোচিং সেন্টারের মালিক/প্রতিনিধিরা অ্যাপ ও সেবা সংক্রান্ত যেকোনো প্রশ্ন বা সমস্যার জন্য সরাসরি <strong>{APP_BRAND_NAME}</strong> এডমিনের সাথে রিয়েল-টাইমে কথা বলতে পারবেন।
              </p>
            </div>

            <div className="w-full max-w-md grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left text-xs text-slate-700 dark:text-slate-300">
              <div className="rounded-xl border border-slate-200 dark:border-[#223330] bg-slate-50/70 dark:bg-[#0F1817] p-3">
                <p className="font-bold text-teal-800 dark:text-teal-300 mb-0.5">প্রতিষ্ঠান ও এডিট সহায়তা</p>
                <p className="text-slate-500 dark:text-slate-400">তালিকাভুক্তি, ছবি ও ঠিকানা আপডেট সংক্রান্ত প্রশ্ন</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-[#223330] bg-slate-50/70 dark:bg-[#0F1817] p-3">
                <p className="font-bold text-teal-800 dark:text-teal-300 mb-0.5">পেমেন্ট ও টেকনিক্যাল সাপোর্ট</p>
                <p className="text-slate-500 dark:text-slate-400">বিকাশ/নগদ যাচাই, প্রো প্ল্যান ও প্রশ্নপত্র জেনারেটর সমস্যা</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRequireLogin}
              className="btn-cta-hover min-h-[46px] px-6 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm"
            >
              <LogIn className="w-4 h-4" />
              Google দিয়ে লগিন করে চ্যাট শুরু করুন
            </button>
          </div>
        ) : isAdmin ? (
          /* Super Admin Split-Pane Live Inbox */
          <div className="flex-1 min-h-0 min-w-0 w-full max-w-full grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-[265px_minmax(0,1fr)] overflow-hidden">
            {/* Left Conversation List */}
            <aside
              className={`${
                selectedChatId ? 'hidden md:flex' : 'flex'
              } flex-col min-h-0 min-w-0 overflow-hidden border-r border-slate-200 dark:border-[#223330] bg-slate-50/60 dark:bg-[#0E1615]`}
            >
              <div className="p-2.5 sm:p-3 space-y-2 border-b border-slate-200 dark:border-[#223330] min-w-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={adminSearch}
                    onChange={(e) => setAdminSearch(e.target.value)}
                    placeholder="নাম, প্রতিষ্ঠান বা বিষয় খুঁজুন..."
                    className="w-full min-h-[38px] pl-8 pr-3 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1 min-w-0">
                  {(
                    [
                      { id: 'all', label: 'সব' },
                      { id: 'unread', label: 'অপঠিত' },
                      { id: 'open', label: 'খোলা' },
                      { id: 'resolved', label: 'সমাধান' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAdminFilter(f.id)}
                      className={`min-h-[32px] min-w-0 px-1 rounded-lg text-[10.5px] font-semibold truncate transition-colors ${
                        adminFilter === f.id
                          ? 'bg-amber-600 text-white'
                          : 'bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] text-slate-600 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-amber-950/20'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden divide-y divide-slate-200/80 dark:divide-[#1E2E2B]">
                {sortedAdminChats.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                    <MessageSquareText className="w-8 h-8 mx-auto opacity-40" />
                    <p>এই ফিল্টারে কোনো চ্যাট বার্তা নেই।</p>
                  </div>
                ) : (
                  sortedAdminChats.map((chat) => {
                    const isActive = chat.id === selectedChatId;
                    return (
                      <button
                        key={chat.id}
                        type="button"
                        onClick={() => {
                          setSelectedChatId(chat.id);
                          setConfirmDeleteId(null);
                        }}
                        className={`w-full min-w-0 overflow-hidden text-left p-3 transition-colors space-y-1.5 ${
                          isActive
                            ? 'bg-amber-100/80 dark:bg-amber-950/35 border-l-4 border-amber-500'
                            : 'hover:bg-slate-100/80 dark:hover:bg-[#162220]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {chat.userName}
                            </p>
                            <p className="text-[11px] text-amber-800 dark:text-amber-300 truncate">
                              {SUPPORT_ROLE_LABELS[chat.userRole]}
                              {chat.institutionName ? ` · ${chat.institutionName}` : ''}
                            </p>
                          </div>
                          <span className="text-[10px] text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                            {formatChatTime(chat.lastMessageAt)}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                          {chat.lastSenderRole === 'admin' ? 'আপনি: ' : ''}
                          {chat.lastMessageText}
                        </p>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                chat.status === 'resolved'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-teal-100 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                              }`}
                            >
                              {SUPPORT_STATUS_LABELS[chat.status]}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[130px]">
                              {SUPPORT_TOPIC_LABELS[chat.topic]}
                            </span>
                          </div>
                          {chat.unreadByAdmin > 0 && (
                            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                              {toBengaliDigits(chat.unreadByAdmin)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right Active Conversation Thread */}
            <section
              className={`${
                selectedChatId ? 'flex' : 'hidden md:flex'
              } flex-col min-h-0 min-w-0 w-full overflow-hidden bg-white dark:bg-[#131E1C]`}
            >
              {!activeChat ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500 dark:text-slate-400 space-y-2">
                  <Headphones className="w-10 h-10 opacity-35" />
                  <p className="text-sm font-semibold">বাম দিকের তালিকা থেকে একটি চ্যাট নির্বাচন করুন</p>
                  <p className="text-xs">নতুন কোনো শিক্ষক বা প্রতিষ্ঠানের বার্তা এলে সাথে সাথে এখানে দেখাবে।</p>
                </div>
              ) : (
                <>
                  {/* Thread Metadata Header */}
                  <div className="w-full min-w-0 px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 dark:border-[#223330] bg-amber-50/40 dark:bg-amber-950/15 flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold truncate">{activeChat.userName}</p>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            activeChat.status === 'resolved'
                              ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                              : 'bg-amber-200/70 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200'
                          }`}
                        >
                          {SUPPORT_STATUS_LABELS[activeChat.status]}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {SUPPORT_ROLE_LABELS[activeChat.userRole]}
                        {activeChat.institutionName ? ` · ${activeChat.institutionName}` : ''} ·{' '}
                        {SUPPORT_TOPIC_LABELS[activeChat.topic]}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={togglingStatus}
                        onClick={handleToggleStatus}
                        className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                          activeChat.status === 'open'
                            ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                            : 'border border-amber-500 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                        }`}
                      >
                        {activeChat.status === 'open' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            সমাধান হয়েছে
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            পুনরায় খুলুন
                          </>
                        )}
                      </button>

                      {confirmDeleteId === activeChat.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === activeChat.id}
                            onClick={() => handleDeleteChat(activeChat.id)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold"
                          >
                            {deletingId === activeChat.id ? 'মুছছে...' : 'নিশ্চিত'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-[#2B403C] text-[11px]"
                          >
                            বাতিল
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(activeChat.id)}
                          aria-label="চ্যাট মুছুন"
                          className="min-h-[34px] min-w-[34px] rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Messages Stream */}
                  <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 space-y-3 bg-slate-50/50 dark:bg-[#0D1514]">
                    {loadingMessages ? (
                      <p className="text-xs text-center text-slate-500 py-8">বার্তা লোড হচ্ছে...</p>
                    ) : messages.length === 0 ? (
                      <p className="text-xs text-center text-slate-500 py-8">এখনো কোনো বার্তা নেই।</p>
                    ) : (
                      messages.map((msg) => {
                        const mine = msg.senderRole === 'admin';
                        return (
                          <div key={msg.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                            <div
                              className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-xs ${
                                mine
                                  ? 'bg-amber-600 text-white rounded-br-sm'
                                  : 'bg-white dark:bg-[#162321] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-[#243734] rounded-bl-sm'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-3 mb-1">
                                <span
                                  className={`text-[10px] font-bold inline-flex items-center gap-1 ${
                                    mine ? 'text-amber-100' : 'text-teal-700 dark:text-teal-300'
                                  }`}
                                >
                                  {mine ? (
                                    <>
                                      <ShieldCheck className="w-3 h-3" />
                                      আপনি (সুপার এডমিন)
                                    </>
                                  ) : (
                                    msg.senderName
                                  )}
                                </span>
                                <span className={`text-[10px] tabular-nums ${mine ? 'text-amber-100/85' : 'text-slate-400'}`}>
                                  {formatChatTime(msg.createdAt)}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Admin Quick Reply Snippets */}
                  <div className="w-full max-w-full min-w-0 px-3 pt-2 pb-1 border-t border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] flex md:flex-wrap items-center gap-1.5 overflow-x-auto md:overflow-x-visible no-scrollbar shrink-0">
                    {ADMIN_QUICK_REPLIES.map((snippet, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setDraftText(snippet)}
                        className="px-2.5 py-1 rounded-lg border border-amber-300/70 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 text-[11px] text-amber-900 dark:text-amber-200 whitespace-nowrap shrink-0 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                      >
                        {snippet.slice(0, 28)}...
                      </button>
                    ))}
                  </div>

                  {/* Composer */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendMessage(draftText);
                    }}
                    className="w-full min-w-0 p-2.5 sm:p-3 bg-white dark:bg-[#131E1C] flex items-end gap-2 shrink-0"
                  >
                    <textarea
                      rows={1}
                      maxLength={1500}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void sendMessage(draftText);
                        }
                      }}
                      placeholder="শিক্ষক বা প্রতিষ্ঠান মালিককে উত্তর লিখুন..."
                      className="flex-1 min-w-0 w-full min-h-[42px] max-h-28 resize-y rounded-xl border border-slate-300 dark:border-[#2B403C] bg-slate-50 dark:bg-[#0F1817] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={sending || !draftText.trim()}
                      aria-label="উত্তর পাঠান"
                      className="min-h-[42px] px-3.5 sm:px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">{sending ? 'যাচ্ছে...' : 'পাঠান'}</span>
                    </button>
                  </form>
                </>
              )}
            </section>
          </div>
        ) : (
          /* Teacher / Institution Owner Chat View */
          <div className="flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden">
            {/* Compact Profile / Context Bar */}
            {!myChat || editingMeta ? (
              <div className="p-4 border-b border-slate-200 dark:border-[#223330] bg-teal-50/60 dark:bg-teal-950/25 space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4" />
                    আপনার পরিচয় ও সাহায্যের বিষয় নির্বাচন করুন
                  </p>
                  {myChat && (
                    <button
                      type="button"
                      onClick={() => setEditingMeta(false)}
                      className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                    >
                      বাতিল
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      আপনার পরিচয়
                    </label>
                    <select
                      value={userRole}
                      onChange={(e) => setUserRole(e.target.value as SupportChatRole)}
                      className={inputCls}
                    >
                      {(Object.keys(SUPPORT_ROLE_LABELS) as SupportChatRole[]).map((role) => (
                        <option key={role} value={role}>
                          {SUPPORT_ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      বিষয়
                    </label>
                    <select
                      value={topic}
                      onChange={(e) => setTopic(e.target.value as SupportChatTopic)}
                      className={inputCls}
                    >
                      {(Object.keys(SUPPORT_TOPIC_LABELS) as SupportChatTopic[]).map((t) => (
                        <option key={t} value={t}>
                          {SUPPORT_TOPIC_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      প্রতিষ্ঠানের নাম (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={institutionName}
                      onChange={(e) => setInstitutionName(e.target.value)}
                      placeholder="স্কুল / কলেজ / মাদ্রাসা / কোচিং"
                      className={inputCls}
                    />
                  </div>
                </div>

                {myChat && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveMeta()}
                      className="min-h-[36px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
                    >
                      তথ্য সংরক্ষণ করুন
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#223330] bg-slate-50/80 dark:bg-[#0F1817] flex items-center justify-between gap-2 text-xs shrink-0">
                <div className="min-w-0 flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {SUPPORT_ROLE_LABELS[myChat.userRole]}
                    {myChat.institutionName ? ` · ${myChat.institutionName}` : ''}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 text-[10px] font-semibold">
                    {SUPPORT_TOPIC_LABELS[myChat.topic]}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      myChat.status === 'resolved'
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {SUPPORT_STATUS_LABELS[myChat.status]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingMeta(true)}
                  className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  পরিবর্তন
                </button>
              </div>
            )}

            {/* Live Messages Stream */}
            <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 space-y-3 bg-slate-50/50 dark:bg-[#0D1514]">
              {loadingMessages ? (
                <p className="text-xs text-center text-slate-500 py-8">চ্যাট লোড হচ্ছে...</p>
              ) : messages.length === 0 ? (
                <div className="py-6 space-y-4">
                  <div className="text-center space-y-1">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      আসসালামু আলাইকুম, {user.displayName?.split(' ')[0] || 'স্যার'}!
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      নিচে আপনার প্রশ্ন লিখুন অথবা দ্রুত একটি বিষয় বেছে নিয়ে চ্যাট শুরু করুন।
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {USER_QUICK_PROMPTS.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void sendMessage(item.text, item.topic)}
                        disabled={sending}
                        className="text-left rounded-xl border border-teal-200 dark:border-teal-800/60 bg-white dark:bg-[#162321] hover:border-teal-500 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 transition-colors"
                      >
                        <span className="block text-[10px] font-bold text-teal-700 dark:text-teal-300 mb-0.5">
                          {SUPPORT_TOPIC_LABELS[item.topic]}
                        </span>
                        {item.text}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const mine = msg.senderRole === 'user';
                  return (
                    <div key={msg.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-xs ${
                          mine
                            ? 'bg-teal-700 text-white rounded-br-sm'
                            : 'bg-amber-50 dark:bg-amber-950/35 text-slate-900 dark:text-amber-50 border border-amber-300/70 dark:border-amber-700/60 rounded-bl-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-1">
                          <span
                            className={`text-[10px] font-bold inline-flex items-center gap-1 ${
                              mine ? 'text-teal-100' : 'text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {mine ? (
                              'আপনি'
                            ) : (
                              <>
                                <ShieldCheck className="w-3 h-3" />
                                সুপার এডমিন ({APP_BRAND_NAME})
                              </>
                            )}
                          </span>
                          <span className={`text-[10px] tabular-nums ${mine ? 'text-teal-100/80' : 'text-slate-500 dark:text-amber-200/70'}`}>
                            {formatChatTime(msg.createdAt)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Notice if resolved */}
            {myChat?.status === 'resolved' && (
              <div className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/30 border-t border-emerald-200 dark:border-emerald-900/50 text-[11px] text-emerald-800 dark:text-emerald-300 text-center shrink-0">
                এই সমস্যার সমাধান হয়েছে হিসেবে চিহ্নিত করা হয়েছে। নতুন কোনো প্রশ্ন থাকলে নিচে লিখে পাঠান—চ্যাট পুনরায় খুলে যাবে।
              </div>
            )}

            {/* Message Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(draftText);
              }}
              className="w-full min-w-0 p-2.5 sm:p-3 border-t border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] flex items-end gap-2 shrink-0"
            >
              <textarea
                rows={1}
                maxLength={1500}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(draftText);
                  }
                }}
                placeholder="আপনার প্রশ্ন বা সমস্যার বিবরণ লিখুন..."
                className="flex-1 min-w-0 w-full min-h-[44px] max-h-28 resize-y rounded-xl border border-slate-300 dark:border-[#2B403C] bg-slate-50 dark:bg-[#0F1817] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={sending || !draftText.trim()}
                aria-label="বার্তা পাঠান"
                className="btn-cta-hover min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{sending ? 'যাচ্ছে...' : 'পাঠান'}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
