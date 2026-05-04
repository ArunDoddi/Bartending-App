import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  Clock3,
  Droplets,
  GlassWater,
  LogIn,
  LogOut,
  Martini,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Utensils,
} from "lucide-react";
import { demoAdminCredentials, signInAdmin, signOutAdmin, watchAdminSession } from "./auth";
import { createDrink, loadDrinks, removeDrink, slugify } from "./drinkStore";
import "./styles.css";

const difficultyTone = {
  Easy: "easy",
  Medium: "medium",
  Advanced: "advanced",
};

const accentOptions = [
  "linear-gradient(135deg, #c96b2c, #f2b36d)",
  "linear-gradient(135deg, #4fbf8f, #dce86f)",
  "linear-gradient(135deg, #b01935, #ef7d57)",
  "linear-gradient(135deg, #ee6f83, #f6c7a7)",
  "linear-gradient(135deg, #3a8dff, #83e1ff)",
];

const ADMIN_IDLE_LIMIT_MS = 10 * 60 * 1000;
const ADMIN_WARNING_SECONDS = 60;

const emptyDrinkForm = {
  name: "",
  spirit: "",
  profile: "",
  description: "",
  difficulty: "Easy",
  time: "4 min",
  glass: "",
  ice: "",
  garnish: "",
  ingredients: "",
  steps: "",
  note: "",
  accent: accentOptions[0],
};

