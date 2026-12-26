import { useState } from 'react';
import {
  BookOpen,
  Calculator,
  CalendarClock,
  CheckSquare,
  Compass,
  Droplets,
  Heart,
  LayoutGrid,
  Lightbulb,
  MapPin,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { LearningProgressState } from '../data/dailyQuizBank';
import type { BloodDonor, BookExchangePost, LostFoundPost } from '../types';
import {
  SmartHubLearningTools,
  type LearningToolKey,
} from './SmartHubLearningTools';
import { SmartHubLifeTools, type LifeToolKey } from './SmartHubLifeTools';
import {
  SmartHubCommunityTools,
  type CommunityToolKey,
} from './SmartHubCommunityTools';

export type HubSectionId = 'all' | 'learning' | 'life' | 'community';

interface SmartHubViewProps {
  initialSection?: HubSectionId;
  learningProgress: LearningProgressState;
  user: User | null;
  isAdmin: boolean;
  lostFoundPosts: LostFoundPost[];
  bloodDonors: BloodDonor[];
  bookPosts: BookExchangePost[];
  onCreateLostFound: (data: Omit<LostFoundPost, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onUpdateLostFound: (id: string, patch: Partial<Omit<LostFoundPost, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDeleteLostFound: (id: string) => Promise<void>;
  onCreateBloodDonor: (data: Omit<BloodDonor, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onUpdateBloodDonor: (id: string, patch: Partial<Omit<BloodDonor, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDeleteBloodDonor: (id: string) => Promise<void>;
  onCreateBookPost: (data: Omit<BookExchangePost, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onUpdateBookPost: (id: string, patch: Partial<Omit<BookExchangePost, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDeleteBookPost: (id: string) => Promise<void>;
  onRequireLogin: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const QUICK_TOOL_LINKS: {
  id: string;
  label: string;
  section: HubSectionId;
  subTool: LearningToolKey | LifeToolKey | CommunityToolKey;
  icon: typeof Lightbulb;
}[] = [
  { id: 'brain_bite', label: 'ব্রেন বাইট', section: 'learning', subTool: 'brain_bite', icon: Lightbulb },
  { id: 'focus', label: 'পড়ার বন্ধু', section: 'learning', subTool: 'focus', icon: CalendarClock },
  { id: 'trivia', label: 'রাজশাহী বাজ', section: 'learning', subTool: 'trivia', icon: Compass },
  { id: 'flashcards', label: 'ফ্ল্যাশ-কার্ড', section: 'learning', subTool: 'flashcards', icon: BookOpen },
  { id: 'budget', label: 'বাজেট হিসাব', section: 'life', subTool: 'budget', icon: Calculator },
  { id: 'emergency', label: 'জরুরি কল', section: 'life', subTool: 'emergency', icon: ShieldAlert },
  { id: 'routes', label: 'রুট ও ভাড়া', section: 'life', subTool: 'routes', icon: MapPin },
  { id: 'parents', label: 'অভিভাবক গাইড', section: 'life', subTool: 'parents', icon: CheckSquare },
  { id: 'lost_found', label: 'হারানো-প্রাপ্তি', section: 'community', subTool: 'lost_found', icon: SearchCheck },
  { id: 'blood', label: 'রক্তের গ্রুপ', section: 'community', subTool: 'blood', icon: Droplets },
  { id: 'books', label: 'বই এক্সচেঞ্জ', section: 'community', subTool: 'books', icon: BookOpen },
  { id: 'positive', label: 'পজিটিভ দেয়াল', section: 'community', subTool: 'positive', icon: Heart },
];

export function SmartHubView({
  initialSection = 'all',
  learningProgress,
  user,
  isAdmin,
  lostFoundPosts,
  bloodDonors,
  bookPosts,
  onCreateLostFound,
  onUpdateLostFound,
  onDeleteLostFound,
  onCreateBloodDonor,
  onUpdateBloodDonor,
  onDeleteBloodDonor,
  onCreateBookPost,
  onUpdateBookPost,
  onDeleteBookPost,
  onRequireLogin,
  onNotify,
}: SmartHubViewProps) {
  const [section, setSection] = useState<HubSectionId>(initialSection);
  const [focusedLearning, setFocusedLearning] = useState<LearningToolKey | 'all'>('all');
  const [focusedLife, setFocusedLife] = useState<LifeToolKey | 'all'>('all');
  const [focusedCommunity, setFocusedCommunity] = useState<CommunityToolKey | 'all'>('all');

  function selectSection(next: HubSectionId) {
    setSection(next);
    setFocusedLearning('all');
    setFocusedLife('all');
    setFocusedCommunity('all');
  }

  function jumpToTool(link: (typeof QUICK_TOOL_LINKS)[number]) {
    setSection(link.section);
    if (link.section === 'learning') {
      setFocusedLearning(link.subTool as LearningToolKey);
      setFocusedLife('all');
      setFocusedCommunity('all');
    } else if (link.section === 'life') {
      setFocusedLife(link.subTool as LifeToolKey);
      setFocusedLearning('all');
      setFocusedCommunity('all');
    } else {
      setFocusedCommunity(link.subTool as CommunityToolKey);
      setFocusedLearning('all');
      setFocusedLife('all');
    }
  }

  const pendingCount = isAdmin
    ? lostFoundPosts.filter((p) => p.status === 'pending').length +
      bloodDonors.filter((d) => d.status === 'pending').length +
      bookPosts.filter((b) => b.status === 'pending').length
    : 0;

  return (
    <div className="space-y-5">
      {/* Calm, clean hub header — zero forced popups */}
      <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300">
              <Sparkles className="w-4 h-4" />
              রাজশাহী স্টুডেন্ট ও ফ্যামিলি স্মার্ট হাব
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              দৈনন্দিন শেখা, রাজশাহী লাইফ ও কমিউনিটি—এক জায়গায়
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              কোনো পপ-আপ বা বিরক্তি ছাড়াই ১২টি প্রয়োজনীয় ও আনন্দদায়ক টুল। পড়াশোনা, বাজেট, রুট, জরুরি সেবা, অভিভাবক চেকলিস্ট ও কমিউনিটি বোর্ড—সবই নিজের প্রয়োজনে ব্যবহার করুন।
            </p>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0">
            {(
              [
                { id: 'all', label: 'সব দেখুন', icon: LayoutGrid },
                { id: 'learning', label: 'শেখা ও ফোকাস', icon: Lightbulb },
                { id: 'life', label: 'রাজশাহী লাইফ', icon: Compass },
                {
                  id: 'community',
                  label: pendingCount > 0 ? `কমিউনিটি (${pendingCount})` : 'কমিউনিটি',
                  icon: Users,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectSection(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-[#192825] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#223632]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean compact 12-tool jump strip */}
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 pt-1">
          {QUICK_TOOL_LINKS.map((link) => {
            const Icon = link.icon;
            const isSelected =
              (link.section === 'learning' && section === 'learning' && focusedLearning === link.subTool) ||
              (link.section === 'life' && section === 'life' && focusedLife === link.subTool) ||
              (link.section === 'community' && section === 'community' && focusedCommunity === link.subTool);
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => jumpToTool(link)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 font-bold'
                    : 'border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50/70 dark:bg-[#0E1715] text-slate-700 dark:text-slate-200 hover:border-teal-500/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0 text-teal-700 dark:text-teal-300" />
                <span className="text-[11.5px] font-semibold truncate">{link.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 1: Daily Learning & Focus */}
      {(section === 'all' || section === 'learning') && (
        <div className="space-y-3">
          {section === 'all' && (
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                দৈনন্দিন শেখা ও ফোকাস
              </h2>
              <button
                type="button"
                onClick={() => selectSection('learning')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline whitespace-nowrap"
              >
                আলাদাভাবে দেখুন
              </button>
            </div>
          )}
          <SmartHubLearningTools
            learningProgress={learningProgress}
            activeSubTool={section === 'learning' ? focusedLearning : 'all'}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* Section 2: Rajshahi Life & Parents */}
      {(section === 'all' || section === 'life') && (
        <div className="space-y-3">
          {section === 'all' && (
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                রাজশাহী লাইফ, জরুরি সেবা ও অভিভাবক গাইড
              </h2>
              <button
                type="button"
                onClick={() => selectSection('life')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline whitespace-nowrap"
              >
                আলাদাভাবে দেখুন
              </button>
            </div>
          )}
          <SmartHubLifeTools
            activeSubTool={section === 'life' ? focusedLife : 'all'}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* Section 3: Community Boards & Positive Wall */}
      {(section === 'all' || section === 'community') && (
        <div className="space-y-3">
          {section === 'all' && (
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                কমিউনিটি বোর্ড ও পজিটিভ দেয়াল
              </h2>
              <button
                type="button"
                onClick={() => selectSection('community')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline whitespace-nowrap"
              >
                আলাদাভাবে দেখুন
              </button>
            </div>
          )}
          <SmartHubCommunityTools
            activeSubTool={section === 'community' ? focusedCommunity : 'all'}
            user={user}
            isAdmin={isAdmin}
            lostFoundPosts={lostFoundPosts}
            bloodDonors={bloodDonors}
            bookPosts={bookPosts}
            onCreateLostFound={onCreateLostFound}
            onUpdateLostFound={onUpdateLostFound}
            onDeleteLostFound={onDeleteLostFound}
            onCreateBloodDonor={onCreateBloodDonor}
            onUpdateBloodDonor={onUpdateBloodDonor}
            onDeleteBloodDonor={onDeleteBloodDonor}
            onCreateBookPost={onCreateBookPost}
            onUpdateBookPost={onUpdateBookPost}
            onDeleteBookPost={onDeleteBookPost}
            onRequireLogin={onRequireLogin}
            onNotify={onNotify}
          />
        </div>
      )}
    </div>
  );
}
