import {
  useCallback,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from "react";

type ComboboxKeyboardOptions = {
  open: boolean;
  optionCount: number;
  activeIndex: number;
  setActiveIndex: Dispatch<SetStateAction<number>>;
  onSelect: (index: number) => void;
  onClose: () => void;
};

/**
 * Keyboard navigation for an editable combobox backed by a listbox.
 * Arrow keys move the active option, Home/End jump, Enter selects, Escape closes.
 */
export default function useComboboxKeyboard({
  open,
  optionCount,
  activeIndex,
  setActiveIndex,
  onSelect,
  onClose,
}: ComboboxKeyboardOptions) {
  return useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (!open) {
        if (event.key === "Escape") onClose();
        return;
      }
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          setActiveIndex((prev) => (prev + 1) % optionCount);
          break;
        case "ArrowUp":
          event.preventDefault();
          setActiveIndex((prev) => (prev <= 0 ? optionCount - 1 : prev - 1));
          break;
        case "Home":
          event.preventDefault();
          setActiveIndex(0);
          break;
        case "End":
          event.preventDefault();
          setActiveIndex(optionCount - 1);
          break;
        case "Enter":
          if (activeIndex >= 0 && activeIndex < optionCount) {
            event.preventDefault();
            onSelect(activeIndex);
          }
          break;
        case "Escape":
          event.preventDefault();
          onClose();
          break;
      }
    },
    [open, optionCount, activeIndex, setActiveIndex, onSelect, onClose],
  );
}
