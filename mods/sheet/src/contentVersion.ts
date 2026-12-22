import { ref } from "vue";

/** Bumped when the homebrew content changes: computed values that use the registry read it to update. */
export const contentVersion = ref(0);
