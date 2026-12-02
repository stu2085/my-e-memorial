"use client";

import { CSS } from "@dnd-kit/utilities";
import { useSortable } from "@dnd-kit/sortable";

type SortableGalleryPhotoCardProps = {
  id: string;
  photo: string;
  index: number;
  note: string;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  onMove: (from: number, to: number) => void;
  onNoteChange: (index: number, value: string) => void;
  onDelete: (index: number) => void;
};

export default function SortableGalleryPhotoCard({
  id,
  photo,
  index,
  note,
  canMoveEarlier,
  canMoveLater,
  onMove,
  onNoteChange,
  onDelete,
}: SortableGalleryPhotoCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !canMoveEarlier && !canMoveLater });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-2xl border border-stone-200 bg-white p-3 ${
        isDragging ? "opacity-60 shadow-lg" : ""
      }`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={!canMoveEarlier && !canMoveLater}
        aria-label={`Drag to reorder photo ${index + 1}`}
        className="mb-2 w-full touch-none rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-700 active:scale-95"
      >
        ≡ Drag to reorder
      </button>

      <img
        src={photo}
        alt={`Gallery photo ${index + 1}`}
        className="h-36 w-full rounded-2xl object-cover"
      />

      <div className="mt-2 flex flex-wrap gap-1">
        <button
          type="button"
          disabled={!canMoveEarlier}
          onClick={() => onMove(index, index - 1)}
          aria-label={`Move earlier: gallery photo ${index + 1}`}
          className="min-h-11 flex-1 rounded-lg border border-stone-300 px-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40"
        >
          Move earlier
        </button>
        <button
          type="button"
          disabled={!canMoveLater}
          onClick={() => onMove(index, index + 1)}
          aria-label={`Move later: gallery photo ${index + 1}`}
          className="min-h-11 flex-1 rounded-lg border border-stone-300 px-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40"
        >
          Move later
        </button>
      </div>

      <textarea
        maxLength={35}
        value={note}
        onChange={(e) => onNoteChange(index, e.target.value)}
        rows={3}
        placeholder="Add a description for this photo..."
        className="mt-3 w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900"
      />
      <p className="mt-1 text-right text-xs text-stone-500">
        {String(note).length} / 35
      </p>

      <button
        type="button"
        onClick={() => onDelete(index)}
        className="mt-3 w-full rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
      >
        Delete Photo
      </button>
    </div>
  );
}