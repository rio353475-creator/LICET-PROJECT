import { useState } from "react";
import { Ic } from "./Ic";

export function QuestPopup({ goal, onAccept }: { goal: number; onAccept: () => void }) {
  const [open, setOpen] = useState(() => {
    try { return !sessionStorage.getItem("questSeen"); } catch { return true; }
  });
  if (!open) return null;
  const close = () => {
    try { sessionStorage.setItem("questSeen", "1"); } catch { /* ignore */ }
    setOpen(false);
  };
  return (
    <div className="popup-shade" role="dialog" aria-modal="true" aria-label="Daily quest" onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="sys popup p-4 sm:p-6 text-center space-y-4">
        <h2 className="sys-title flex items-center justify-center gap-2"><Ic n="bell" />Notification</h2>
        <p className="font-semibold">Daily quest has arrived.</p>
        <p className="text-sm app-muted">Study {goal} hours · Focus 25 minutes · Drink 6 glasses of water</p>
        <div className="flex flex-col-reverse sm:flex-row justify-center gap-2.5 sm:gap-3">
          <button type="button" className="app-btn-secondary w-full sm:w-auto px-6 py-2.5 sm:py-2 rounded-lg font-medium" onClick={close}>Later</button>
          <button type="button" autoFocus className="app-btn-primary w-full sm:w-auto px-6 py-2.5 sm:py-2 rounded-lg font-semibold" onClick={() => { close(); onAccept(); }}>Accept</button>
        </div>
      </div>
    </div>
  );
}
