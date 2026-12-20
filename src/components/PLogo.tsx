import { useId } from "react";
import { P_CENTER, P_PATH } from "../lib/logo";

export default function PLogo({ className = "" }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label="paper">
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#000" stroke={`url(#${id})`} strokeWidth="4.5" />
      <path d={P_PATH} fill="#fff" fillRule="evenodd" transform={`translate(50 50) scale(1.15) translate(${-P_CENTER[0]} ${-P_CENTER[1]})`} />
    </svg>
  );
}
