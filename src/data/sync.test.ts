import { describe, expect, it } from 'vitest';
import type { WorkoutLog } from '../domain/schema';
import { GymDB } from './db';
import { createRepositories, type Draft } from './repository';
import { syncOnce, type PushRow, type RemoteRow, type RemoteStore } from './sync';

/** Nuvem em memória com as mesmas regras do SQL: vence o updated_at mais recente. */
function fakeRemote(): RemoteStore {
  const tables = new Map<string, Map<string, RemoteRow>>();
  let clock = 0;
  const tick = () => new Date(Date.UTC(2027, 0, 1) + ++clock).toISOString();
  const rowsOf = (t: string) => tables.get(t) ?? tables.set(t, new Map()).get(t)!;
  return {
    async pull(table, since) {
      return [...rowsOf(table).values()]
        .filter((r) => !since || r.server_updated_at >= since)
        .sort((a, b) => a.server_updated_at.localeCompare(b.server_updated_at));
    },
    async push(table, rows: PushRow[]) {
      for (const row of rows) {
        const old = rowsOf(table).get(row.id);
        if (old && row.updated_at < old.data.updatedAt) continue;
        rowsOf(table).set(row.id, { id: row.id, data: row.data, server_updated_at: tick() });
      }
    },
  };
}

let seq = 0;
function device() {
  const db = new GymDB(`test-${++seq}-${Math.random()}`);
  return { db, repos: createRepositories(() => db) };
}

const log = (over: Partial<Draft<WorkoutLog>> = {}): Draft<WorkoutLog> => ({
  date: '2027-01-04',
  mode: 'free',
  title: 'Core',
  muscleGroups: ['Core / Abdômen'],
  ...over,
});

const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));

describe('repositório local', () => {
  it('salva, lista, atualiza e exclui logicamente', async () => {
    const { db, repos } = device();
    const saved = await repos.logs.save(log());
    expect(saved.id).toBeTruthy();
    expect(saved.createdAt).toBe(saved.updatedAt);

    await wait();
    const edited = await repos.logs.save({ ...saved, title: 'Core 10m' });
    expect(edited.createdAt).toBe(saved.createdAt);
    expect(edited.updatedAt > saved.updatedAt).toBe(true);
    expect(await repos.logs.list()).toHaveLength(1);

    await repos.logs.remove(saved.id);
    expect(await repos.logs.list()).toHaveLength(0);
    expect(await repos.logs.get(saved.id)).toBeUndefined();
    expect((await db.logs.get(saved.id))?.deletedAt).toBeTruthy();
  });

  it('filtra logs por ano', async () => {
    const { repos } = device();
    await repos.logs.save(log({ date: '2026-12-31' }));
    await repos.logs.save(log({ date: '2027-01-01' }));
    await repos.logs.save(log({ date: '2027-12-31' }));
    expect(await repos.logs.listByYear(2027)).toHaveLength(2);
  });

  it('editar um preset do sistema cria uma cópia custom', async () => {
    const { repos } = device();
    const preset = (await repos.templates.get('preset-core-10m'))!;
    const copy = await repos.templates.save({ ...preset, name: 'Meu core' });
    expect(copy.id).not.toBe(preset.id);
    expect(copy.isSystemPreset).toBe(false);
    expect(copy.category).toBe('custom');
    expect((await repos.templates.get('preset-core-10m'))!.name).toBe(preset.name);
    expect((await repos.templates.list()).filter((t) => !t.isSystemPreset)).toHaveLength(1);
  });
});

