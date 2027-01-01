import { ChevronDown } from '@lucide/vue';
import type { SelectProps } from 'element-plus/es/components/select/index';

export const selectDefaults = {
  suffixIcon: ChevronDown,
  fitInputWidth: true,
  showArrow: false,
  offset: 6,
  fallbackPlacements: ['bottom-start', 'top-start'],
  emptyValues: [null, undefined]
} satisfies Partial<SelectProps>;

// The popups live outside the form, so scrolling the options themselves stays independent.
export function dismissScrolledSelect(event: Event) {
  const field = document.activeElement;
  if (!(field instanceof HTMLInputElement) || !(event.target instanceof HTMLElement)) return;
  if (event.target === field || !event.target.contains(field)) return;
  if (!field.closest('[role="combobox"][aria-expanded="true"]')) return;
  // Browsers can scroll a newly focused field into view just as the list opens.
  const bounds = event.target.getBoundingClientRect();
  const trigger = (field.closest('.el-select, .el-autocomplete') ?? field).getBoundingClientRect();
  if (trigger.top < bounds.top || trigger.bottom > bounds.bottom) field.blur();
}

// ElSelect consumes Escape even when closed. Allow the dialog's regular dismissal flow.
export function escapeSelect(event: KeyboardEvent, closeDialog: () => void) {
  if (event.isComposing || !(event.target instanceof HTMLInputElement)) return;
  if (event.target.getAttribute('aria-expanded') !== 'false') return;
  event.preventDefault();
  event.stopPropagation();
  closeDialog();
}
