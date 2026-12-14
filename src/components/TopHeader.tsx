import React from "react";
import { User } from "firebase/auth";

interface TopHeaderProps {
  user: User | null;
  isMyPageOpen: boolean;
  onToggleMyPage: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  user,
  isMyPageOpen,
  onToggleMyPage,
  onNavigateSection,
}) => {
  return (
    <header className="w-full border-b border-[#DED6C6] bg-[#F4EFE6]/95 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            if (isMyPageOpen) {
              e.preventDefault();
              onNavigateSection("top");
            }
          }}
          className="brand-wordmark text-xl sm:text-2xl whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9467E]"
        >
          Planlog
        </a>

        {/* Zone 2: Single-Line Navigation Links */}
        <nav
          aria-label="주요 섹션 이동"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5E584F]"
        >
          <a
            href="#setup"
            onClick={(e) => {
              if (isMyPageOpen) {
                e.preventDefault();
                onNavigateSection("setup");
              }
            }}
            className="hover:text-[#1E1D1B] transition-colors whitespace-nowrap shrink-0 py-1"
          >
            인원·예산 설정
          </a>
          <a
            href="#timeline"
            onClick={(e) => {
              if (isMyPageOpen) {
                e.preventDefault();
                onNavigateSection("timeline");
              }
            }}
            className="hover:text-[#1E1D1B] transition-colors whitespace-nowrap shrink-0 py-1"
          >
            동선 타임라인
          </a>
          <a
            href="#receipt"
            onClick={(e) => {
              if (isMyPageOpen) {
                e.preventDefault();
                onNavigateSection("receipt");
              }
            }}
            className="hover:text-[#1E1D1B] transition-colors whitespace-nowrap shrink-0 py-1"
          >
            정산 영수증
          </a>
        </nav>

        {/* Zone 3: Top-Right My Page Person Emoji Button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleMyPage}
            aria-label={isMyPageOpen ? "타임라인으로 돌아가기" : "마이페이지"}
            aria-pressed={isMyPageOpen}
            title={
              isMyPageOpen
                ? "타임라인으로 돌아가기"
                : user
                  ? `${user.displayName || "내"} 마이페이지`
                  : "마이페이지 (로그인)"
            }
            className={`relative tactile-btn w-10 h-10 p-0 flex items-center justify-center cursor-pointer overflow-hidden ${
              isMyPageOpen ? "btn-ink" : "btn-paper"
            }`}
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt="마이페이지"
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-lg object-cover"
              />
            ) : (
              <span aria-hidden="true" className="text-lg leading-none">
                👤
              </span>
            )}
            {user && (
              <span
                aria-hidden="true"
                className="absolute bottom-1 right-1 w-2 h-2 rounded-full bg-[#3D7051] ring-2 ring-[#FBF8F2]"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