describe('sincronização', () => {
  it('leva registros de um aparelho para o outro', async () => {
    const remote = fakeRemote();
    const a = device();
    const b = device();
    const saved = await a.repos.logs.save(log());

    expect(await syncOnce(a.db, remote)).toEqual({ pulled: 0, pushed: 1 });
    expect(await a.db.logs.where('dirty').equals(1).count()).toBe(0);
    expect((await syncOnce(b.db, remote)).pulled).toBe(1);
    expect(await b.repos.logs.get(saved.id)).toEqual(saved);

    // rodar de novo não muda nada
    expect(await syncOnce(a.db, remote)).toEqual({ pulled: 0, pushed: 0 });
    expect(await syncOnce(b.db, remote)).toEqual({ pulled: 0, pushed: 0 });
  });

  it('em conflito vence a edição mais recente', async () => {
    const remote = fakeRemote();
    const a = device();
    const b = device();
    const saved = await a.repos.logs.save(log());
    await syncOnce(a.db, remote);
    await syncOnce(b.db, remote);

    await a.repos.logs.save({ ...saved, title: 'edição antiga' });
    await wait();
    await b.repos.logs.save({ ...saved, title: 'edição nova' });

    await syncOnce(b.db, remote);
    await syncOnce(a.db, remote); // a baixa a edição nova e não a sobrescreve
    await syncOnce(b.db, remote);

    expect((await a.repos.logs.get(saved.id))?.title).toBe('edição nova');
    expect((await b.repos.logs.get(saved.id))?.title).toBe('edição nova');
  });

  it('propaga exclusões', async () => {
    const remote = fakeRemote();
    const a = device();
    const b = device();
    const saved = await a.repos.logs.save(log());
    await syncOnce(a.db, remote);
    await syncOnce(b.db, remote);

    await wait();
    await b.repos.logs.remove(saved.id);
    await syncOnce(b.db, remote);
    await syncOnce(a.db, remote);
    expect(await a.repos.logs.list()).toHaveLength(0);
  });

  it('sincroniza fichas e circuitos próprios', async () => {
    const remote = fakeRemote();
    const a = device();
    const b = device();
    await a.repos.routines.save({ code: 'A', title: 'Treino A', exercises: [] });
    const preset = (await a.repos.templates.get('preset-tabata-classico'))!;
    await a.repos.templates.save({ ...preset, name: 'Meu tabata' });
    await syncOnce(a.db, remote);
    await syncOnce(b.db, remote);
    expect(await b.repos.routines.list()).toHaveLength(1);
    expect((await b.repos.templates.list()).filter((t) => !t.isSystemPreset)).toHaveLength(1);
  });
});

describe('fichas compartilhadas', () => {
  it('a ficha de uma conta chega à outra mesmo que seja mais antiga que a última sincronização dela', async () => {
    const remote = fakeRemote();
    const me = device();
    const partner = device();

    // eu já tinha uma ficha na nuvem antes de as fichas serem compartilhadas
    const mine = await me.repos.routines.save({ code: 'A', title: 'Peito', exercises: [] });
    await syncOnce(me.db, remote);

    // a outra conta cria a dela e sincroniza várias vezes (o cursor dela avança)
    await partner.repos.routines.save({ code: 'B', title: 'Pernas', exercises: [] });
    await syncOnce(partner.db, remote);
    await syncOnce(partner.db, remote);

    expect((await partner.repos.routines.list()).map((r) => r.code).sort()).toEqual(['A', 'B']);
    await syncOnce(me.db, remote);
    expect((await me.repos.routines.list()).map((r) => r.code).sort()).toEqual(['A', 'B']);

    // a edição feita por uma conta vale para a outra
    await wait();
    await partner.repos.routines.save({ ...mine, title: 'Peito e ombros' });
    await syncOnce(partner.db, remote);
    await syncOnce(me.db, remote);
    expect((await me.repos.routines.get(mine.id))?.title).toBe('Peito e ombros');
  });

  it('as fichas são sempre baixadas por inteiro; treinos seguem usando o cursor', async () => {
    const calls: [string, string | null][] = [];
    const inner = fakeRemote();
    const remote = { ...inner, pull: (table: string, since: string | null) => (calls.push([table, since]), inner.pull(table, since)) };
    const a = device();
    await a.repos.routines.save({ code: 'A', title: 'Peito', exercises: [] });
    await a.repos.logs.save(log());
    await syncOnce(a.db, remote);
    await syncOnce(a.db, remote);
    await syncOnce(a.db, remote);
    const third = calls.slice(-3);
    expect(third.find(([t]) => t === 'strength_routines')?.[1]).toBeNull();
    expect(third.find(([t]) => t === 'workout_logs')?.[1]).not.toBeNull();
  });
});
