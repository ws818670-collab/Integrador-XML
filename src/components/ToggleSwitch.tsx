import React from "react";

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  labelOn?: string;
  labelOff?: string;
}

export default function ToggleSwitch({ checked, onChange, disabled }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      className={`relative inline-flex items-center h-5 w-9 rounded-full transition-colors focus:outline-none border border-gray-300 ${checked ? "bg-green-500" : "bg-gray-300"} ${disabled ? "opacity-50 cursor-not-allowed" : "hover:brightness-95"}`}
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      aria-pressed={checked}
      aria-label={checked ? "Ativa" : "Desativada"}
      style={{ minWidth: 36, minHeight: 20, padding: 0 }}
    >
      <span
        className={`inline-block w-4 h-4 transform bg-white rounded-full shadow transition-transform ${checked ? "translate-x-4" : "translate-x-1"}`}
        style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}
      />
    </button>
  );
}
