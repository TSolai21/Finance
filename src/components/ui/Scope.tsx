import { useWorkspace } from "@/store/workspace";
export function Scope() {
  const { center, reset } = useWorkspace();
  return center.id ? (
    <div className="flex items-center gap-4 text-sm text-slate-700">
      <b>{center.name}</b>
      <button
        type="button"
        onClick={reset}
        className="underline text-indigo-700"
      >
        Show all centers
      </button>
    </div>
  ) : null;
}
