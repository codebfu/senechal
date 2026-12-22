// Sénéchal (C13) : thème sombre.
// Les couleurs de PlanarAlly sont écrites en dur dans une centaine de composants. Ce greffon PostCSS les convertit à la
// construction, selon leur rôle (fond, texte, bordure) : les fichiers d'origine restent intacts et les fusions sans conflit.
// Utilisé par le client et par le mod senechal.sheet. Les règles écrites à la main sont dans src/senechal/theme/theme.css.

export type ColourRole = "background" | "text" | "border";

interface Rgba {
    r: number;
    g: number;
    b: number;
    a: number;
}

const NAMED: Record<string, string> = {
    black: "#000000",
    white: "#ffffff",
    gray: "#808080",
    grey: "#808080",
    lightgray: "#d3d3d3",
    lightgrey: "#d3d3d3",
    silver: "#c0c0c0",
    lightblue: "#add8e6",
    lightgreen: "#90ee90",
    cadetblue: "#5f9ea0",
    red: "#ff0000",
    bisque: "#ffe4c4",
    aliceblue: "#f0f8ff",
};

const HEADER = "#17191d";
const BUTTON = "#7d622b";
const GOLD = "#d9b45f";
const GOLD_BORDER = "#a8894a";
const SELECTED = "#5c4a24";

// Couleurs de l'identité de PlanarAlly : rouges, roses, orange et vert
const BRAND: Record<string, Record<ColourRole, string>> = {};
function brand(colours: string[], background: string, text: string, border: string): void {
    for (const colour of colours) BRAND[colour] = { background, text, border };
}
brand(["#ff7052", "#fa5a5a"], HEADER, GOLD, GOLD_BORDER);
brand(["#e04848", "#db003b", "#be3b40", "#7c253e", "#9c455e", "#7a2940"], BUTTON, GOLD, GOLD_BORDER);
brand(["#890025"], "#3a3325", GOLD, GOLD_BORDER);
brand(["#4d0015"], "#16181c", GOLD, GOLD_BORDER);
brand(["#4d3b40"], "#2c2f36", GOLD, GOLD_BORDER);
brand(["#ffa8bf", "#ff8fad", "#fca5be"], SELECTED, GOLD, GOLD_BORDER);
brand(["#82c8a0", "#5fae82"], SELECTED, GOLD, "#6f5c33");
brand(["#add8e6"], "#3a3325", GOLD, GOLD_BORDER);
brand(["#7a5ab0"], BUTTON, GOLD, GOLD_BORDER);
brand(["#5f9ea0"], "#33373f", GOLD, "#4a4e57");

function parse(text: string): Rgba | undefined {
    let value = text.toLowerCase();
    value = NAMED[value] ?? value;
    const hex = /^#([0-9a-f]{3,8})$/.exec(value)?.[1];
    if (hex !== undefined) {
        const full = hex.length < 6 ? hex.replaceAll(/./g, "$&$&") : hex;
        if (full.length !== 6 && full.length !== 8) return undefined;
        const channel = (index: number): number => Number.parseInt(full.slice(index * 2, index * 2 + 2), 16);
        return { r: channel(0), g: channel(1), b: channel(2), a: full.length === 8 ? channel(3) / 255 : 1 };
    }
    const parts = /^rgba?\(([^()]+)\)$/
        .exec(value)?.[1]
        ?.split(/[\s,/]+/)
        .filter((part) => part !== "");
    if (parts === undefined || parts.length < 3) return undefined;
    const [r, g, b, a = 1] = parts.map((part) => (part.endsWith("%") ? Number.parseFloat(part) / 100 : Number(part)));
    if ([r, g, b, a].some((part) => part === undefined || Number.isNaN(part))) return undefined;
    return { r: r!, g: g!, b: b!, a };
}

function format({ r, g, b, a }: Rgba): string {
    const [red, green, blue] = [r, g, b].map((channel) => Math.round(channel));
    if (a < 1) return `rgba(${red}, ${green}, ${blue}, ${Math.round(a * 100) / 100})`;
    return `#${[red, green, blue].map((channel) => channel!.toString(16).padStart(2, "0")).join("")}`;
}

function lightness({ r, g, b }: Rgba): number {
    return (Math.max(r, g, b) + Math.min(r, g, b)) / 510;
}

