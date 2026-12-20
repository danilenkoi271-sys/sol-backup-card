import { useEffect, useState } from "react";

/** Full-size look at the card, front and back, right on the page. No download needed. */
export default function CardViewer({ backUrl, startOnBack, onClose }: { backUrl: string; startOnBack: boolean; onClose: () => void }) {
  const [back, setBack] = useState(startOnBack);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/90 px-4 backdrop-blur-xl print:hidden" onClick={onClose}>
      <button className="absolute right-5 top-5 grid h-12 w-12 place-items-center rounded-full bg-mist text-2xl font-semibold transition hover:bg-[#e4e4e6]" onClick={onClose} aria-label="Close">×</button>
      <div className="flip w-full max-w-[1040px]" onClick={(e) => { e.stopPropagation(); setBack((b) => !b); }}>
        <div className={`flip-inner ${back ? "is-back" : ""}`} style={{ aspectRatio: "85.6 / 53.98" }}>
          <div className="flip-face"><img src="/card-front.png" alt="Front of the card" className="card-img" /></div>
          <div className="flip-face back"><img src={backUrl} alt="Back of the card" className="card-img" style={{ borderRadius: "4.2% / 6.7%" }} /></div>
        </div>
      </div>
      <div className="seg mt-8 bg-mist" onClick={(e) => e.stopPropagation()}>
        <button className={!back ? "on" : ""} onClick={() => setBack(false)}>Front</button>
        <button className={back ? "on" : ""} onClick={() => setBack(true)}>Back</button>
      </div>
      <p className="mt-4 text-sm text-slate">Click the card to flip it.</p>
    </div>
  );
}
