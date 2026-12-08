const BACKEND_URL = location.hostname === "localhost" || location.hostname === "127.0.0.1"
    ? "http://" + location.hostname + ":8003"
    : "";
let logged_in = false;
let account_recipes = {
    saved: [],
    recent: []
};

// send requests to the django backend
async function accountRequest(endpoint,data) {
    const csrf_response = await fetch(BACKEND_URL + "/api/csrf/", {
        credentials: "include"
    });

    const csrf = await csrf_response.json();

    const response = await fetch(BACKEND_URL + endpoint, {
        method: "POST",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrf.csrfToken
        },
        body: JSON.stringify(data)
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error || "Request failed");
    }

    return result;
}


// open the main website
async function openWebsite() {
    await loadAccount();
    renderAll();

    document.getElementById("login").classList.add("hidden");
    document.getElementById("main").classList.remove("hidden");
}


// load the users account info
async function loadAccount() {
    try {
        const response = await fetch(BACKEND_URL + "/api/account/", {
            credentials: "include"
        });

        if (!response.ok) {
            document.getElementById("account_buttons").classList.add("hidden");
            document.getElementById("guest_login").classList.remove("hidden");

            document.getElementById("first_name").textContent = "Guest";
            document.getElementById("last_name").textContent = "-";
            document.getElementById("email").textContent = "-";
            document.getElementById("password").textContent = "-";
            return;
        }

        const user = await response.json();

        document.getElementById("account_buttons").classList.remove("hidden");
        document.getElementById("guest_login").classList.add("hidden");

        document.getElementById("first_name").textContent = user.first_name;
        document.getElementById("last_name").textContent = user.last_name;
        document.getElementById("email").textContent = user.email;
        document.getElementById("password").textContent = "********";

    } catch (error) {
        console.log("Could not load account",error);
    }
}

// login or continue as guest
async function login(guest) {
    if (guest) {
        try {
            await accountRequest("/api/logout/", {});
            logged_in = false;
            account_recipes = {saved: [], recent: []};
            await openWebsite();
        } catch (error) {
            alert(error.message);
        }
        return;
    }

    let email = document.getElementById("login_email").value;
    let password = document.getElementById("login_password").value;
    let message = document.getElementById("login_message");

    try {
        await accountRequest("/api/login/", {
            email: email,
            password: password
        });

        await loadUserRecipes();
        logged_in = true;

        document.getElementById("login_password").value = "";
        message.textContent = "";
        await openWebsite();

    } catch (error) {
        message.textContent = error.message;
    }
}


// create new account
async function createAccount() {
    let first_name = document.getElementById("register_first_name").value;
    let last_name = document.getElementById("register_last_name").value;
    let email = document.getElementById("register_email").value;
    let password = document.getElementById("register_password").value;
    let message = document.getElementById("login_message");

    try {
        const result = await accountRequest("/api/register/", {
            first_name: first_name,
            last_name: last_name,
            email: email,
            password: password
        });

        message.textContent = "Account created! You can now log in.";
        document.getElementById("login_email").value = email;
        document.getElementById("register_password").value = "";

    } catch (error) {
        message.textContent = error.message;
    }
}

function loadRecipe(destination_id, recipe_name, recipe_ingredients, recipe_instructions, recipe_image) {
    // Get the recipe template and clone it
    const template = document.getElementById("recipe_template");
    const templateClone = template.content.cloneNode(true);

    // Populate the recipe name and image
    templateClone.querySelector(".recipe_image").src = recipe_image;
    templateClone.querySelector(".recipe_name").textContent = recipe_name;

    // Populate the ingredients list
    for (let i = 0; i < recipe_ingredients.length; i++) {
        const ingredient = recipe_ingredients[i];
        const list_item = document.createElement("li");
        list_item.textContent = ingredient;
        templateClone.querySelector(".recipe_ingredients").appendChild(list_item);
    }

    // Populate the instructions list
    for (let i = 0; i < recipe_instructions.length; i++) {
        const instruction = recipe_instructions[i];
        const list_item = document.createElement("li");
        list_item.textContent = instruction;
        templateClone.querySelector(".recipe_instructions").appendChild(list_item);
    }

    // Append the populated template to the destination element
    document.getElementById(destination_id).appendChild(templateClone);
}

/*
Example call, use in browser console to test:
loadRecipe("explorer_recipe_holder", "Pasta", ["Ingredient 1", "Ingredient 2", "Ingredient 3"], ["Instruction 1", "Instruction 2", "Instruction 3"], "source")
*/

