"use client";

interface QtyStepperProps {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}

export function QtyStepper({
  value,
  onChange,
  min = 0,
  max = 20,
  disabled = false,
}: QtyStepperProps) {
  const handleDecrement = () => {
    if (disabled || value <= min) return;
    onChange(value - 1);
  };

  const handleIncrement = () => {
    if (disabled || value >= max) return;
    onChange(value + 1);
  };

  return (
    <div className="inline-flex items-center rounded-md border border-[#9aa9a0] bg-white overflow-hidden shadow-xs">
      <button
        type="button"
        aria-label="Kurangi jumlah"
        onClick={handleDecrement}
        disabled={disabled || value <= min}
        className="flex size-10 items-center justify-center text-lg font-medium text-[#1f4d36] transition-colors hover:bg-stone-50 disabled:bg-[#e4e9e5] disabled:text-[#aab5ad] disabled:cursor-not-allowed"
      >
        &minus;
      </button>

      <span className="flex w-12 items-center justify-center border-x border-[#9aa9a0] text-sm font-semibold text-[#1f4d36]">
        {value}
      </span>

      <button
        type="button"
        aria-label="Tambah jumlah"
        onClick={handleIncrement}
        disabled={disabled || value >= max}
        className="flex size-10 items-center justify-center text-lg font-medium text-[#1f4d36] transition-colors hover:bg-stone-50 disabled:bg-[#e4e9e5] disabled:text-[#aab5ad] disabled:cursor-not-allowed"
      >
        +
      </button>
    </div>
  );
}

