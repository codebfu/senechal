import messages from "@intlify/unplugin-vue-i18n/messages";
import { createI18n } from "vue-i18n";

import senechalFr from "./senechal/locales/fr.json";

export const i18n = createI18n({
    legacy: false,
    locale: localStorage.getItem("locale") ?? (import.meta.env.VITE_APP_I18N_LOCALE as string | undefined) ?? "en",
    // Sénéchal : les textes propres à Sénéchal n'existent qu'en français, d'où le second repli
    fallbackLocale: [(import.meta.env.VITE_APP_I18N_FALLBACK_LOCALE as string | undefined) ?? "en", "fr"],
    messages: messages,
});

// Sénéchal : textes propres à Sénéchal (clés « senechal.* »), ajoutés aux messages de PlanarAlly
i18n.global.mergeLocaleMessage("fr", senechalFr);