function App() {
  const [drinks, setDrinks] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [adminSession, setAdminSession] = useState(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [editingDrink, setEditingDrink] = useState(null);
  const [mobileView, setMobileView] = useState("list");
  const [idleWarningOpen, setIdleWarningOpen] = useState(false);
  const [idleCountdown, setIdleCountdown] = useState(ADMIN_WARNING_SECONDS);
  const [storeStatus, setStoreStatus] = useState({ state: "loading", message: "Loading drinks..." });

  const selectedDrink = drinks.find((drink) => drink.id === selectedId) ?? drinks[0];
  const isAdmin = Boolean(adminSession);

  async function handleAdminLogout() {
    await signOutAdmin();
    setAdminSession(null);
    setAdminOpen(false);
    setEditingDrink(null);
    setIdleWarningOpen(false);
    setIdleCountdown(ADMIN_WARNING_SECONDS);
  }

  useEffect(() => watchAdminSession(setAdminSession), []);

  // Warns idle admins before signing out so unattended tablets do not stay in edit mode.
  useEffect(() => {
    if (!isAdmin) {
      setIdleWarningOpen(false);
      setIdleCountdown(ADMIN_WARNING_SECONDS);
      return undefined;
    }

    let warningTimer;

    function resetIdleTimer() {
      if (idleWarningOpen) {
        return;
      }

      window.clearTimeout(warningTimer);
      warningTimer = window.setTimeout(() => {
        setIdleCountdown(ADMIN_WARNING_SECONDS);
        setIdleWarningOpen(true);
      }, ADMIN_IDLE_LIMIT_MS);
    }

    const activityEvents = ["click", "keydown", "pointerdown", "touchstart", "mousemove"];
    activityEvents.forEach((eventName) => window.addEventListener(eventName, resetIdleTimer, { passive: true }));
    resetIdleTimer();

    return () => {
      window.clearTimeout(warningTimer);
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, resetIdleTimer));
    };
  }, [idleWarningOpen, isAdmin]);

  // Counts down the warning modal and logs out automatically when the grace minute expires.
  useEffect(() => {
    if (!idleWarningOpen || !isAdmin) {
      return undefined;
    }

    const countdownTimer = window.setInterval(() => {
      setIdleCountdown((seconds) => {
        if (seconds <= 1) {
          window.clearInterval(countdownTimer);
          handleAdminLogout().catch(() => {});
          return 0;
        }

        return seconds - 1;
      });
    }, 1000);

    return () => window.clearInterval(countdownTimer);
  }, [idleWarningOpen, isAdmin]);

  // Fetches the shared drink list once at startup and falls back to a readable error state.
  useEffect(() => {
    let active = true;

    async function hydrateDrinks() {
      try {
        const loadedDrinks = await loadDrinks();

        if (!active) {
          return;
        }

        setDrinks(loadedDrinks);
        setSelectedId(loadedDrinks[0]?.id ?? "");
        setStoreStatus({ state: "ready", message: "" });
      } catch (error) {
        if (!active) {
          return;
        }

        setStoreStatus({
          state: "error",
          message: "Could not load drinks from Realtime Database. Check the Firebase configuration.",
        });
      }
    }

    hydrateDrinks();

    return () => {
      active = false;
    };
  }, []);

  // Narrows the visible menu by drink metadata and ingredient names for fast bar-station lookup.
  const filteredDrinks = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    if (!normalized) {
      return drinks;
    }

    return drinks.filter((drink) => {
      const searchable = [
        drink.name,
        drink.profile,
        drink.glass,
        drink.spirit,
        ...drink.ingredients.map((item) => item.name),
      ]
        .join(" ")
        .toLowerCase();

      return searchable.includes(normalized);
    });
  }, [drinks, query]);

  // Saves both new and edited recipes, then selects the saved drink so admins can verify the result.
  async function handleSaveDrink(drink) {
    try {
      const savedDrink = await createDrink(drinks, drink);
      const nextDrinks = [savedDrink, ...drinks.filter((item) => item.id !== savedDrink.id)];
      setDrinks(nextDrinks);
      setSelectedId(savedDrink.id);
      setAdminOpen(false);
      setEditingDrink(null);
      setStoreStatus({ state: "ready", message: "" });
    } catch {
      setStoreStatus({ state: "error", message: "Could not save the drink to the database." });
    }
  }

  // Removes a selected recipe and advances the detail panel to the next available drink.
  async function handleDeleteDrink(drinkId) {
    try {
      const nextDrinks = await removeDrink(drinks, drinkId);
      setDrinks(nextDrinks);
      setSelectedId(nextDrinks[0]?.id ?? "");
      setEditingDrink(null);
      setAdminOpen(false);
      setMobileView("list");
      setStoreStatus({ state: "ready", message: "" });
    } catch {
      setStoreStatus({ state: "error", message: "Could not delete the drink from the database." });
    }
  }

  // Opens the selected drink as a separate screen on phones while preserving the split view on larger screens.
  function handleSelectDrink(drinkId) {
    setSelectedId(drinkId);
    setMobileView("detail");
  }

  return (
    <main className={`app-shell ${mobileView === "detail" ? "is-detail-view" : ""}`}>
      <section className="drink-directory" aria-label="Drink menu">
        <header className="directory-header">
          <div>
            <p className="eyebrow">Bar station</p>
            <h1>Drink guide</h1>
          </div>
          <div className="status-pill">
            <Martini size={18} aria-hidden="true" />
            {drinks.length} recipes
          </div>
        </header>

        <div className="mode-actions">
          {isAdmin ? (
            <>
              <button
                className="admin-button primary"
                onClick={() => {
                  setEditingDrink(null);
                  setAdminOpen(true);
                }}
                type="button"
              >
                <Plus size={18} aria-hidden="true" />
                Add drink
              </button>
              <button
                className="admin-button"
                onClick={handleAdminLogout}
                type="button"
              >
                <LogOut size={18} aria-hidden="true" />
                Sign out
              </button>
            </>
          ) : (
            <button className="admin-button primary" onClick={() => setLoginOpen(true)} type="button">
              <LogIn size={18} aria-hidden="true" />
              Admin login
            </button>
          )}
        </div>

        <label className="search-field">
          <Search size={20} aria-hidden="true" />
          <span className="sr-only">Search drinks</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by drink, spirit, or ingredient"
          />
        </label>

        {storeStatus.state !== "ready" && <p className={`store-status ${storeStatus.state}`}>{storeStatus.message}</p>}

        <div className="drink-list">
          {filteredDrinks.map((drink) => (
            <DrinkCard
              drink={drink}
              isActive={drink.id === selectedDrink?.id}
              isAdmin={isAdmin}
              key={drink.id}
              onDelete={handleDeleteDrink}
              onEdit={(drinkToEdit) => {
                setSelectedId(drinkToEdit.id);
                setEditingDrink(drinkToEdit);
                setAdminOpen(true);
              }}
              onSelect={handleSelectDrink}
            />
          ))}
        </div>
      </section>

      {selectedDrink ? (
        <RecipePanel
          drink={selectedDrink}
          isAdmin={isAdmin}
          onDelete={handleDeleteDrink}
          onEdit={(drink) => {
            setEditingDrink(drink);
            setAdminOpen(true);
          }}
          onBack={() => setMobileView("list")}
        />
      ) : (
        <EmptyState isAdmin={isAdmin} onAdd={() => setAdminOpen(true)} />
      )}

      {loginOpen && (
        <AdminLogin
          onClose={() => setLoginOpen(false)}
          onSuccess={(email) => {
            setAdminSession({ email });
            setLoginOpen(false);
          }}
        />
      )}

      {adminOpen && isAdmin && (
        <AdminPanel
          drink={editingDrink}
          onSaveDrink={handleSaveDrink}
          onClose={() => {
            setAdminOpen(false);
            setEditingDrink(null);
          }}
        />
      )}

      {idleWarningOpen && isAdmin && (
        <IdleWarning
          seconds={idleCountdown}
          onKeepEditing={() => {
            setIdleWarningOpen(false);
            setIdleCountdown(ADMIN_WARNING_SECONDS);
          }}
          onLogout={handleAdminLogout}
        />
      )}
    </main>
  );
}

