<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, UserRound } from '@lucide/vue';

const props = defineProps<{
  name: string;
  label: string;
  placeholder: string;
  kind: 'email' | 'password' | 'nickname' | 'code';
  autocomplete: string;
  error?: string;
  hint?: string;
}>();
const model = defineModel<string>({ required: true });
const visible = shallowRef(false);
const icons = { email: Mail, password: LockKeyhole, nickname: UserRound, code: ShieldCheck };
const type = computed(() => {
  if (props.kind === 'password' && !visible.value) return 'password';
  return props.kind === 'email' ? 'email' : 'text';
});
const limits = { email: 191, nickname: 16, code: 12, password: undefined };
</script>

<template>
  <div class="access-field">
    <div class="access-label">
      <label :for="name">{{ label }}</label>
      <slot name="labelAction" />
    </div>
    <div class="access-input" :class="{ invalid: error }">
      <component :is="icons[kind]" :size="19" aria-hidden="true" />
      <input
        :id="name"
        v-model="model"
        :name="name"
        :type="type"
        :autocomplete="autocomplete"
        :placeholder="placeholder"
        :maxlength="limits[kind]"
        :aria-invalid="Boolean(error)"
        :aria-describedby="error || hint ? name + '-help' : undefined"
        spellcheck="false"
        autocapitalize="off"
        required
      />
      <button
        v-if="kind === 'password'"
        type="button"
        class="visibility-toggle"
        :aria-label="(visible ? '隐藏' : '显示') + label"
        @click="visible = !visible"
      >
        <Eye v-if="visible" :size="19" aria-hidden="true" />
        <EyeOff v-else :size="19" aria-hidden="true" />
      </button>
      <slot />
    </div>
    <p v-if="error || hint" :id="name + '-help'" :class="{ 'access-error': error }" aria-live="polite">
      {{ error || hint }}
    </p>
  </div>
</template>

<style scoped>
.access-label,
.access-input {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.access-label {
  margin-bottom: 9px;
  font-size: 14px;
  font-weight: 600;
}

.access-input {
  min-height: 52px;
  gap: 11px;
  padding: 0 14px 0 16px;
  background: white;
  border-radius: 10px;
  border: 1px solid #d4dce8;
  color: #75839b;
  transition: border-color .16s, box-shadow .16s;
}

.access-input:hover { border-color: #94a6c4; }
.access-input.invalid { border-color: #c74a43; }
.access-input:focus-within {
  color: var(--accent);
  border-color: var(--accent);
  box-shadow: 0 0 0 3px #e4ecff;
}

.access-input input {
  width: 100%;
  min-width: 0;
  height: 48px;
  padding: 0;
  font-size: 16px;
  border: 0;
  color: var(--ink);
  background: transparent;
  outline: none;
}
.access-input input::placeholder { color: #6b7990; font-size: 15px; }
.visibility-toggle {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  margin-right: -10px;
  color: #697892;
}
.visibility-toggle:hover { color: var(--accent); }
.access-field p { margin-top: 6px; font-size: 13px; color: var(--muted); }
.access-field p.access-error { color: #ba3226; }
</style>
