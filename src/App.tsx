import { NavLink, Route, Routes } from "react-router-dom";
import Studio from "./pages/Studio";
import Scan from "./pages/Scan";
import PaperMark from "./components/PaperMark";

const link = ({ isActive }: { isActive: boolean }) => `text-sm transition ${isActive ? "text-white" : "text-white/40 hover:text-white/80"}`;

export default function App() {
  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col px-5 pb-10">
      <header className="flex items-center justify-between py-6 print:hidden">
        <NavLink to="/" className="opacity-90"><span className="flex items-center gap-2 text-sm font-medium tracking-tight"><PaperMark className="h-4 w-auto" />paperwallet</span></NavLink>
        <nav className="flex gap-6">
          <NavLink to="/" end className={link}>make</NavLink>
          <NavLink to="/scan" className={link}>scan</NavLink>
        </nav>
      </header>
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Studio />} />
          <Route path="*" element={<Scan />} />
        </Routes>
      </main>
    </div>
  );
}
