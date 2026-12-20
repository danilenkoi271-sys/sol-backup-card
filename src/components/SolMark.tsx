export default function SolMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 78" className={className} aria-hidden>
      <defs>
        <linearGradient id="solg" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <g fill="url(#solg)">
        <path d="M17 0h83l-17 20H0z" />
        <path d="M0 29h83l17 20H17z" />
        <path d="M17 58h83l-17 20H0z" />
      </g>
    </svg>
  );
}
