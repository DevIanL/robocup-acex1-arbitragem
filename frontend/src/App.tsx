import { NavLink, Route, Routes } from "react-router-dom";
import { Home } from "./pages/Home";
import { Telao } from "./pages/Telao";
import { Arbitro } from "./pages/Arbitro";
import { Admin } from "./pages/Admin";
import { NotificationsProvider } from "./components/Notifications";

export default function App() {
  return (
    <NotificationsProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/arbitro" element={<Arbitro />} />
          <Route path="/arbitro/:partidaId" element={<Arbitro />} />
        </Route>
        {/* Telão é tela cheia, sem navbar */}
        <Route path="/telao" element={<Telao />} />
      </Routes>
    </NotificationsProvider>
  );
}

import { Outlet } from "react-router-dom";

function Layout() {
  return (
    <>
      <nav className="navbar">
        <span className="brand">🤖 ACEX1</span>
        <NavLink to="/" end>
          Início
        </NavLink>
        <NavLink to="/admin">Organização</NavLink>
        <NavLink to="/arbitro">Árbitro</NavLink>
        <span className="spacer" />
        <NavLink to="/telao">Telão ↗</NavLink>
      </nav>
      <Outlet />
    </>
  );
}