// Gives idle admins a final minute to keep editing before the app signs them out.
function IdleWarning({ seconds, onKeepEditing, onLogout }) {
  return (
    <div className="modal-layer" role="dialog" aria-modal="true" aria-labelledby="idle-warning-title">
      <div className="modal-card idle-warning">
        <p className="eyebrow">Session timeout</p>
        <h2 id="idle-warning-title">Still editing?</h2>
        <p>Your admin session will logout in {seconds} seconds.</p>
        <div className="idle-actions">
          <button className="submit-button" onClick={onKeepEditing} type="button">
            Keep editing
          </button>
          <button className="admin-button danger" onClick={onLogout} type="button">
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}

// Renders one menu row; admins can swipe left to delete or right to edit on touch devices.
function DrinkCard({ drink, isActive, isAdmin, onDelete, onEdit, onSelect }) {
  const swipeStart = useRef(null);
  const blockClickAfterSwipe = useRef(false);

  function handleTouchStart(event) {
    const touch = event.touches[0];
    swipeStart.current = { x: touch.clientX, y: touch.clientY };
    blockClickAfterSwipe.current = false;
  }

  function handleTouchEnd(event) {
    if (!isAdmin || !swipeStart.current) {
      return;
    }

    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - swipeStart.current.x;
    const deltaY = touch.clientY - swipeStart.current.y;
    const isHorizontalSwipe = Math.abs(deltaX) > 90 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25;

    swipeStart.current = null;

    if (isHorizontalSwipe) {
      blockClickAfterSwipe.current = true;

      if (deltaX < 0 && window.confirm(`Delete ${drink.name}?`)) {
        onDelete(drink.id);
      }

      if (deltaX > 0) {
        onEdit(drink);
      }
    }
  }

  function handleClick() {
    if (blockClickAfterSwipe.current) {
      blockClickAfterSwipe.current = false;
      return;
    }

    onSelect(drink.id);
  }

  return (
    <button
      className={`drink-card ${isActive ? "is-active" : ""}`}
      onClick={handleClick}
      onTouchEnd={handleTouchEnd}
      onTouchStart={handleTouchStart}
      type="button"
    >
      <span className="drink-swatch" style={{ background: drink.accent }} />
      <span className="drink-copy">
        <strong>{drink.name}</strong>
        <span>{drink.profile}</span>
      </span>
      <span className={`difficulty ${difficultyTone[drink.difficulty]}`}>{drink.difficulty}</span>
    </button>
  );
}

// Authenticates the admin against Firebase before exposing recipe management controls.
function AdminLogin({ onClose, onSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function handlePasswordSubmit(event) {
    event.preventDefault();

    try {
      if (!email.trim() || !password) {
        setError("Enter your admin email and password.");
        return;
      }

      const session = await signInAdmin(email, password);
      onSuccess(session.email);
    } catch {
      setError("Email or password is incorrect.");
      return;
    }
  }

  return (
    <div className="modal-layer" role="dialog" aria-modal="true" aria-labelledby="admin-login-title">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <p className="eyebrow">Admin authorization</p>
            <h2 id="admin-login-title">Admin login</h2>
          </div>
          <button className="icon-button" onClick={onClose} type="button" aria-label="Close admin login">
            x
          </button>
        </div>

        <form className="admin-form" onSubmit={handlePasswordSubmit}>
          <label>
            Email
            <input
              autoFocus
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={demoAdminCredentials.email}
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Admin password"
            />
          </label>

          {error && <p className="form-error">{error}</p>}

          <button className="submit-button" type="submit">
            Sign in
          </button>
        </form>
      </div>
    </div>
  );
}

// Converts a stored drink into the editable multiline text fields used by the admin panel.
function drinkToForm(drink) {
  if (!drink) {
    return emptyDrinkForm;
  }

  return {
    name: drink.name ?? "",
    spirit: drink.spirit ?? "",
    profile: drink.profile ?? "",
    description: drink.description ?? "",
    difficulty: drink.difficulty ?? "Easy",
    time: drink.time ?? "",
    glass: drink.glass ?? "",
    ice: drink.ice ?? "",
    garnish: drink.garnish ?? "",
    ingredients: (drink.ingredients ?? []).map((item) => `${item.name} - ${item.amount}`).join("\n"),
    steps: (drink.steps ?? []).join("\n"),
    note: drink.note ?? "",
    accent: drink.accent ?? accentOptions[0],
  };
}

// Lets admins add a new recipe or edit every stored field on the selected recipe.
function AdminPanel({ drink: drinkToEdit, onSaveDrink, onClose }) {
  const [form, setForm] = useState(() => drinkToForm(drinkToEdit));
  const [error, setError] = useState("");
  const isEditing = Boolean(drinkToEdit);

  useEffect(() => {
    setForm(drinkToForm(drinkToEdit));
    setError("");
  }, [drinkToEdit]);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  // Parses admin-entered lines into the structured recipe shape stored in Realtime Database.
  function handleSubmit(event) {
    event.preventDefault();

    if (!form.name.trim() || !form.spirit.trim() || !form.ingredients.trim() || !form.steps.trim()) {
      setError("Name, spirit, ingredients, and method are required.");
      return;
    }

    const ingredients = form.ingredients
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, ...amountParts] = line.split("-");
        return {
          name: name.trim(),
          amount: amountParts.join("-").trim() || "To taste",
        };
      });

    const steps = form.steps
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const drink = {
      id: isEditing ? drinkToEdit.id : `${slugify(form.name)}-${Date.now()}`,
      name: form.name.trim(),
      spirit: form.spirit.trim(),
      profile: form.profile.trim() || "House recipe",
      description: form.description.trim() || "A house drink added by the bar admin.",
      difficulty: form.difficulty,
      time: form.time.trim() || "4 min",
      glass: form.glass.trim() || "Glassware",
      ice: form.ice.trim() || "As needed",
      garnish: form.garnish.trim() || "None",
      ingredients,
      steps,
      note: form.note.trim() || "Follow the listed spec for consistent service.",
      accent: form.accent,
    };

    onSaveDrink(drink);
    setForm(emptyDrinkForm);
    setError("");
  }

  return (
    <div className="admin-panel" role="dialog" aria-modal="true" aria-labelledby="admin-panel-title">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Admin tools</p>
          <h2 id="admin-panel-title">{isEditing ? "Edit drink" : "Add drink"}</h2>
        </div>
        <button className="icon-button" onClick={onClose} type="button" aria-label="Close admin tools">
          x
        </button>
      </div>

      <form className="admin-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label>
            Drink name
            <input value={form.name} onChange={(event) => updateField("name", event.target.value)} />
          </label>
          <label>
            Spirit
            <input value={form.spirit} onChange={(event) => updateField("spirit", event.target.value)} />
          </label>
          <label>
            Profile
            <input
              value={form.profile}
              onChange={(event) => updateField("profile", event.target.value)}
              placeholder="Bright, tart, refreshing"
            />
          </label>
          <label>
            Difficulty
            <select value={form.difficulty} onChange={(event) => updateField("difficulty", event.target.value)}>
              <option>Easy</option>
              <option>Medium</option>
              <option>Advanced</option>
            </select>
          </label>
          <label>
            Time
            <input value={form.time} onChange={(event) => updateField("time", event.target.value)} />
          </label>
          <label>
            Glass
            <input value={form.glass} onChange={(event) => updateField("glass", event.target.value)} />
          </label>
          <label>
            Ice
            <input value={form.ice} onChange={(event) => updateField("ice", event.target.value)} />
          </label>
          <label>
            Garnish
            <input value={form.garnish} onChange={(event) => updateField("garnish", event.target.value)} />
          </label>
        </div>

        <label>
          Description
          <textarea
            value={form.description}
            onChange={(event) => updateField("description", event.target.value)}
            rows={3}
          />
        </label>

        <label>
          Ingredients
          <textarea
            value={form.ingredients}
            onChange={(event) => updateField("ingredients", event.target.value)}
            placeholder={"Vodka - 1.5 oz\nLime juice - 0.75 oz\nSimple syrup - 0.5 oz"}
            rows={5}
          />
        </label>

        <label>
          Method
          <textarea
            value={form.steps}
            onChange={(event) => updateField("steps", event.target.value)}
            placeholder={"Add all ingredients to shaker.\nShake with ice.\nStrain and garnish."}
            rows={5}
          />
        </label>

        <label>
          Service note
          <textarea value={form.note} onChange={(event) => updateField("note", event.target.value)} rows={3} />
        </label>

        <fieldset className="accent-field">
          <legend>Color</legend>
          <div>
            {accentOptions.map((accent) => (
              <button
                aria-label="Select drink color"
                className={`accent-swatch ${form.accent === accent ? "is-selected" : ""}`}
                key={accent}
                onClick={() => updateField("accent", accent)}
                style={{ background: accent }}
                type="button"
              />
            ))}
          </div>
        </fieldset>

        {error && <p className="form-error">{error}</p>}

        <div className="panel-actions">
          <button className="submit-button" type="submit">
            {isEditing ? "Update drink" : "Save drink"}
          </button>
        </div>
      </form>
    </div>
  );
}

