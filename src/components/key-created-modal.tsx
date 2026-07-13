"use client";

interface KeyCreatedModalProps {
  apiKey: string;
  onClose: () => void;
}

export function KeyCreatedModal({ apiKey, onClose }: KeyCreatedModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-lg bg-white p-6 dark:bg-zinc-950">
        <h3 className="text-lg font-semibold">API Key created</h3>
        <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
          Copy this key now — it will not be shown again.
        </p>
        <code className="mt-3 block break-all rounded border bg-zinc-50 px-3 py-2 text-sm dark:bg-zinc-900">
          {apiKey}
        </code>
        <div className="mt-4 flex gap-2">
          <button
            onClick={() => navigator.clipboard.writeText(apiKey)}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm text-white dark:bg-white dark:text-zinc-900"
          >
            Copy
          </button>
          <button
            onClick={onClose}
            className="rounded-md border px-4 py-2 text-sm"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
