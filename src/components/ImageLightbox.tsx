import { useEffect } from "react";
import { X } from "lucide-react";

interface ImageLightboxProps {
  imageUrl: string | null;
  altText: string;
  onClose: () => void;
}

export function ImageLightbox({ imageUrl, altText, onClose }: ImageLightboxProps) {
  useEffect(() => {
    if (!imageUrl) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [imageUrl, onClose]);

  if (!imageUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="معاينة صورة الفرض"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 left-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
        aria-label="إغلاق المعاينة"
      >
        <X className="w-5 h-5" />
      </button>
      <img
        src={imageUrl}
        alt={altText}
        referrerPolicy="no-referrer"
        className="max-w-full max-h-[88vh] rounded-xl object-contain bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}
