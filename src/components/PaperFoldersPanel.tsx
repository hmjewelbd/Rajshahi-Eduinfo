import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderPlus,
  Link2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  toBengaliDigits,
  type DriveLinkItem,
  type PaperFolder,
  type QuestionPaper,
} from '../types';

interface Props {
  folders: PaperFolder[];
  activeFolderId: string;
  savedPapers: QuestionPaper[];
  onSelectFolder: (folderId: string) => void;
  onCreateFolder: (name: string, note?: string) => string;
  onDeleteFolder: (folderId: string) => void;
  onAddDriveLink: (folderId: string, label: string, url: string) => void;
  onDeleteDriveLink: (folderId: string, linkId: string) => void;
  onLoadPaper: (paper: QuestionPaper) => void;
  onDeletePaper: (id: string) => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export function PaperFoldersPanel({
  folders,
  activeFolderId,
  savedPapers,
  onSelectFolder,
  onCreateFolder,
  onDeleteFolder,
  onAddDriveLink,
  onDeleteDriveLink,
  onLoadPaper,
  onDeletePaper,
  onExportBackup,
  onImportBackup,
}: Props) {
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderNote, setNewFolderNote] = useState('');
  const [showAddLink, setShowAddLink] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const selectedFolder = folders.find((f) => f.id === activeFolderId) || null;
  const visiblePapers = activeFolderId
    ? savedPapers.filter(
        (p) =>
          p.folderId === activeFolderId ||
          (selectedFolder && p.institutionHeader?.trim() === selectedFolder.name.trim())
      )
    : savedPapers;

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    const id = onCreateFolder(clean, newFolderNote.trim() || undefined);
    onSelectFolder(id);
    setNewFolderName('');
    setNewFolderNote('');
    setShowNewFolder(false);
  }

  function handleLinkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFolder) return;
    const cleanUrl = linkUrl.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      setLinkError('লিংকটি অবশ্যই https:// দিয়ে শুরু হতে হবে।');
      return;
    }
    setLinkError('');
    onAddDriveLink(
      selectedFolder.id,
      linkLabel.trim() || 'Google Drive ফাইল',
      cleanUrl
    );
    setLinkLabel('');
    setLinkUrl('');
    setShowAddLink(false);
  }

  async function handleCopyLink(link: DriveLinkItem) {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopiedId(link.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="no-print rounded-2xl border border-blue-100 dark:border-blue-900/50 bg-white dark:bg-[#0D1626] p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-blue-700 dark:text-blue-300 shrink-0" />
          <h3 className="text-sm font-bold">
            প্রতিষ্ঠান ফোল্ডার ও ব্যাকআপ ({toBengaliDigits(folders.length)})
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowNewFolder((v) => !v)}
            className="min-h-[34px] px-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            নতুন ফোল্ডার
          </button>
          <button
            type="button"
            onClick={onExportBackup}
            title="সব ফোল্ডার ও প্রশ্নপত্র ব্যাকআপ (.json)"
            className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
          >
            <Download className="w-3.5 h-3.5" />
            ব্যাকআপ
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="ব্যাকআপ ফাইল থেকে ফিরিয়ে আনুন (.json)"
            className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
          >
            <Upload className="w-3.5 h-3.5" />
            রিস্টোর
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBackup(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* New Folder Form */}
      {showNewFolder && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl bg-slate-50 dark:bg-[#0F1817] border border-slate-200 dark:border-[#223330] p-3 space-y-2"
        >
          <input
            type="text"
            required
            maxLength={120}
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="প্রতিষ্ঠানের নাম (যেমন: পদ্মা কোচিং সেন্টার)"
            className="w-full min-h-[40px] rounded-lg border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#0D1626] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <input
            type="text"
            maxLength={160}
            value={newFolderNote}
            onChange={(e) => setNewFolderNote(e.target.value)}
            placeholder="ঠিকানা বা নোট (ঐচ্ছিক)"
            className="w-full min-h-[38px] rounded-lg border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#0D1626] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewFolder(false)}
              className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="min-h-[34px] px-3.5 rounded-lg bg-blue-700 text-white text-xs font-semibold"
            >
              তৈরি করুন
            </button>
          </div>
        </form>
      )}

      {/* Folder List */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onSelectFolder('')}
          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            activeFolderId === ''
              ? 'bg-blue-700 text-white'
              : 'bg-blue-50/70 dark:bg-blue-950/35 text-blue-900 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50'
          }`}
        >
          সকল ({toBengaliDigits(savedPapers.length)})
        </button>
        {folders.map((folder) => {
          const count = savedPapers.filter(
            (p) =>
              p.folderId === folder.id ||
              p.institutionHeader?.trim() === folder.name.trim()
          ).length;
          const active = activeFolderId === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => onSelectFolder(folder.id)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 max-w-full transition-colors ${
                active
                  ? 'bg-blue-700 text-white'
                  : 'bg-blue-50/70 dark:bg-blue-950/35 text-blue-900 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50'
              }`}
            >
              <Folder className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[140px]">{folder.name}</span>
              <span className="opacity-80 tabular-nums">({toBengaliDigits(count)})</span>
            </button>
          );
        })}
      </div>

      {/* Selected Folder Details + Google Drive Links */}
      {selectedFolder && (
        <div className="rounded-xl bg-slate-50 dark:bg-[#0F1817] border border-slate-200 dark:border-[#223330] p-3 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{selectedFolder.name}</p>
              {selectedFolder.note && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedFolder.note}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddLink((v) => !v)}
                className="min-h-[30px] px-2 rounded-lg border border-blue-600/50 text-blue-700 dark:text-blue-300 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                ড্রাইভ লিংক
              </button>
              <button
                type="button"
                onClick={() => onDeleteFolder(selectedFolder.id)}
                aria-label="ফোল্ডার মুছুন"
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {showAddLink && (
            <form onSubmit={handleLinkSubmit} className="space-y-2 pt-1">
              <input
                type="text"
                maxLength={100}
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="লিংকের নাম (যেমন: মূল প্রশ্ন PDF / ২০২৫ ফোল্ডার)"
                className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] px-2.5 text-xs"
              />
              <input
                type="url"
                required
                maxLength={500}
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] px-2.5 text-xs"
              />
              {linkError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">{linkError}</p>
              )}
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddLink(false)}
                  className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B403C] text-[11px] font-semibold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[30px] px-3 rounded-lg bg-blue-700 text-white text-[11px] font-semibold"
                >
                  লিংক যুক্ত করুন
                </button>
              </div>
            </form>
          )}

          {selectedFolder.driveLinks.length > 0 && (
            <ul className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-[#223330]">
              {selectedFolder.driveLinks.map((lnk) => (
                <li
                  key={lnk.id}
                  className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-[#131E1C] rounded-lg px-2.5 py-1.5 border border-slate-200 dark:border-[#223330]"
                >
                  <a
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-300 font-semibold hover:underline truncate"
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{lnk.label}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                  </a>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(lnk)}
                      aria-label="লিংক কপি করুন"
                      className="p-1 text-slate-500 hover:text-blue-700"
                    >
                      {copiedId === lnk.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDriveLink(selectedFolder.id, lnk.id)}
                      aria-label="লিংক মুছুন"
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Saved Papers Inside Active Folder */}
      {visiblePapers.length === 0 ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 py-1">
          {selectedFolder
            ? `“${selectedFolder.name}” ফোল্ডারে এখনো কোনো প্রশ্নপত্র সেভ করা হয়নি।`
            : 'এখনো কোনো প্রশ্নপত্র সেভ করা হয়নি। প্রশ্নপত্র তৈরি করে “ফোল্ডারে সেভ” বাটনে ক্লিক করুন।'}
        </p>
      ) : (
        <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
          {visiblePapers.map((sp) => (
            <li
              key={sp.id || sp.title}
              className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#0F1817] border border-slate-200/80 dark:border-[#223330] px-3 py-2"
            >
              <button
                type="button"
                onClick={() => onLoadPaper(sp)}
                className="text-left min-w-0 flex-1 hover:text-blue-700 dark:hover:text-blue-300"
              >
                <p className="text-xs font-semibold truncate">{sp.title}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                  {sp.classLevel} · {sp.subject}
                  {sp.folderName ? ` · ${sp.folderName}` : ''}
                  {sp.setCode ? ` · সেট ${sp.setCode}` : ''}
                  {sp.totalMarks ? ` · ${toBengaliDigits(sp.totalMarks)} নম্বর` : ''}
                </p>
              </button>
              {sp.id && (
                <button
                  type="button"
                  onClick={() => onDeletePaper(sp.id!)}
                  aria-label="মুছুন"
                  className="p-1.5 text-slate-400 hover:text-rose-600 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
