import { CircleAlert, CircleCheck, Info } from "lucide-react";

export function NoticeIcon({ type }: { type: string }) {
  const Icon = type === "error" ? CircleAlert : type === "success" ? CircleCheck : Info;
  return <Icon aria-hidden="true" size={18} className="inline-block mr-2 align-text-bottom" />;
}
