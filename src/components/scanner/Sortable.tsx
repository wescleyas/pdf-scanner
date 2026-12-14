import type { ReactNode } from "react";
import { GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DndContext, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

/** Drag-to-reorder container. On touch, a short press starts the drag so scrolling still works. */
export function SortableArea({ ids, onMove, children, disabled }: { ids: string[]; onMove: (from: number, to: number) => void; children: ReactNode; disabled?: boolean }) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function end({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id)), to = ids.indexOf(String(over.id));
    if (from >= 0 && to >= 0) onMove(from, to);
  }
  return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
    <SortableContext items={ids} strategy={rectSortingStrategy} disabled={disabled ?? false}>{children}</SortableContext>
  </DndContext>;
}

export function SortableItem({ id, className, children, label, handle = false }: { id: string; className?: string; children: ReactNode; label: string; handle?: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return <div ref={setNodeRef} {...(handle ? {} : attributes)} {...(handle ? {} : listeners)} aria-roledescription="item arrastável" aria-label={label}
    className={`${className ?? ""} sortable ${isDragging ? "dragging" : ""}`}
    style={{ transform: CSS.Transform.toString(transform), transition, touchAction: "manipulation" }}>
    {handle && <Button ref={setActivatorNodeRef} variant="ghost" size="icon" className="file-drag-handle" {...attributes} {...listeners} aria-label={`Arrastar ${label}`} title="Arrastar para reordenar"><GripVertical /></Button>}
    {children}</div>;
}

export function moveTo<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list]; const [item] = copy.splice(from, 1);
  if (item !== undefined) copy.splice(to, 0, item);
  return copy;
}
