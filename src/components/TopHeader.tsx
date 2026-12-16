import React from "react";
import { User } from "firebase/auth";
import { PersonLineIcon } from "./PersonLineIcon";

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

        {/* Zone 3: Top-Right My Page Icon Button */}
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
              isMyPageOpen ? "btn-ink text-[#FBF8F2]" : "btn-paper text-[#1E1D1B]"
            }`}
          >
            <PersonLineIcon className="w-5 h-5" />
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
