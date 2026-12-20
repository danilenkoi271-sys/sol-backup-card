import { NavLink, Route, Routes } from "react-router-dom";
import Studio from "./pages/Studio";
import Scan from "./pages/Scan";
import SolMark from "./components/SolMark";

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-1.5 text-sm font-medium transition ${isActive ? "bg-white/10 text-white" : "text-white/55 hover:text-white"}`;

export default function App() {
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 pb-16 sm:px-6">
      <header className="flex items-center justify-between py-5 print:hidden">
        <NavLink to="/" className="flex items-center gap-2.5">
          <SolMark className="h-6 w-6" />
          <span className="text-lg font-bold tracking-tight">Backup<span className="sol-text">Card</span></span>
        </NavLink>
        <nav className="flex gap-1">
          <NavLink to="/" end className={link}>Make a card</NavLink>
          <NavLink to="/scan" className={link}>Read a card</NavLink>
        </nav>
      </header>
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Studio />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="*" element={<Scan />} />
        </Routes>
      </main>
      <footer className="mt-12 text-center text-xs text-white/35 print:hidden">
        Everything happens in your browser — nothing is uploaded or stored. Fan-made, not affiliated with Solana Labs.
      </footer>
    </div>
  );
}