// Test backend connection
function testBackendConnection() {  // (Render's free tier can take ~30s to wake up)
    fetch(BACKEND_URL + "/api/test/")
        .then(response => response.json())
        .then(data => {
            console.log(data.message);
            setBackendStatus(true, data.message);
        })
        .catch(error => {
            console.error('Backend connection failed:', error);
            setBackendStatus(false);
        });
}


// ===== Homepage: search, saved recipes, recently viewed =====
// (see bottom of file)

// Create Page instances for each page in the application
const home = new Page("home");
const recipe_explorer = new Page("recipe_explorer");
const user_recipes = new Page("user_recipes");
const account = new Page("account");

testBackendConnection();

// ===== Homepage features =====
// Saved + recently viewed live in the browser (localStorage), so they work for guests too.
const store = {
    get(key) {
        if (logged_in)
            return account_recipes[key] || [];

        try {
            return JSON.parse(localStorage.getItem(key)) || [];
        } catch (e) {
            return [];
        }
    },

    set(key,value) {
        if (logged_in) {
            account_recipes[key] = value;
            return;
        }

        try {
            localStorage.setItem(key,JSON.stringify(value));
        } catch (e) {
            // storage not available
        }
    }
};

const TILE_COLORS = ["#DDEBC8", "#FBE3D3", "#E3E9F7", "#F8EBC0", "#E8DDF0", "#D5ECE6"];
const filters = { q: "", goal: "all", price: "any" };
const GOAL_LABELS = { lose: "Lose weight", muscle: "Build muscle", maintain: "Maintain" };
let openRecipeId = null;

function setBackendStatus(ok, message) {
    const el = document.getElementById("backend_status");
    if (!el) return;
    el.textContent = ok ? "Backend connected: " + message : "Backend is not reachable right now (it may be waking up). Refresh in a moment.";
    el.classList.toggle("ok", ok);
    el.classList.toggle("bad", !ok);
}


function isSaved(id) { return store.get("saved").includes(id); }

function cardHTML(r, goto) {
    const saved = isSaved(r.id);
    return `
    <article class="recipe-card" data-card="${r.id}">
        <button type="button" class="card-open" ${goto ? "data-goto" : "data-open"}="${r.id}" aria-label="Open ${r.name}">
            <span class="card-tile" style="background:${TILE_COLORS[r.id % TILE_COLORS.length]}" aria-hidden="true">${r.emoji}</span>
            <span class="card-name">${r.name}</span>
            <span class="card-stats"><b>$${r.price.toFixed(2)}</b> per serving<br>${r.calories} cal, ${r.protein}g protein, ${r.minutes} min</span>
        </button>
        <button type="button" class="save-btn ${saved ? "on" : ""}" data-save="${r.id}" aria-pressed="${saved}" aria-label="${saved ? "Remove" : "Save"} ${r.name}">${saved ? "♥" : "♡"}</button>
    </article>`;
}

function renderList(containerId, list, emptyText) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = list.length ? list.map(r => cardHTML(r)).join("") : `<p class="empty">${emptyText}</p>`;
}

function byIds(ids) { return ids.map(id => RECIPES.find(r => r.id === id)).filter(Boolean); }

function matches(r, q, goal, price) {
    const text = (r.name + " " + r.ingredients.join(" ")).toLowerCase();
    return (!q || text.includes(q.trim().toLowerCase())) &&
           (goal === "all" || r.goals.includes(goal)) &&
           (price === "any" || r.price < Number(price));
}

// A short row of suggestions on the homepage. Clicking one jumps to it in the Explorer.
const FEATURED_IDS = [3, 2, 10, 1];
function renderFeatured() {
    const el = document.getElementById("featured_grid");
    el.innerHTML = byIds(FEATURED_IDS).map(r => cardHTML(r, true)).join("");
}

// Send the person to the Explorer page, with the search/filters filled in.
// If a recipe id is given, that card is scrolled to and highlighted.
function goExplore(opts = {}) {
    const { q = "", goal = "all", price = "any", pick = null } = opts;
    document.getElementById("ex_search").value = q;
    document.getElementById("ex_goal").value = goal;
    document.getElementById("ex_price").value = price;
    document.getElementById("ex_sort").value = "price";
    renderExplorer();
    recipe_explorer.swap();
    const card = pick ? document.querySelector(`#explorer_recipe_holder [data-card="${pick}"]`) : null;
    if (card) {
        card.classList.add("picked");
        card.scrollIntoView({ block: "center", behavior: "smooth" });
    } else {
        window.scrollTo(0, 0);
    }
    resetHero();
}

