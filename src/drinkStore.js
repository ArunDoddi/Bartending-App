import { child, get, ref, remove, set } from "firebase/database";
import { drinks as seedDrinks } from "./drinks";
import { db, isFirebaseConfigured } from "./firebase";

const STORAGE_KEY = "bartending-app-drinks";
const DRINKS_PATH = "drinks";

// Loads recipes from Firebase Realtime Database, or from localStorage when Firebase is not configured.
export async function loadDrinks() {
  if (isFirebaseConfigured) {
    const snapshot = await get(ref(db, DRINKS_PATH));
    const drinksById = snapshot.val() ?? {};

    return Object.entries(drinksById)
      .map(([id, drink]) => ({ id, ...drink }))
      .sort((first, second) => first.name.localeCompare(second.name));
  }

  const stored = window.localStorage.getItem(STORAGE_KEY);

  if (!stored) {
    await saveDrinks(seedDrinks);
    return seedDrinks;
  }

  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : seedDrinks;
  } catch {
    return seedDrinks;
  }
}

async function saveDrinks(drinks) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(drinks));
  return drinks;
}

// Creates or updates one drink under /drinks/{id}; localStorage mirrors that behavior for offline development.
export async function createDrink(drinks, drink) {
  if (isFirebaseConfigured) {
    const { id, ...drinkData } = drink;
    const drinkId = id || slugify(drink.name);

    await set(child(ref(db), `${DRINKS_PATH}/${drinkId}`), drinkData);
    return { id: drinkId, ...drinkData };
  }

  const nextDrinks = [drink, ...drinks];
  await saveDrinks(nextDrinks);
  return drink;
}

// Deletes one drink from the shared database and returns the next in-memory list for the UI.
export async function removeDrink(drinks, drinkId) {
  if (isFirebaseConfigured) {
    await remove(child(ref(db), `${DRINKS_PATH}/${drinkId}`));
    return drinks.filter((drink) => drink.id !== drinkId);
  }

  const nextDrinks = drinks.filter((drink) => drink.id !== drinkId);
  return saveDrinks(nextDrinks);
}

// Turns a drink name into a Firebase-safe key for new recipes.
export function slugify(value) {
  const slug = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return slug || `drink-${Date.now()}`;
}
