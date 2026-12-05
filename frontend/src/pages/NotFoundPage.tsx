import { Link } from "react-router-dom";
import { LogoMark } from "@/components/brand/Logo";

export function NotFoundPage() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
      <LogoMark className="size-12" />
      <h1 className="text-xl font-semibold text-ink-50">This page isn't part of the build.</h1>
      <Link to="/" className="text-spark-400 underline underline-offset-4">
        Back to BuildMate
      </Link>
    </div>
  );
}
