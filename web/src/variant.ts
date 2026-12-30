/** Who plays the matches: "film" puts filmed clip-graph players on the pitch, "models" the 3D ones. Football is always models: it has not been filmed yet. */
export const PLAYERS: "film" | "models" = import.meta.env.VITE_PLAYERS === "models" ? "models" : "film";
