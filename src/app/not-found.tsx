import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-4">
      <h2 className="text-2xl font-bold text-neutral-900">Page Not Found</h2>
      <p className="text-xs text-neutral-500">The requested page does not exist or has been moved.</p>
      <Link
        href="/"
        className="px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white hover:bg-neutral-800 transition"
      >
        Return to Overview
      </Link>
    </div>
  );
}
