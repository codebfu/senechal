import { reactive } from "vue";

import type { GlobalId } from "../../core/id";

// Sénéchal (C4) : tokens dont le nom est imposé par le MJ, parmi ceux que l'on possède (tous pour le MJ)
export const nameLocks = reactive(new Set<GlobalId>());