// Shows employee-facing directions, with edit/delete controls layered in for authenticated admins.
function RecipePanel({ drink, isAdmin, onDelete, onEdit, onBack }) {
  return (
    <section className="recipe-panel" aria-labelledby="recipe-title">
      <button className="mobile-back" onClick={onBack} type="button">
        <ArrowLeft size={18} aria-hidden="true" />
        Drink list
      </button>

      {isAdmin && (
        <div className="admin-strip">
          <span>Admin mode</span>
          <div className="admin-strip-actions">
            <button className="admin-button" onClick={() => onEdit(drink)} type="button">
              <Pencil size={17} aria-hidden="true" />
              Edit drink
            </button>
            <button className="admin-button danger" onClick={() => onDelete(drink.id)} type="button">
              <Trash2 size={17} aria-hidden="true" />
              Delete drink
            </button>
          </div>
        </div>
      )}

      <div className="recipe-hero" style={{ "--hero-accent": drink.accent }}>
        <div>
          <p className="eyebrow">{drink.spirit}</p>
          <h2 id="recipe-title">{drink.name}</h2>
          <p>{drink.description}</p>
        </div>
        <div className="glass-mark" aria-hidden="true">
          <GlassWater size={74} strokeWidth={1.4} />
        </div>
      </div>

      <div className="quick-facts" aria-label="Drink details">
        <Fact icon={<Clock3 size={20} />} label="Time" value={drink.time} />
        <Fact icon={<Utensils size={20} />} label="Glass" value={drink.glass} />
        <Fact icon={<Droplets size={20} />} label="Ice" value={drink.ice} />
        <Fact icon={<Sparkles size={20} />} label="Garnish" value={drink.garnish} />
      </div>

      <div className="recipe-grid">
        <article className="recipe-section">
          <h3>Ingredients</h3>
          <ul className="ingredient-list">
            {drink.ingredients.map((ingredient) => (
              <li key={`${drink.id}-${ingredient.name}`}>
                <span>{ingredient.name}</span>
                <strong>{ingredient.amount}</strong>
              </li>
            ))}
          </ul>
        </article>

        <article className="recipe-section">
          <h3>Method</h3>
          <ol className="step-list">
            {drink.steps.map((step) => (
              <li key={`${drink.id}-${step}`}>{step}</li>
            ))}
          </ol>
        </article>
      </div>

      <aside className="service-note">
        <strong>Service note</strong>
        <span>{drink.note}</span>
      </aside>
    </section>
  );
}

// Handles the rare case where the database has no drinks and gives admins a way to start the list.
function EmptyState({ isAdmin, onAdd }) {
  return (
    <section className="empty-state">
      <Martini size={54} aria-hidden="true" />
      <h2>No drinks available</h2>
      {isAdmin && (
        <button className="submit-button" onClick={onAdd} type="button">
          Add the first drink
        </button>
      )}
    </section>
  );
}

// Renders one compact recipe fact such as time, glass, ice, or garnish.
function Fact({ icon, label, value }) {
  return (
    <div className="fact">
      <span className="fact-icon">{icon}</span>
      <span>
        <small>{label}</small>
        <strong>{value}</strong>
      </span>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
