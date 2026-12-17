import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Share2, X } from "lucide-react";
import { saveReceiptDataUrl, shareReceiptDataUrl } from "../utils/questUtils";

interface ReceiptPreviewModalProps {
  imageUrl: string | null;
  title?: string;
  onClose: () => void;
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({
  imageUrl,
  title = "모임 정산 영수증",
  onClose,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setFeedback(null);
  }, [imageUrl]);

  useEffect(() => {
    if (!imageUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [imageUrl]);

  if (!imageUrl) return null;

  const handleDownload = () => {
    const ok = saveReceiptDataUrl(imageUrl);
    setFeedback(
      ok
        ? "JPG 이미지 저장을 시작했습니다. 저장이 안 되면 위 이미지를 길게 눌러 저장해 주세요."
        : "위 이미지를 길게 눌러 사진첩에 저장해 주세요."
    );
  };

  const handleShare = async () => {
    const status = await shareReceiptDataUrl(imageUrl, title);
    if (status === "shared") {
      setFeedback("이미지 공유 메뉴가 열렸습니다.");
    } else if (status === "unsupported" || status === "failed") {
      setFeedback(
        "현재 브라우저에서는 이미지 직접 공유가 제한됩니다. '이미지 저장하기'를 누르거나 이미지를 길게 눌러 저장해 주세요."
      );
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="영수증 이미지 미리보기"
      className="fixed inset-0 z-50 bg-[#1E1D1B]/75 backdrop-blur-xs flex items-center justify-center p-3.5 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-[#FBF8F2] border-2 border-[#DED6C6] rounded-3xl p-4 sm:p-5 max-w-md w-full space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#1E1D1B]">
              영수증 이미지 미리보기
            </h3>
            <p className="text-[11px] sm:text-xs text-[#5E584F] mt-0.5 leading-snug">
              영수증을 확인한 뒤 이미지를 공유하거나 저장하세요.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="미리보기 닫기"
            className="w-8 h-8 rounded-xl bg-[#F4EFE6] border border-[#DED6C6] text-[#5E584F] hover:text-[#1E1D1B] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto rounded-2xl border border-[#DED6C6] bg-[#F4EFE6] p-1.5">
          <img
            src={imageUrl}
            alt="Planlog 정산 영수증 이미지"
            className="w-full h-auto block rounded-xl select-none"
          />
        </div>

        {feedback && (
          <p className="text-[11px] font-medium text-[#2F5940] bg-[#E3EDE6] border border-[#C6DBC9] rounded-xl px-3 py-2">
            {feedback}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="tactile-btn btn-pink h-10 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>이미지 공유하기</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="tactile-btn btn-ink h-10 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#EC5A92]" />
            <span>이미지 저장하기</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") return modalContent;
  return createPortal(modalContent, document.body);
};
