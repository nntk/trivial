import type { RefObject } from 'react';
import { ImagePlus, X } from 'lucide-react';
import type { UiTextMap } from '../../../i18n';

export interface ProofPhotoTabProps {
  uploadedImage: string | null;
  fileInputRef: RefObject<HTMLInputElement>;
  t: UiTextMap;
  onImageFile: (file: File) => void;
  onClearImage: () => void;
}

export function ProofPhotoTab({
  uploadedImage,
  fileInputRef,
  t,
  onImageFile,
  onClearImage
}: ProofPhotoTabProps) {
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f) onImageFile(f);
      }}
      className="rounded-xl border-2 border-dashed border-slate-700/90 bg-slate-900/50 p-4 text-center space-y-2.5"
    >
      {uploadedImage ? (
        <div className="relative inline-block max-w-full">
          <img
            src={uploadedImage}
            alt="Uploaded proof"
            className="max-h-64 rounded-lg border border-slate-700 mx-auto object-contain"
          />
          <button
            type="button"
            onClick={onClearImage}
            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-950/90 hover:bg-rose-600 text-white flex items-center justify-center border border-slate-700 transition"
            aria-label={t.proofClear}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <>
          <ImagePlus className="w-7 h-7 text-sky-400/80 mx-auto" />
          <p className="text-xs text-slate-400 max-w-md mx-auto">{t.proofUploadHint}</p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-1.5 rounded-lg bg-surface hover:bg-elevated border border-line text-xs font-medium text-ink transition inline-flex items-center gap-1.5"
          >
            <ImagePlus className="w-3.5 h-3.5 text-axiom" />
            <span>{t.proofTabPhoto}</span>
          </button>
        </>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImageFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}
