export default function SolMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 80" className={className} aria-hidden>
      <defs>
        <linearGradient id="solg" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <g fill="url(#solg)">
        <path d="M17 2h83l-17 17H0z" transform="translate(0 0) scale(1 .9)" />
        <path d="M0 31h83l17 17H17z" transform="scale(1 .9) translate(0 -2)" />
        <path d="M17 60h83l-17 17H0z" transform="scale(1 .9) translate(0 4)" />
      </g>
    </svg>
  );
}
