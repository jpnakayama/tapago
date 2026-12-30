import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LOCAL_USER, openDb, setCurrentDb } from './data/db';
import { createSupabaseRemote, supabase } from './data/supabase';
import { startSync } from './data/syncManager';
import { useSession } from './data/useSession';
import { Login } from './ui/Login';
import { Home } from './ui/Home';
import { Layout } from './ui/Layout';
import { Settings } from './ui/Settings';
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
  if (loading) return <div className="p-6 text-muted">Carregando…</div>;
  // Com a nuvem configurada o login é obrigatório; sem ela (desenvolvimento) o app roda só local.
  if (supabase && !session) return <Login />;

  const userId = session?.user.id ?? LOCAL_USER;
  const signOut = supabase && session ? () => void supabase?.auth.signOut() : undefined;
  return <Workspace key={userId} userId={userId} email={session?.user.email} onSignOut={signOut} />;
}

/** Abre o banco local da conta e liga a sincronização enquanto ela estiver em uso. */
function Workspace({ userId, email, onSignOut }: { userId: string; email?: string; onSignOut?: () => void }) {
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
          <Route index element={<Home email={email} />} />
          <Route path="config" element={<Settings email={email} onSignOut={onSignOut} />} />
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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