// Même teinte, avec la saturation et la luminosité données (0 à 1)
function shade(colour: Rgba, saturation: number, light: number): Rgba {
    const { r, g, b, a } = colour;
    const max = Math.max(r, g, b);
    const range = max - Math.min(r, g, b);
    let hue = 0;
    if (range > 0) {
        if (max === r) hue = ((g - b) / range + 6) % 6;
        else if (max === g) hue = (b - r) / range + 2;
        else hue = (r - g) / range + 4;
    }
    const amplitude = saturation * Math.min(light, 1 - light);
    const channel = (offset: number): number => {
        const k = (offset + hue * 2) % 12;
        return 255 * (light - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return { r: channel(0), g: channel(8), b: channel(4), a };
}

// Gris légèrement bleuté
function grey(light: number, a = 1): Rgba {
    return shade({ r: 90, g: 100, b: 120, a }, 0.08, light);
}

function convert(colour: Rgba, role: ColourRole): Rgba | undefined {
    const known = BRAND[format({ ...colour, a: 1 })]?.[role];
    if (known !== undefined) return { ...parse(known)!, a: colour.a };

    const light = lightness(colour);
    const { r, g, b, a } = colour;
    if (Math.max(r, g, b) - Math.min(r, g, b) < 20) {
        if (role === "text") return light < 0.6 ? grey(0.92 - light * 0.5, a) : undefined;
        if (light < 0.4) {
            // Voile sombre sur fond clair : voile clair sur fond sombre
            if (a > 0 && a < 0.4) return { r: 255, g: 255, b: 255, a: Math.min(0.5, a * 1.2) };
            return role === "border" && a === 1 ? grey(0.32) : undefined;
        }
        if (role === "border") return light >= 0.6 && light < 0.97 && a === 1 ? grey(0.27) : undefined;
        if (light < 0.5 || a < 0.3) return undefined;
        return grey(0.15 + (1 - light) * 0.35, a < 1 ? Math.max(a, 0.92) : 1);
    }
    if (role === "text") return light < 0.55 ? shade(colour, 0.75, 0.7) : undefined;
    if (light < 0.72) return undefined;
    return shade(colour, 0.25, role === "background" ? 0.2 : 0.35);
}

const COLOUR =
    /url\([^)]*\)|#[0-9a-f]{3,8}\b|rgba?\([^()]*\)|(?<![\w-])(?:black|white|gr[ae]y|lightgr[ae]y|silver|lightblue|lightgreen|cadetblue|red|bisque|aliceblue)(?![\w-])/gi;

/** Convertit les couleurs d'une valeur CSS. Seules les couleurs de PlanarAlly sont remplacées dans un dégradé. */
export function darken(value: string, role: ColourRole): string {
    const gradient = value.includes("gradient(");
    return value.replace(COLOUR, (match) => {
        const colour = match.startsWith("url(") ? undefined : parse(match);
        if (colour === undefined) return match;
        if (gradient && BRAND[format({ ...colour, a: 1 })] === undefined) return match;
        const converted = convert(colour, role);
        return converted === undefined ? match : format(converted);
    });
}

function getRole(property: string): ColourRole | undefined {
    if (property === "color" || property === "fill" || property === "stroke" || property === "caret-color")
        return "text";
    if (property.startsWith("background") || property === "scrollbar-color" || property === "--primary")
        return "background";
    if (property === "--primarybg") return "background";
    if (/^(border|outline|text-decoration|box-shadow|filter)/.test(property)) return "border";
    return undefined;
}

const DONE = Symbol("converted");

interface Declaration {
    prop: string;
    value: string;
    source?: { input: { file?: string } };
}

export const darkTheme = {
    postcssPlugin: "senechal-sombre",
    Declaration(declaration: Declaration & { [DONE]?: string }): void {
        const role = getRole(declaration.prop.toLowerCase());
        const file = declaration.source?.input.file?.replaceAll("\\", "/") ?? "";
        // `*.clair.css` files stay light on purpose (the paper character sheet of senechal.sheet)
        if (
            role === undefined ||
            file.includes("/node_modules/") ||
            file.includes("/senechal/theme/") ||
            file.endsWith(".clair.css")
        )
            return;
        // PostCSS présente de nouveau une déclaration modifiée : elle ne doit être convertie qu'une fois
        if (declaration[DONE] === declaration.value) return;
        const value = darken(declaration.value, role);
        declaration[DONE] = value;
        if (value !== declaration.value) declaration.value = value;
    },
};
