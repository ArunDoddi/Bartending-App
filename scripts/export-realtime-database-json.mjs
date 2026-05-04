import { writeFile } from "node:fs/promises";
import { drinks } from "../src/drinks.js";

// Converts the local starter recipes into the JSON shape Firebase Realtime Database imports at the root.
const drinksById = Object.fromEntries(
  drinks.map((drink) => {
    const { id, ...drinkData } = drink;
    return [id, drinkData];
  }),
);

await writeFile("database-import.json", `${JSON.stringify({ drinks: drinksById }, null, 2)}\n`);

console.log("Created database-import.json for Firebase Realtime Database import.");