function resetHero() {
    filters.q = ""; filters.goal = "all"; filters.price = "any";
    document.getElementById("search_input").value = "";
    document.getElementById("price_filter").value = "any";
    document.querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c.dataset.goal === "all"));
}

// Explorer page: browse everything. When searching, matches come first and every other recipe is listed below.
function explorerActive() {
    return document.getElementById("ex_search").value.trim() !== "" ||
           document.getElementById("ex_goal").value !== "all" ||
           document.getElementById("ex_price").value !== "any";
}

function renderExplorer() {
    const q = document.getElementById("ex_search").value;
    const goal = document.getElementById("ex_goal").value;
    const price = document.getElementById("ex_price").value;
    const sort = document.getElementById("ex_sort").value;
    const active = explorerActive();
    const sorted = RECIPES.slice().sort((a, b) => sort === "protein" ? b.protein - a.protein : a[sort] - b[sort]);
    const hits = sorted.filter(r => matches(r, q, goal, price));
    const others = sorted.filter(r => !hits.includes(r));

    document.getElementById("ex_clear").classList.toggle("hidden", !active);
    document.getElementById("ex_other_wrap").classList.toggle("hidden", !active || others.length === 0);

    if (!active) {
        document.getElementById("ex_count").textContent = RECIPES.length + " recipes";
        renderList("explorer_recipe_holder", sorted, "");
        return;
    }
    document.getElementById("ex_count").textContent = hits.length + (hits.length === 1 ? " match" : " matches");
    renderList("explorer_recipe_holder", hits, "Nothing matches that. Try a different ingredient or raise the price limit. All recipes are listed below.");
    renderList("ex_other_holder", others, "");
}

// Put the Explorer back to its home view (everything, no search)
function clearExplorer() {
    document.getElementById("ex_search").value = "";
    document.getElementById("ex_goal").value = "all";
    document.getElementById("ex_price").value = "any";
    document.getElementById("ex_sort").value = "price";
    renderExplorer();
    window.scrollTo(0, 0);
}

function renderSaved() {
    const saved = byIds(store.get("saved"));
    renderList("saved_row", saved, "Tap the heart on a recipe to keep it here.");
    renderList("user_recipe_holder", saved, "No saved recipes yet. Find some in the Explorer and tap the heart.");
}

function renderRecent() {
    const recent = byIds(store.get("recent"));
    renderList("recent_row", recent, "Recipes you open will show up here.");
    renderList("user_recent_holder", recent, "Recipes you open will show up here.");
}

function renderAll() { renderFeatured(); renderExplorer(); renderSaved(); renderRecent(); }

async function toggleSave(id) {
    if (logged_in) {
        try {
            account_recipes = await accountRequest("/api/save-recipe/", {
                recipe_id: id,
                saved: !isSaved(id)
            });
        } catch (error) {
            alert(error.message);
            return;
        }
    } else {
        let saved = store.get("saved");
        saved = saved.includes(id) ? saved.filter(x => x !== id) : [id, ...saved];
        store.set("saved", saved);
    }

    renderAll();

    if (openRecipeId === id)
        updateModalSave(id);
}

function updateModalSave(id) {
    const btn = document.getElementById("modal_save");
    btn.textContent = isSaved(id) ? "♥ Saved. Tap to remove" : "♡ Save recipe";
    btn.classList.toggle("on", isSaved(id));
}

async function openRecipe(id) {
    const r = RECIPES.find(x => x.id === id);
    if (!r) return;
    openRecipeId = id;

    if (logged_in) {
        try {
            account_recipes = await accountRequest("/api/view-recipe/", {
                recipe_id: id
            });
        } catch (error) {
            alert(error.message);
            return;
        }
    } else {
        store.set("recent", [id, ...store.get("recent").filter(x => x !== id)].slice(0, 6));
    }

    document.getElementById("modal_title").textContent = r.emoji + " " + r.name;
    document.getElementById("modal_stats").innerHTML = `<b>$${r.price.toFixed(2)}</b> per serving, ${r.calories} cal, ${r.protein}g protein, ${r.minutes} min<br>Good for: ${r.goals.map(g => GOAL_LABELS[g]).join(", ")}`;
    document.getElementById("modal_ingredients").innerHTML = r.ingredients.map(i => `<li>${i}</li>`).join("");
    document.getElementById("modal_steps").innerHTML = r.steps.map(i => `<li>${i}</li>`).join("");
    updateModalSave(id);
    bootstrap.Modal.getOrCreateInstance(document.getElementById("recipe_modal")).show();
    renderRecent();
}

