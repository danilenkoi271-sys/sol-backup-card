import { NavLink, Route, Routes } from "react-router-dom";
import Studio from "./pages/Studio";
import Scan from "./pages/Scan";
import PLogo from "./components/PLogo";

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-5 py-2.5 text-[15px] font-semibold transition ${isActive ? "bg-ink text-white" : "text-ink hover:bg-mist"}`;

export default function App() {
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 pb-16 sm:px-8">
      <header className="flex items-center justify-between py-5 print:hidden">
        <NavLink to="/" aria-label="paper" className="flex items-center gap-3"><PLogo className="h-11 w-11" /><span className="hidden text-[26px] font-extrabold leading-none tracking-[-0.045em] sm:block">paper</span></NavLink>
        <nav className="flex gap-1">
          <NavLink to="/" end className={link}>Make</NavLink>
          <NavLink to="/scan" className={link}>Scan</NavLink>
        </nav>
      </header>
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Studio />} />
          <Route path="*" element={<Scan />} />
        </Routes>
      </main>
      <footer className="pt-16 text-sm text-slate print:hidden">
        Runs entirely in your browser. Nothing is uploaded or stored.
      </footer>
    </div>
  );
}
