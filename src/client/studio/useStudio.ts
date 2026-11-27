import { useCallback, useRef, useState } from "react";
import type { Scene } from "@/shared/scene";

/** The scene being edited, with undo and redo. */
export function useSceneHistory(initial: Scene) {
  const [scene, setScene] = useState(initial);
  const past = useRef<Scene[]>([]);
  const future = useRef<Scene[]>([]);
  const current = useRef(initial);
  current.current = scene;
  const [, bump] = useState(0);

  const commit = useCallback((next: Scene | ((s: Scene) => Scene)) => {
    const value = typeof next === "function" ? next(current.current) : next;
    past.current.push(current.current);
    if (past.current.length > 200) past.current.shift();
    future.current = [];
    current.current = value;
    setScene(value);
  }, []);
  /** A change that isn't an edit step of its own (the camera moving). */
  const replace = useCallback((next: (s: Scene) => Scene) => {
    const value = next(current.current);
    current.current = value;
    setScene(value);
  }, []);
  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(current.current);
    current.current = prev;
    setScene(prev);
    bump((n) => n + 1);
  }, []);
  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(current.current);
    current.current = next;
    setScene(next);
    bump((n) => n + 1);
  }, []);
  return {
    scene,
    current,
    commit,
    replace,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  };
}