document.addEventListener("click", (e) => {
    const save = e.target.closest("[data-save]");
    if (save) { toggleSave(Number(save.dataset.save)); return; }
    const open = e.target.closest("[data-open]");
    if (open) { openRecipe(Number(open.dataset.open)); return; }
    const go = e.target.closest("[data-goto]");
    if (go) { goExplore({ pick: Number(go.dataset.goto) }); return; }
    const chip = e.target.closest(".chip");
    if (chip) { goExplore({ goal: chip.dataset.goal, q: document.getElementById("search_input").value, price: document.getElementById("price_filter").value }); }
});

document.getElementById("search_form").addEventListener("submit", (e) => { e.preventDefault(); goExplore({ q: document.getElementById("search_input").value, price: document.getElementById("price_filter").value }); });
document.getElementById("price_filter").addEventListener("change", (e) => { goExplore({ price: e.target.value, q: document.getElementById("search_input").value }); });

["ex_search", "ex_goal", "ex_price", "ex_sort"].forEach(id => {
    document.getElementById(id).addEventListener(id === "ex_search" ? "input" : "change", renderExplorer);
});

document.getElementById("ex_clear").addEventListener("click", clearExplorer);

document.getElementById("clear_recent").addEventListener("click", async () => {
    if (logged_in) {
        try {
            account_recipes = await accountRequest("/api/clear-recent/", {});
        } catch (error) {
            alert(error.message);
            return;
        }
    } else {
        store.set("recent", []);
    }

    renderRecent();
});

document.getElementById("modal_save").addEventListener("click", () => { if (openRecipeId) toggleSave(openRecipeId); });

renderAll();

// change account email
async function changeEmail() {
    let email = prompt("Enter your new email:");

    if (!email)
        return;

    let password = await askPassword("Enter your current password:");

    if (!password)
        return;

    try {
        const result = await accountRequest("/api/change-email/", {
            email: email,
            password: password
        });

        alert(result.message);
        await loadAccount();

    } catch (error) {
        alert(error.message);
    }
}

// change the users password
async function changePassword() {
    let old_password = await askPassword("Enter your current password:");

    if (!old_password)
        return;

    let new_password = await askPassword("Enter your new password:");

    if (!new_password)
        return;

    let confirm_password = await askPassword("Confirm your new password:");

    if (new_password !== confirm_password) {
        alert("Passwords do not match");
        return;
    }

    try {
        const result = await accountRequest("/api/change-password/", {
            old_password: old_password,
            new_password: new_password
        });

        alert(result.message);

    } catch (error) {
        alert(error.message);
    }
}

// delete the users account
async function deleteAccount() {
    if (!confirm("Are you sure you want to delete your account?"))
        return;

    let password = await askPassword("Enter your current password:");

    if (!password)
        return;

    try {
        const result = await accountRequest("/api/delete-account/", {
            password: password
        });

        alert(result.message);
        location.reload();

    } catch (error) {
        alert(error.message);
    }
}


// log out of the current account
async function logoutAccount() {
    try {
        await accountRequest("/api/logout/", {});
        location.reload();

    } catch (error) {
        alert(error.message);
    }
}

// load saved recipes from the database
async function loadUserRecipes() {
    const response = await fetch(BACKEND_URL + "/api/user-recipes/", {
        credentials: "include"
    });

    if (!response.ok)
        throw new Error("Could not load saved recipes");

    account_recipes = await response.json();
}

// check if user is already logged in
async function checkLogin() {
    try {
        const response = await fetch(BACKEND_URL + "/api/account/", {
            credentials: "include"
        });

        if (!response.ok)
            return;

        await loadUserRecipes();
        logged_in = true;

        await openWebsite();

    } catch (error) {
        console.log("Could not restore login",error);
    }
}

checkLogin();

// popup for entering passwords
function askPassword(title) {
    return new Promise(resolve => {
        const modal_element = document.getElementById("password_modal");
        const modal = bootstrap.Modal.getOrCreateInstance(modal_element);
        const input = document.getElementById("password_input");

        document.getElementById("password_title").textContent = title;
        input.value = "";

        let password = null;

        document.getElementById("password_submit").onclick = function() {
            password = input.value;
            modal.hide();
        };

        document.getElementById("password_cancel").onclick = function() {
            modal.hide();
        };

        modal_element.addEventListener("hidden.bs.modal", function() {
            input.value = "";
            resolve(password);
        }, {once: true});

        modal.show();
    });
}
