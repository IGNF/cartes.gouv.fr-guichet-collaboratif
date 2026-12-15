import { useEffect } from "react";

export const isEditableTarget = (target: EventTarget | null) =>
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable);

//Hook to handle key events
export default function useKeyEvent(event: "keydown" | "keyup", handler: (e: KeyboardEvent) => void, enabled = true) {
    useEffect(() => {
        if (!enabled) return;
        document.addEventListener(event, handler);
        return () => document.removeEventListener(event, handler);
    }, [event, handler, enabled]);
}
