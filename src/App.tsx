import { useEffect, useState } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { LOCAL_USER, openDb, setCurrentDb } from './data/db';
import { createSupabaseRemote, supabase } from './data/supabase';
import { startSync } from './data/syncManager';
import { useSession } from './data/useSession';
import { Login } from './ui/Login';
import { Home } from './ui/Home';
import { Layout } from './ui/Layout';
import { FreeList } from './ui/free/FreeList';
import { FreeEditor } from './ui/free/FreeEditor';
import { FreeRun } from './ui/free/FreeRun';
import { RoutineList } from './ui/strength/RoutineList';
import { RoutineEditor } from './ui/strength/RoutineEditor';
import { StrengthRun } from './ui/strength/StrengthRun';
import { CardioForm } from './ui/register/CardioForm';
import { RegisterPage } from './ui/register/RegisterPage';
import { StrengthRegister } from './ui/register/StrengthRegister';

export function App() {
  const { loading, session } = useSession();
  // "Sem conta": usa só o banco local deste aparelho, mesmo com a nuvem configurada.
  const [guest, setGuest] = useState(() => localStorage.getItem(GUEST_KEY) === '1');

  function changeGuest(on: boolean) {
    if (on) localStorage.setItem(GUEST_KEY, '1');
    else localStorage.removeItem(GUEST_KEY);
    setGuest(on);
  }

  if (loading) return <div className="p-6 text-muted">Carregando…</div>;
  if (supabase && !session && !guest) return <Login onGuest={() => changeGuest(true)} />;

  const userId = session?.user.id ?? LOCAL_USER;
  const exit = !supabase
    ? undefined
    : session
      ? { label: 'Sair', run: () => void supabase?.auth.signOut() }
      : { label: 'Entrar', run: () => changeGuest(false) };
  return <Workspace key={userId} userId={userId} email={session?.user.email} exit={exit} />;
}

const GUEST_KEY = 'treinos:guest';

export interface ExitAction {
  label: string;
  run: () => void;
}

/** Abre o banco local da conta e liga a sincronização enquanto ela estiver em uso. */
function Workspace({ userId, email, exit }: { userId: string; email?: string; exit?: ExitAction }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const db = openDb(userId);
    setCurrentDb(db);
    const stopSync =
      supabase && userId !== LOCAL_USER ? startSync(db, createSupabaseRemote(supabase, userId)) : null;
    setReady(true);
    return () => {
      stopSync?.();
      setCurrentDb(null);
      db.close();
      setReady(false);
    };
  }, [userId]);

  if (!ready) return null;
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home email={email} exit={exit} />} />
          <Route path="fichas" element={<RoutineList />} />
          <Route path="registrar" element={<RegisterPage />} />
          <Route path="registrar/musculacao" element={<StrengthRegister />} />
          <Route path="livre" element={<FreeList />} />
        </Route>
        <Route path="fichas/nova" element={<RoutineEditor />} />
        <Route path="fichas/:id/editar" element={<RoutineEditor />} />
        <Route path="registrar/cardio" element={<CardioForm />} />
        <Route path="musculacao/:id/treinar" element={<StrengthRun />} />
        <Route path="livre/novo" element={<FreeEditor />} />
        <Route path="livre/:id/editar" element={<FreeEditor />} />
        <Route path="livre/:id/timer" element={<FreeRun />} />
      </Routes>
    </HashRouter>
  );
}
