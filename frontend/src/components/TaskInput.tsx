'use client'
import React from "react";
import { Circle, Clock, CheckCircle } from "@phosphor-icons/react";
import { useTranslation } from "../hooks/useTranslation";

type Status = "not_started" | "in_progress" | "completed";

type Props = {
  value: string;
  status: Status;
  /** Position in the list, starting at 1. Names the field ("Task 2"). */
  index: number;
  onChange: (value: string) => void;
  onStatusChange: (status: Status) => void;
};

export default function TaskInput({ value, status, index, onChange, onStatusChange }: Props) {
  const { t } = useTranslation();
  function nextStatus() {
    if (!value) return; // Prevent status change if task is empty
    if (status === "not_started") return onStatusChange("in_progress");
    if (status === "in_progress") return onStatusChange("completed");
    return onStatusChange("not_started");
  }

  const statusLabel = t(`status_${status}`);

  return (
    <div className="flex w-full items-center gap-2">
      {/* The status is in the name and also visible as text, not only in the icon.
          The name starts with the visible text so voice control ("tap In progress") works. */}
      <button
        onClick={nextStatus}
        aria-label={`${statusLabel}: ${value}. ${t("changeTaskStatus")}`}
        className={`flex min-h-11 min-w-[5.5rem] shrink-0 flex-col items-center justify-center rounded-lg px-1 ${!value ? "cursor-not-allowed opacity-50" : ""}`}
        type="button"
        disabled={!value}
      >
        {status === "not_started" && <Circle size={28} className="text-gray-600" aria-hidden />}
        {status === "in_progress" && <Clock size={28} className="text-blue-700" aria-hidden />}
        {status === "completed" && <CheckCircle size={28} className="text-green-700" aria-hidden />}
        <span className="text-xs text-gray-700">{statusLabel}</span>
      </button>
      <input
        type="text"
        className={`w-full rounded border border-gray-500 px-3 py-2 ${
          status === "completed" ? "text-gray-600 line-through" : ""
        }`}
        placeholder={t("taskPlaceholder")}
        value={value}
        maxLength={100}
        onChange={(e) => onChange(e.target.value)}
        aria-label={t("taskN", { n: index })}
        disabled={status === "completed"}
      />
    </div>
  );
}
