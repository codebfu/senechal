import { satisfies, validRange } from "semver";

import type { ApiModMeta } from "../apiTypes";
import { i18n } from "../i18n";

export const HOST_MOD_API_VERSION = __MOD_API_VERSION__;

// A pre-release host or dependency still satisfies plain ranges such as ">=0.7.0"
const RANGE_OPTIONS = { includePrerelease: true };

// What keeps a mod from loading, given the mods that are loaded
export function requirementProblems(meta: ApiModMeta, loaded: readonly ApiModMeta[]): string[] {
    const problems: string[] = [];
    if (meta.modApi !== undefined && meta.modApi !== null) {
        if (validRange(meta.modApi) === null) {
            problems.push(i18n.global.t("senechal.core.requirements.bad_api_range", { range: meta.modApi }));
        } else if (!satisfies(HOST_MOD_API_VERSION, meta.modApi, RANGE_OPTIONS)) {
            problems.push(
                i18n.global.t("senechal.core.requirements.needs_api", {
                    range: meta.modApi,
                    version: HOST_MOD_API_VERSION,
                }),
            );
        }
    }
    for (const [tag, range] of Object.entries(meta.dependencies)) {
        if (validRange(range) === null) {
            problems.push(i18n.global.t("senechal.core.requirements.bad_range", { range, tag }));
            continue;
        }
        const dependency = loaded.find((mod) => mod.tag === tag);
        if (dependency === undefined) {
            problems.push(i18n.global.t("senechal.core.requirements.not_loaded", { range, tag }));
        } else if (!satisfies(dependency.version, range, RANGE_OPTIONS)) {
            problems.push(
                i18n.global.t("senechal.core.requirements.found", { range, tag, version: dependency.version }),
            );
        }
    }
    return problems;
}
