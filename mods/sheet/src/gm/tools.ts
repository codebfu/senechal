// DM and campaign tools opened from the left menu (C9): one tool window at a time.

import { ref } from "vue";

import "./tools.css";

export type ToolId = "content" | "screen" | "encounter" | "tables" | "party" | "journal" | "documents" | "ambience";

export const activeTool = ref<ToolId | null>(null);

export function openTool(id: ToolId): void {
    activeTool.value = activeTool.value === id ? null : id;
}

export function closeTool(): void {
    activeTool.value = null;
}
