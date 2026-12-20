export default function PaperMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 72" className={className} aria-hidden>
      <defs>
        <linearGradient id="pwg" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <path d="M10 0H70L100 30V62A10 10 0 0 1 90 72H10A10 10 0 0 1 0 62V10A10 10 0 0 1 10 0Z" fill="url(#pwg)" />
      <path d="M70 0V30H100Z" fill="#0A0A0F" fillOpacity=".38" />
      <circle cx="80" cy="52" r="6.5" fill="#0A0A0F" />
    </svg>
  );
}
