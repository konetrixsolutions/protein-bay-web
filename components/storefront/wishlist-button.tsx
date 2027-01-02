import { FiHeart } from "react-icons/fi";
import { cn } from "@/lib/utils";

type WishlistButtonProps = {
  active: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  className?: string;
};

export function WishlistButton({
  active,
  disabled,
  label,
  onClick,
  className,
}: WishlistButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "pb-wishlist-button grid size-11 place-items-center rounded-full border border-brand-forest/15 bg-white text-brand-forest shadow-sm motion-safe:transition disabled:cursor-wait",
        className,
      )}
    >
      <FiHeart
        size={21}
        aria-hidden="true"
        className={active ? "fill-current" : disabled ? "motion-safe:animate-pulse" : ""}
      />
    </button>
  );
}
